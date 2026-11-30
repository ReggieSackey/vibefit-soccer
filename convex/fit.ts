import { mutation, query, type QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { calculateFit } from "./algo/fit";
import { parseHeightCm } from "./algo/physical";
import { ROLE_TEMPLATES } from "./algo/roles";
import type { RoleId } from "./algo/types";

/** The specific position code an engine role represents, for the position prior. */
const POSITION_FOR_ROLE: Record<RoleId, string> = {
  gk: "GK",
  cb: "CB",
  lb: "LB",
  rb: "RB",
  lwb: "LWB",
  rwb: "RWB",
  dm: "DM",
  cm: "CM",
  am: "AM",
  lw: "LW",
  rw: "RW",
  st: "ST",
};

/**
 * Positions this player has been observed playing, from the observed shapes
 * stored for the given season. Only the current season has pass networks, so
 * for other seasons this is simply empty and the listed positions stand alone.
 *
 * `styleRows` may be passed in when a caller is evaluating several players in
 * the same season, so the season is read once instead of once per player.
 */
async function observedPositionsFor(
  ctx: { db: QueryCtx["db"] },
  playerId: Id<"players">,
  seasonId: Id<"seasons">,
  styleRows?: Doc<"teamSeasonStyles">[]
): Promise<string[]> {
  const rows =
    styleRows ??
    (await ctx.db
      .query("teamSeasonStyles")
      .withIndex("by_season", (q) => q.eq("seasonId", seasonId))
      .collect());
  const out = new Set<string>();
  for (const row of rows) {
    for (const slot of row.observedShape?.slots ?? []) {
      if (slot.playerId === playerId) {
        const pos = POSITION_FOR_ROLE[slot.role as RoleId];
        if (pos) out.add(pos);
      }
    }
  }
  return [...out];
}

/** What one evaluated slot in a lineup looks like. */
export type LineupFit = Awaited<ReturnType<typeof evaluateOne>>;

/**
 * Evaluate ONE player against a system in one role. Shared by `evaluate`
 * (single) and `evaluateLineup` (batch), so the two can never drift.
 */
async function evaluateOne(
  ctx: QueryCtx,
  args: {
    playerId: Id<"players">;
    roleId: string;
    system: Doc<"systems">;
    seasonId: Id<"seasons">;
    styleRows?: Doc<"teamSeasonStyles">[];
  }
) {
  const { playerId, roleId: argRoleId, system, seasonId } = args;
  const player = await ctx.db.get(playerId);
  if (!player) return { playerId, error: "no_player" as const };

  const model = await ctx.db
    .query("playerModels")
    .withIndex("by_player_season", (q) =>
      q.eq("playerId", playerId).eq("asOfSeasonId", seasonId)
    )
    .unique();
  if (!model) {
    return { playerId, error: "no_player_model" as const };
  }

  const statsRows = await ctx.db
    .query("playerSeasonStats")
    .withIndex("by_player_season", (q) =>
      q.eq("playerId", playerId).eq("seasonId", seasonId)
    )
    .take(3);
  const stats = statsRows[0];
  if (!stats) return { playerId, error: "no_season_stats" as const };

  // Cohort: same competition/year peers (capped)
  const peers = await ctx.db
    .query("playerSeasonStats")
    .withIndex("by_competition_year", (q) =>
      q.eq("competition", stats.competition).eq("seasonYear", stats.seasonYear)
    )
    .take(400);
  const cohort = peers.length > 0 ? peers.map((p) => p.per90) : [stats.per90];

  // Resolve template role id (st / rwb / …) from system role instance if needed
  let roleId = argRoleId as RoleId;
  if (!(roleId in ROLE_TEMPLATES)) {
    const meta = system.roleMeta.find((r) => r.id === argRoleId);
    if (meta) {
      const base = meta.position.toLowerCase();
      const map: Record<string, RoleId> = {
        rwb: "rwb",
        lwb: "lwb",
        rb: "rb",
        lb: "lb",
        cb: "cb",
        dm: "dm",
        cm: "cm",
        am: "am",
        rw: "rw",
        lw: "lw",
        st: "st",
        cf: "st",
        gk: "gk",
      };
      roleId = map[base] ?? (argRoleId.split("_")[0] as RoleId);
    }
  }

  const observedPositions = await observedPositionsFor(
    ctx,
    playerId,
    seasonId,
    args.styleRows
  );
  const result = calculateFit({
    tendencies: model.tendencies as any,
    per90: stats.per90,
    cohort,
    player: {
      positions: stats.positions ?? player.positions,
      observedPositions,
      foot: player.foot,
      heightCm: parseHeightCm(player.height),
      formTrend: model.formTrend ?? 0,
      minutes: stats.totals.minutes,
    },
    roleId,
    style: system.style,
    ability: model.ability,
  });

  return {
    playerId,
    playerName: player.name,
    systemId: system._id,
    systemName: system.name,
    seasonId,
    observedPositions,
    ...result,
  };
}

/**
 * Live fit: player model × club system × role.
 * Uses stored tendencies; role ability peer-normalized against competition cohort if available.
 */
export const evaluate = query({
  args: {
    playerId: v.id("players"),
    systemId: v.id("systems"),
    roleId: v.string(),
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    const system = await ctx.db.get(args.systemId);
    if (!system) throw new Error("System not found");
    const res = await evaluateOne(ctx, {
      ...args,
      system,
      seasonId: args.seasonId ?? system.seasonId,
    });
    if ("error" in res && res.error === "no_player_model") {
      return { ...res, hint: "Run playerModels.recomputeForCompetition first" };
    }
    return res;
  },
});

/**
 * Evaluate a whole lineup against one system in a single round trip.
 *
 * Same maths as `evaluate`, run once per filled slot. A slot may be given as
 * the observed slot id (e.g. "dc-l"); the system's roleMeta maps it to the
 * engine role. The season's observed shapes are read once and shared, and the
 * peer cohort is cached per competition so 11 slots cost about one cohort read.
 * Slots whose player has no model/stats are returned with an `error`, not
 * thrown, so one unmodelled player (e.g. a goalkeeper) doesn't sink the lineup.
 */
export const evaluateLineup = query({
  args: {
    lineup: v.array(
      v.object({ roleId: v.string(), playerId: v.id("players") })
    ),
    systemId: v.id("systems"),
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    const system = await ctx.db.get(args.systemId);
    if (!system) throw new Error("System not found");
    const seasonId = args.seasonId ?? system.seasonId;

    // Read the season's shapes once for the whole lineup.
    const styleRows = await ctx.db
      .query("teamSeasonStyles")
      .withIndex("by_season", (q) => q.eq("seasonId", seasonId))
      .collect();

    // Each result is stamped with the slot id it was asked for, so the caller
    // can key results by "roleId:playerId" without having to rely on order.
    // NOTE: `res` carries its own `roleId` — the ENGINE role (e.g. "cb") that
    // the slot resolved to — which must survive. It is renamed to `engineRole`
    // and the slot id is written last so it can't be overwritten (two slots
    // like "dc-l" and "dc-r" both resolve to "cb").
    const results = [];
    for (const slot of args.lineup) {
      const res = await evaluateOne(ctx, {
        playerId: slot.playerId,
        roleId: slot.roleId,
        system,
        seasonId,
        styleRows,
      });
      const engineRole = "roleId" in res ? res.roleId : null;
      results.push({ ...res, roleId: slot.roleId, engineRole });
    }
    return { seasonId, systemId: system._id, results };
  },
});

/** Rank players in a cohort for one system role. */
export const leaderboard = query({
  args: {
    systemId: v.id("systems"),
    roleId: v.string(),
    competition: v.string(),
    seasonYear: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const system = await ctx.db.get(args.systemId);
    if (!system) throw new Error("System not found");
    const limit = Math.min(args.limit ?? 50, 100);

    const stats = await ctx.db
      .query("playerSeasonStats")
      .withIndex("by_competition_year", (q) =>
        q.eq("competition", args.competition).eq("seasonYear", args.seasonYear)
      )
      .take(400);

    const cohort = stats.map((s) => s.per90);
    const roleId = (args.roleId.split("_")[0] || args.roleId) as RoleId;
    const board = [];

    for (const row of stats) {
      const player = await ctx.db.get(row.playerId);
      if (!player) continue;
      const model = await ctx.db
        .query("playerModels")
        .withIndex("by_player_season", (q) =>
          q.eq("playerId", row.playerId).eq("asOfSeasonId", system.seasonId)
        )
        .unique();
      if (!model) continue;

      const fit = calculateFit({
        tendencies: model.tendencies as any,
        per90: row.per90,
        cohort,
        player: {
          positions: row.positions ?? player.positions,
          foot: player.foot,
          heightCm: parseHeightCm(player.height),
          formTrend: model.formTrend ?? 0,
          minutes: row.totals.minutes,
        },
        roleId,
        style: system.style,
        ability: model.ability,
      });
      board.push({
        playerId: row.playerId,
        playerName: player.name,
        ...fit,
      });
    }

    return board
      .sort((a, b) => b.placementScore - a.placementScore)
      .slice(0, limit);
  },
});

/** Cache a fit evaluation for UI / LLM explainability. */
export const cacheEvaluation = mutation({
  args: {
    playerId: v.id("players"),
    systemId: v.id("systems"),
    roleId: v.string(),
    seasonId: v.id("seasons"),
    fit: v.number(),
    ability: v.number(),
    confidence: v.number(),
    placementScore: v.number(),
    matches: v.array(
      v.object({
        key: v.string(),
        label: v.string(),
        detail: v.string(),
      })
    ),
    gaps: v.array(
      v.object({
        key: v.string(),
        label: v.string(),
        detail: v.string(),
      })
    ),
    narrative: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("fitEvaluations")
      .withIndex("by_player_system_role", (q) =>
        q
          .eq("playerId", args.playerId)
          .eq("systemId", args.systemId)
          .eq("roleId", args.roleId)
      )
      .unique();

    const doc = {
      ...args,
      computedAt: Date.now(),
    };
    if (existing) {
      await ctx.db.patch(existing._id, doc);
      return existing._id;
    }
    return await ctx.db.insert("fitEvaluations", doc);
  },
});
