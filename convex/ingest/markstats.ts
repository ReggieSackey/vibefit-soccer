/**
 * markstats.club → warehouse loader.
 *
 * Replaces the FBref scrape path for season stats. markstats publishes static
 * CSV/JSON on Cloudflare — no scraping, no rate limits, no queue — so a single
 * action can load a whole league-season:
 *
 *   npx convex run ingest/markstats:previewLeagueSeason \
 *     '{"leagueKey":"england","season":"2025-2026"}'        # dry run, writes nothing
 *   npx convex run ingest/markstats:loadLeagueSeason \
 *     '{"leagueKey":"england","season":"2025-2026"}'        # apply
 *
 * Flow: fetch (action) → build plan (pure, lib/markstatsSync.ts) → apply
 * atomically (one mutation) → recompute models for the cohort.
 * Idempotent: re-running refreshes rows in place.
 */

import { internalAction, internalMutation, internalQuery } from "../_generated/server";
import type { MutationCtx } from "../_generated/server";
import { v, type Infer } from "convex/values";
import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import {
  MARKSTATS_COMPETITION,
  MARKSTATS_LEAGUES,
  markstatsUrl,
  normalizePlayerName,
  parseMatchPlayers,
  parsePlPerfCsv,
} from "../lib/markstats";
import {
  buildSyncPlan,
  resolveTeam,
  seasonKeyToYear,
  surnameInitialKey,
  type PlayerSnapshot,
  type SyncPlan,
  type TeamSnapshot,
} from "../lib/markstatsSync";
import { inferStyleFromFormations } from "../algo/clubStyle";
import { shapeFromPassNetwork, systemFromShape } from "../algo/shape";

type LeagueKey = keyof typeof MARKSTATS_LEAGUES;

const UA = "vibefit-soccer/0.1 (tactical-fit research; contact via repo)";

function assertLeagueKey(key: string): LeagueKey {
  if (!(key in MARKSTATS_LEAGUES)) {
    throw new Error(`Unknown leagueKey "${key}". Known: ${Object.keys(MARKSTATS_LEAGUES).join(", ")}`);
  }
  return key as LeagueKey;
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`markstats: HTTP ${res.status} for ${url}`);
  return await res.text();
}

/**
 * markstats serves its SPA for ANY unknown path — a missing data file comes
 * back as HTTP 200 with the HTML page, not a 404. Parsing that as JSON gives a
 * confusing syntax error, so detect it and report "missing" instead.
 *
 * Returns null when the file doesn't exist for this league-season (expected:
 * pass networks and match logs are only published for the current season).
 */
export async function fetchJsonOrNone(url: string): Promise<unknown | null> {
  const text = await fetchText(url);
  // A real file starts with `{` or `[`; the SPA fallback starts with `<!DOCTYPE`.
  const head = text.trimStart().slice(0, 5).toLowerCase();
  if (!text.trim() || head.startsWith("<!doc") || head.startsWith("<html")) {
    return null;
  }
  return JSON.parse(text);
}

/** Fetch + parse one league-season. Exported so backfills can reuse it. */
export async function fetchLeagueSeason(leagueKey: LeagueKey, season: string) {
  const league = MARKSTATS_LEAGUES[leagueKey];
  // match_players gives appearance counts for seasons where pl_perf omits
  // Minutes. It isn't published for older seasons — that's a legitimate
  // "missing", handled by the planner, so fetch it as optional.
  const [csv, matchPlayersJson] = await Promise.all([
    fetchText(markstatsUrl("pl_perf", league, season)),
    fetchJsonOrNone(markstatsUrl("match_players", league, season)),
  ]);
  return {
    rows: parsePlPerfCsv(csv),
    matchPlayers:
      matchPlayersJson === null ? undefined : parseMatchPlayers(matchPlayersJson),
  };
}

// ---------------------------------------------------------------------------
// Identity snapshots (what already exists in the warehouse)
// ---------------------------------------------------------------------------

export const listPlayerIdentities = internalQuery({
  args: {},
  handler: async (ctx) => {
    const players = await ctx.db.query("players").collect();
    return players.map((p) => ({ _id: p._id, name: p.name, positions: p.positions }));
  },
});

export const listTeamIdentities = internalQuery({
  args: {},
  handler: async (ctx) => {
    const teams = await ctx.db.query("teams").collect();
    return teams.map((t) => ({ _id: t._id, name: t.name, league: t.league }));
  },
});

// ---------------------------------------------------------------------------
// Validators — mirror SyncPlan so the plan round-trips action → mutation
// ---------------------------------------------------------------------------

const planRow = v.object({
  sourceIndex: v.number(),
  name: v.string(),
  playerId: v.union(v.id("players"), v.null()),
  teamId: v.union(v.id("teams"), v.null()),
  teamName: v.string(),
  positions: v.array(v.string()),
  per90: v.record(v.string(), v.number()),
  minutes: v.number(),
  minutesEstimated: v.boolean(),
  appearances: v.number(),
});

// ---------------------------------------------------------------------------
// Preview: fetch + plan, write nothing
// ---------------------------------------------------------------------------

export const previewLeagueSeason = internalAction({
  args: { leagueKey: v.string(), season: v.string(), minMinutes: v.optional(v.number()) },
  handler: async (ctx, args): Promise<SyncPlan<Id<"players">, Id<"teams">>> => {
    const leagueKey = assertLeagueKey(args.leagueKey);
    const { rows, matchPlayers } = await fetchLeagueSeason(leagueKey, args.season);
    const [players, teams] = await Promise.all([
      ctx.runQuery(internal.ingest.markstats.listPlayerIdentities, {}),
      ctx.runQuery(internal.ingest.markstats.listTeamIdentities, {}),
    ]);
    return buildSyncPlan({
      leagueKey,
      season: args.season,
      rows,
      matchPlayers,
      players,
      teams,
      minMinutes: args.minMinutes,
    });
  },
});

// ---------------------------------------------------------------------------
// Apply, in stages — Convex mutations have a ~1s budget in dev, so a
// 300-row league-season cannot be one transaction. Each stage is small and
// idempotent; the ACTION orchestrates (10 min budget), mutations just write.
// ---------------------------------------------------------------------------

async function ensureSeason(ctx: MutationCtx, comp: string, year: string): Promise<Id<"seasons">> {
  const existing = await ctx.db
    .query("seasons")
    .withIndex("by_year_comp", (q) => q.eq("year", year).eq("comp", comp))
    .first();
  if (existing) return existing._id;
  return await ctx.db.insert("seasons", { year, comp });
}

/** Stage 1: ensure season + missing teams/players. Returns the id maps. */
export const ensureIdentities = internalMutation({
  args: {
    competition: v.string(),
    seasonYear: v.string(),
    createPlayers: v.array(
      v.object({ name: v.string(), externalId: v.string(), positions: v.array(v.string()) })
    ),
    createTeams: v.array(v.object({ name: v.string(), league: v.string() })),
  },
  handler: async (ctx, args): Promise<{
    seasonId: Id<"seasons">;
    playerIds: Array<{ key: string; id: Id<"players"> }>;
    teamIds: Array<{ key: string; id: Id<"teams"> }>;
    createdPlayers: number;
    createdTeams: number;
  }> => {
    const seasonId = await ensureSeason(ctx, args.competition, args.seasonYear);

    // Idempotency: read what this source already created ONCE, then check in
    // memory. Querying per item would re-scan the table each time and blow the
    // per-function document-read limit on a large first load.
    const existingMarkstatsId = (external?: Array<{ source: string; externalId: string }>) =>
      external?.find((e) => e.source === "markstats")?.externalId;
    const existingTeams = new Map<string, Id<"teams">>();
    for (const t of await ctx.db.query("teams").collect()) {
      const key = existingMarkstatsId(t.external);
      if (key !== undefined) existingTeams.set(key, t._id);
    }
    const existingPlayers = new Map<string, Id<"players">>();
    for (const p of await ctx.db.query("players").collect()) {
      const key = existingMarkstatsId(p.external);
      if (key !== undefined) existingPlayers.set(key, p._id);
    }

    const teamIds: Array<{ key: string; id: Id<"teams"> }> = [];
    for (const t of args.createTeams) {
      teamIds.push({
        key: t.name,
        id:
          existingTeams.get(t.name) ??
          (await ctx.db.insert("teams", {
            name: t.name,
            league: t.league,
            country: "",
            external: [{ source: "markstats", externalId: t.name }],
          })),
      });
    }

    const playerIds: Array<{ key: string; id: Id<"players"> }> = [];
    for (const p of args.createPlayers) {
      playerIds.push({
        key: p.externalId,
        id:
          existingPlayers.get(p.externalId) ??
          (await ctx.db.insert("players", {
            name: p.name,
            foot: "B",
            positions: p.positions,
            external: [{ source: "markstats", externalId: p.externalId }],
          })),
      });
    }

    return {
      seasonId,
      playerIds,
      teamIds,
      createdPlayers: Object.keys(playerIds).length,
      createdTeams: Object.keys(teamIds).length,
    };
  },
});

/** Stage 2: write one chunk of stat rows (merged into existing rows). */
export const applyRows = internalMutation({
  args: {
    seasonId: v.id("seasons"),
    competition: v.string(),
    seasonYear: v.string(),
    rows: v.array(planRow),
    playerIds: v.array(v.object({ key: v.string(), id: v.id("players") })),
    teamIds: v.array(v.object({ key: v.string(), id: v.id("teams") })),
  },
  handler: async (ctx, args): Promise<{ upserted: number; merged: number }> => {
    let upserted = 0;
    let merged = 0;
    const now = Date.now();

    // Build lookup maps locally; keys here are plain JS strings, no Convex
    // field-name restrictions apply.
    const playerIdByKey = new Map(args.playerIds.map((x) => [x.key, x.id]));
    const teamIdByKey = new Map(args.teamIds.map((x) => [x.key, x.id]));
    for (const row of args.rows) {
      const playerId = row.playerId ?? playerIdByKey.get(normalizePlayerName(row.name));
      const teamId = row.teamId ?? teamIdByKey.get(row.teamName);
      if (!playerId) throw new Error(`No player id resolved for "${row.name}"`);

      // A player can legitimately have several rows per season (transfers).
      // Pick the same-competition row, preferring same-team; else first.
      const candidates = await ctx.db
        .query("playerSeasonStats")
        .withIndex("by_player_season", (q) =>
          q.eq("playerId", playerId).eq("seasonId", args.seasonId)
        )
        .collect();
      const existing =
        candidates.find(
          (r) => r.competition === args.competition && (teamId ? r.teamId === teamId : true)
        ) ??
        candidates.find((r) => r.competition === args.competition) ??
        candidates[0] ??
        null;

      // MERGE, never clobber. Existing rows may already carry FBref-vocabulary
      // per90 keys (assists_per90, crosses_per90, …) and finer position codes
      // (["DF","CB"] vs markstats' ["DF"]). markstats adds richer keys
      // (xthreat_per90, prog_passes_per90, …). AXIS_RECIPES reads BOTH
      // vocabularies, so the union strictly improves coverage. markstats wins
      // only on keys it owns; existing identity fields are kept when richer.
      const per90 = { ...(existing?.per90 ?? {}), ...row.per90 };
      // Provenance: record EVERY source that contributed, never drop one on re-run.
      const prevSource = existing?.source ?? "";
      const source =
        prevSource === "" || prevSource === "markstats"
          ? "markstats"
          : prevSource.includes("markstats")
            ? prevSource // already merged, keep the richer label
            : `${prevSource}+markstats`;
      const hadOtherSource = existing !== null && prevSource !== "markstats";
      const existingPositions = existing?.positions ?? [];
      const positions =
        existingPositions.length > row.positions.length ? existingPositions : row.positions;

      const doc = {
        playerId,
        seasonId: args.seasonId,
        teamId: teamId ?? existing?.teamId ?? undefined,
        competition: args.competition,
        seasonYear: args.seasonYear,
        positions,
        totals: {
          // Prefer real minutes if the existing row has them and this season's
          // were estimated; otherwise take markstats'.
          minutes:
            row.minutesEstimated && existing && existing.totals.minutes > 0
              ? existing.totals.minutes
              : row.minutes,
          appearances: Math.max(row.appearances, existing?.totals.appearances ?? 0),
          goals: existing?.totals.goals ?? 0,
          assists: existing?.totals.assists ?? 0,
        },
        per90,
        source,
        sourceExternalId: existing?.sourceExternalId,
        legacyProfileId: existing?.legacyProfileId,
        updatedAt: now,
      };
      if (existing) await ctx.db.patch(existing._id, doc);
      else await ctx.db.insert("playerSeasonStats", doc);
      upserted++;
      if (hadOtherSource) merged++;
    }
    return { upserted, merged };
  },
});

export type ApplyResult = {
  seasonId: string;
  upserted: number;
  /** Rows that already existed from another source and were merged (not replaced). */
  merged: number;
  createdPlayers: number;
  createdTeams: number;
  models: number;
};

/** Rows per mutation. Tuned for Convex's ~1s mutation budget (each row = 1 read + 1 write). */
const ROWS_PER_CHUNK = 25;
/** Model rows per mutation (each does several reads + 1 write). */
const MODELS_PER_CHUNK = 25;

// ---------------------------------------------------------------------------
// Load: preview → ensure identities → apply in chunks → recompute models
// ---------------------------------------------------------------------------

export const loadLeagueSeason = internalAction({
  args: { leagueKey: v.string(), season: v.string(), minMinutes: v.optional(v.number()) },
  handler: async (ctx, args): Promise<{ plan: SyncPlan<Id<"players">, Id<"teams">>; applied: ApplyResult }> => {
    const plan = await ctx.runAction(internal.ingest.markstats.previewLeagueSeason, args);

    const ids = await ctx.runMutation(internal.ingest.markstats.ensureIdentities, {
      competition: plan.competition,
      seasonYear: plan.seasonYear,
      createPlayers: plan.createPlayers,
      createTeams: plan.createTeams,
    });

    let upserted = 0;
    let merged = 0;
    for (let i = 0; i < plan.rows.length; i += ROWS_PER_CHUNK) {
      const r = await ctx.runMutation(internal.ingest.markstats.applyRows, {
        seasonId: ids.seasonId,
        competition: plan.competition,
        seasonYear: plan.seasonYear,
        rows: plan.rows.slice(i, i + ROWS_PER_CHUNK),
        playerIds: ids.playerIds,
        teamIds: ids.teamIds,
      });
      upserted += r.upserted;
      merged += r.merged;
    }

    // Models: peer-normalize within the FULL cohort, but write in windows so
    // each mutation stays under Convex's ~1s budget. Results are identical to
    // a single full pass because the cohort never changes between windows.
    let models = 0;
    let cohortSize = 0;
    for (let offset = 0; ; offset += MODELS_PER_CHUNK) {
      const r = await ctx.runMutation(api.playerModels.recomputeForCompetition, {
        seasonId: ids.seasonId,
        competition: plan.competition,
        seasonYear: plan.seasonYear,
        // Cohort must be the whole league or peer-normalization is skewed.
        limit: 2000,
        window: { offset, size: MODELS_PER_CHUNK },
      });
      cohortSize = r.cohortSize;
      models += r.upserted;
      if (offset + MODELS_PER_CHUNK >= cohortSize) break;
    }
    // Guard: if the league exceeds the read cap we'd be normalizing against a
    // truncated cohort — fail loudly rather than write skewed models.
    if (cohortSize >= 2000) {
      throw new Error(
        `Cohort has ${cohortSize}+ rows; recomputeForCompetition caps at 2000. ` +
          `Peer-normalization would be skewed — raise the cap before loading.`
      );
    }

    return {
      plan,
      applied: {
        seasonId: ids.seasonId,
        upserted,
        merged,
        createdPlayers: ids.createdPlayers,
        createdTeams: ids.createdTeams,
        models,
      },
    };
  },
});

// ---------------------------------------------------------------------------
// Observed shapes (formations) from team_pass_network
//
// Only published for the CURRENT season (markstats has no historical pass
// networks), so this is a separate entry point from loadLeagueSeason. Where a
// shape exists it becomes the team's system: real slots at real coordinates,
// demands weighted by each slot's share of team passing.
// ---------------------------------------------------------------------------

/** One team's observed shape + the system built from it, action → mutation. */
const roleDemand = v.record(v.string(), v.number());

const shapeDoc = v.object({
  teamName: v.string(),
  teamId: v.union(v.id("teams"), v.null()),
  formation: v.string(),
  confidence: v.number(),
  games: v.number(),
  gamesTotal: v.number(),
  shape: v.array(v.string()),
  slots: v.array(
    v.object({
      id: v.string(),
      role: v.string(),
      code: v.string(),
      label: v.string(),
      x: v.number(),
      y: v.number(),
      player: v.optional(v.string()),
      playerId: v.optional(v.id("players")),
      starts: v.optional(v.number()),
      involvement: v.number(),
    })
  ),
  links: v.array(v.object({ from: v.string(), to: v.string(), share: v.number() })),
  /** System built in the action so the mutation only writes. */
  system: v.object({
    roleMeta: v.array(
      v.object({
        id: v.string(),
        position: v.string(),
        label: v.string(),
        defaultX: v.number(),
        defaultY: v.number(),
      })
    ),
    roleDemands: v.record(v.string(), roleDemand),
  }),
  style: v.record(v.string(), v.number()),
});

type ShapeDoc = Infer<typeof shapeDoc>;

/** Raw markstats pass-network file: { team: { shape, games, games_total, nodes, edges } }. */
type PassNetworkFile = Record<
  string,
  {
    shape: string[];
    games: number;
    games_total?: number;
    nodes: Array<{ role: string; x: number; y: number; player?: string; starts?: number }>;
    edges?: Array<{ a: string; b: string; share: number }>;
  }
>;

function parsePassNetwork(json: unknown): PassNetworkFile {
  if (!json || typeof json !== "object" || Array.isArray(json)) {
    throw new Error("markstats: team_pass_network is not an object");
  }
  return json as PassNetworkFile;
}

/**
 * Fetch the league's pass networks and turn each team into a ShapeDoc: the
 * observed slots plus the system built from them. Pure given `teams`.
 *
 * Slot players are matched to warehouse players by the same rules the stats
 * loader uses (exact normalized name, then surname + initial, both requiring
 * uniqueness). ~30% don't resolve — mostly back-up keepers and squad players
 * below the stats loader's minutes threshold — and those keep only their
 * display name. Nothing is created here: making players is the stats loader's
 * job, and a formation is not evidence that a player has a usable model.
 */
async function fetchLeagueShapes(
  leagueKey: LeagueKey,
  season: string,
  teams: TeamSnapshot<Id<"teams">>[],
  players: PlayerSnapshot<Id<"players">>[]
): Promise<{ available: boolean; shapes: ShapeDoc[]; skipped: string[] }> {
  const league = MARKSTATS_LEAGUES[leagueKey];
  const json = await fetchJsonOrNone(markstatsUrl("team_pass_network", league, season));
  if (json === null) return { available: false, shapes: [], skipped: [] };

  const resolvePlayer = playerResolver(players);
  const data = parsePassNetwork(json);
  const shapes: ShapeDoc[] = [];
  const skipped: string[] = [];

  for (const [teamName, entry] of Object.entries(data)) {
    const r = shapeFromPassNetwork({
      shape: entry.shape,
      games: entry.games,
      gamesTotal: entry.games_total ?? entry.games,
      nodes: entry.nodes,
      edges: entry.edges,
    });
    // A lineup we can't fully read is not a lineup. Skip it rather than store
    // a half-mapped shape; the team keeps whatever system it already has.
    if (r.slots.length < 8 || r.unmapped.length > 0) {
      skipped.push(teamName);
      continue;
    }

    // Style comes from the observed formation (no coach-name priors).
    const style = inferStyleFromFormations({ [r.formation]: 1 }, r.formation);
    const { teamId } = resolveTeam(teamName, teams);
    shapes.push({
      teamName,
      teamId,
      formation: r.formation,
      confidence: r.confidence,
      games: r.games,
      gamesTotal: r.gamesTotal,
      shape: entry.shape,
      slots: r.slots.map((sl) => ({
        ...sl,
        // The source occasionally omits a name; keep the slot, drop the link.
        player: sl.player ?? undefined,
        playerId: sl.player ? resolvePlayer(sl.player) : undefined,
      })),
      links: r.links,
      system: systemFromShape(r, style),
      style: {
        press: style.press,
        directness: style.directness,
        width: style.width,
        restDefenseRisk: style.restDefenseRisk,
      },
    });
  }
  return { available: true, shapes, skipped };
}

/**
 * Name → warehouse player id, with the stats loader's two-pass rule: exact
 * normalized name, then "surname + first initial", each only when unique.
 * Ambiguity is treated as no match — never attach a slot to a guessed player.
 */
function playerResolver(players: PlayerSnapshot<Id<"players">>[]) {
  const byName = new Map<string, Id<"players">[]>();
  const bySurnameInitial = new Map<string, Id<"players">[]>();
  for (const p of players) {
    const k = normalizePlayerName(p.name);
    byName.set(k, [...(byName.get(k) ?? []), p._id]);
    const s = surnameInitialKey(p.name);
    if (s) bySurnameInitial.set(s, [...(bySurnameInitial.get(s) ?? []), p._id]);
  }
  return (name: string): Id<"players"> | undefined => {
    const exact = byName.get(normalizePlayerName(name)) ?? [];
    if (exact.length === 1) return exact[0];
    if (exact.length > 1) return undefined; // two players share the name
    const s = surnameInitialKey(name);
    const loose = s ? (bySurnameInitial.get(s) ?? []) : [];
    return loose.length === 1 ? loose[0] : undefined;
  };
}

/** Preview: fetch + map every team's shape, write nothing. */
export const previewLeagueShapes = internalAction({
  args: { leagueKey: v.string(), season: v.string() },
  handler: async (ctx, args) => {
    const leagueKey = assertLeagueKey(args.leagueKey);
    const [teams, players] = await Promise.all([
      ctx.runQuery(internal.ingest.markstats.listTeamIdentities, {}),
      ctx.runQuery(internal.ingest.markstats.listPlayerIdentities, {}),
    ]);
    const { available, shapes, skipped } = await fetchLeagueShapes(leagueKey, args.season, teams, players);
    const slots = shapes.flatMap((s) => s.slots);
    return {
      available,
      competition: MARKSTATS_COMPETITION[leagueKey],
      seasonYear: seasonKeyToYear(args.season),
      skipped,
      slotPlayers: {
        total: slots.length,
        linked: slots.filter((s) => s.playerId).length,
        named: slots.filter((s) => s.player).length,
      },
      teams: shapes.map((s) => ({
        team: s.teamName,
        inWarehouse: s.teamId !== null,
        formation: s.formation,
        confidence: s.confidence,
        games: `${s.games}/${s.gamesTotal}`,
        slots: s.slots
          .map((sl) => `${sl.code}:${sl.player ?? "?"}${sl.playerId ? "" : "*"}`)
          .join(" "),
      })),
    };
  },
});

/**
 * Write one chunk of shapes. Per team: upsert teamSeasonStyles.observedShape
 * (creating the style row if needed) and upsert the systems row from it.
 * The system was built in the action, so this only writes.
 */
export const applyShapes = internalMutation({
  args: {
    seasonId: v.id("seasons"),
    competition: v.string(),
    shapes: v.array(shapeDoc),
  },
  handler: async (ctx, args): Promise<{ written: number; createdTeams: number }> => {
    let written = 0;
    let createdTeams = 0;
    const now = Date.now();

    for (const s of args.shapes) {
      let teamId = s.teamId;
      if (teamId === null) {
        // Should have been created by ensureIdentities; create defensively so
        // one missed team can't fail the chunk.
        teamId = await ctx.db.insert("teams", {
          name: s.teamName,
          league: args.competition,
          country: "",
          external: [{ source: "markstats", externalId: s.teamName }],
        });
        createdTeams++;
      }

      const observedShape = {
        shape: s.shape,
        formation: s.formation,
        confidence: s.confidence,
        games: s.games,
        gamesTotal: s.gamesTotal,
        slots: s.slots,
        links: s.links,
      };

      const styleRow = await ctx.db
        .query("teamSeasonStyles")
        .withIndex("by_team_season", (q) => q.eq("teamId", teamId).eq("seasonId", args.seasonId))
        .unique();

      if (styleRow) {
        // The observed shape is evidence; it outranks a scraped formation label.
        await ctx.db.patch(styleRow._id, {
          primaryFormation: s.formation,
          observedShape,
          source: styleRow.source.includes("markstats")
            ? styleRow.source
            : `${styleRow.source}+markstats`,
          updatedAt: now,
        });
      } else {
        await ctx.db.insert("teamSeasonStyles", {
          teamId,
          seasonId: args.seasonId,
          primaryFormation: s.formation,
          formationFreq: { [s.formation]: s.confidence },
          style: s.style,
          source: "markstats",
          updatedAt: now,
          observedShape,
        });
      }

      const existingSystem = await ctx.db
        .query("systems")
        .withIndex("by_team_season", (q) => q.eq("teamId", teamId).eq("seasonId", args.seasonId))
        .take(1);
      const systemDoc = {
        teamId,
        seasonId: args.seasonId,
        managerId: styleRow?.managerId,
        name: `${s.formation} · observed shape (${s.games}/${s.gamesTotal} games)`,
        formation: s.formation,
        style: s.style,
        roleDemands: s.system.roleDemands,
        roleMeta: s.system.roleMeta,
        legacyTacticId: existingSystem[0]?.legacyTacticId,
        computedAt: now,
      };
      if (existingSystem[0]) await ctx.db.patch(existingSystem[0]._id, systemDoc);
      else await ctx.db.insert("systems", systemDoc);
      written++;
    }
    return { written, createdTeams };
  },
});

/** Teams per mutation. Each is a handful of reads and two writes. */
const SHAPES_PER_CHUNK = 10;

export type LoadShapesResult = {
  available: boolean;
  seasonId?: Id<"seasons">;
  teams?: number;
  skipped?: string[];
  written?: number;
  createdTeams?: number;
};

/**
 * Load observed shapes for a league-season:
 *
 *   npx convex run ingest/markstats:previewLeagueShapes '{"leagueKey":"england","season":"2026-2027"}'
 *   npx convex run ingest/markstats:loadShapes '{"leagueKey":"england","season":"2026-2027"}'
 */
export const loadShapes = internalAction({
  args: { leagueKey: v.string(), season: v.string() },
  handler: async (ctx, args): Promise<LoadShapesResult> => {
    const leagueKey = assertLeagueKey(args.leagueKey);
    const competition = MARKSTATS_COMPETITION[leagueKey];
    const seasonYear = seasonKeyToYear(args.season);

    const [teams, players] = await Promise.all([
      ctx.runQuery(internal.ingest.markstats.listTeamIdentities, {}),
      ctx.runQuery(internal.ingest.markstats.listPlayerIdentities, {}),
    ]);
    const { available, shapes, skipped } = await fetchLeagueShapes(leagueKey, args.season, teams, players);
    if (!available) return { available: false, skipped };

    // Ensure the season + any teams not yet in the warehouse.
    const ids = await ctx.runMutation(internal.ingest.markstats.ensureIdentities, {
      competition,
      seasonYear,
      createPlayers: [],
      createTeams: shapes
        .filter((s) => s.teamId === null)
        .map((s) => ({ name: s.teamName, league: competition })),
    });

    // Re-resolve so teams created just now carry their id into the write.
    const resolved = await ctx.runQuery(internal.ingest.markstats.listTeamIdentities, {});
    const withIds = shapes.map((s) => ({
      ...s,
      teamId: s.teamId ?? resolveTeam(s.teamName, resolved).teamId,
    }));

    let written = 0;
    let createdTeams = 0;
    for (let i = 0; i < withIds.length; i += SHAPES_PER_CHUNK) {
      const r = await ctx.runMutation(internal.ingest.markstats.applyShapes, {
        seasonId: ids.seasonId,
        competition,
        shapes: withIds.slice(i, i + SHAPES_PER_CHUNK),
      });
      written += r.written;
      createdTeams += r.createdTeams;
    }
    // Teams are normally created by ensureIdentities above; applyShapes only
    // creates one defensively. Report the real total: how many of the league's
    // teams had no warehouse row before this run.
    return {
      available: true,
      seasonId: ids.seasonId,
      teams: withIds.length,
      skipped,
      written,
      createdTeams: shapes.filter((s) => s.teamId === null).length + createdTeams,
    };
  },
});
