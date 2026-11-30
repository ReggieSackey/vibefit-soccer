/**
 * markstats → warehouse SYNC PLAN (pure).
 *
 * Turns parsed markstats rows + a snapshot of existing identities into a
 * deterministic, idempotent write plan. No Convex runtime — the Convex action
 * in convex/ingest/markstats.ts fetches, calls this, then applies the plan.
 *
 * Identity is the whole problem here: markstats has NO player ids, only display
 * names, while the warehouse keys players by `fbref` id. So we resolve each
 * markstats row to an existing player by normalized name and only create a new
 * player when nothing matches. That enriches existing players instead of
 * duplicating them.
 */

import {
  MARKSTATS_COMPETITION,
  type MarkstatsLeagueKey,
  type MarkstatsMatchPlayer,
  type MarkstatsPerfRow,
  type MatchLogRollup,
  normalizePlayerName,
  rollupMatchPlayers,
} from "./markstats";

/** Players below this many minutes are excluded (same gate as the spike). */
export const MIN_MINUTES = 450;

/**
 * pl_perf publishes `Minutes` only for the CURRENT season. Historical seasons
 * get minutes estimated from appearance counts × this constant.
 */
export const AVG_MIN_PER_APPEARANCE = 78;

/** markstats season key "2025-2026" → warehouse season.year "2025/2026". */
export function seasonKeyToYear(season: string): string {
  return season.replace("-", "/");
}

/**
 * "surname|first-initial" key for loose matching.
 * Surname = LAST token (Western order, which both sources use). Returns null
 * for single-token names ("Rayan", "Florentino") — a mononym has no surname to
 * anchor on, and matching those by first name alone would be reckless.
 */
export function surnameInitialKey(name: string): string | null {
  const tokens = normalizePlayerName(name).split(" ").filter(Boolean);
  if (tokens.length < 2) return null;
  const surname = tokens[tokens.length - 1];
  const initial = tokens[0][0];
  return `${surname}|${initial}`;
}

// ---------------------------------------------------------------------------
// Team names
// ---------------------------------------------------------------------------

/**
 * markstats `Team` → the `teams.name` already in the warehouse (FBref naming).
 * Keyed on normalized name so it is robust to case/whitespace.
 */
const TEAM_ALIASES: Record<string, string> = {
  "man utd": "Manchester Utd",
  "man city": "Manchester City",
  newcastle: "Newcastle Utd",
  leeds: "Leeds United",
  "nottingham forest": "Nott'ham Forest",
  // The pass-network file abbreviates differently from pl_perf's Team column.
  // Values are the names the warehouse ACTUALLY stores (several are FBref's
  // own quirks: "RBL", "Parma Calcio 1913", "Borussia M.Gladbach").
  // (Keys are normalized: lower-case, no periods, single spaces.)
  "c palace": "Crystal Palace",
  "nottm forest": "Nott'ham Forest",
  spurs: "Tottenham",
  athletic: "Athletic Club",
  alaves: "Deportivo Alaves",
  betis: "Real Betis",
  real: "Real Madrid",
  sociedad: "Real Sociedad",
  celta: "Celta Vigo",
  rayo: "Rayo Vallecano",
  dortmund: "Borussia Dortmund",
  eintracht: "Eintracht Frankfurt",
  gladbach: "Borussia M.Gladbach",
  koln: "FC Koln",
  leipzig: "RBL",
  union: "Union Berlin",
  milan: "AC Milan",
  parma: "Parma Calcio 1913",
  // Deliberately NOT aliased: "Deportivo" (Deportivo La Coruña) is a different
  // club from the warehouse's "Deportivo Alaves", which the file calls "Alaves".
  // "Alaves" itself resolves exactly; "Deportivo" is left to be created.
};

// ---------------------------------------------------------------------------
// Player names
// ---------------------------------------------------------------------------

/**
 * Hand-reviewed identity overrides: markstats display name (normalized) →
 * warehouse player name. Only for cases the automated matcher refuses on
 * purpose (nickname ≠ prefix, mononyms, name-order differences), where a human
 * has confirmed they are the same person. Keep this list SHORT — if it grows,
 * the matching rule is wrong, not the data.
 */
const PLAYER_ALIASES: Record<string, string> = {
  // England 2025-26 — verified against the FBref-keyed warehouse
  "tino livramento": "Valentino Livramento",
  florentino: "Florentino Luís",
  "junior kroupi": "Eli Junior Kroupi",
  "igor thiago": "Thiago",
};

function normalizeTeamName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export type TeamSnapshot<T extends string = string> = { _id: T; name: string; league?: string };

/**
 * Resolve a markstats team label to a warehouse team.
 * Returns the existing id, or null when the caller must create the team.
 */
export function resolveTeam<T extends string>(
  markstatsTeam: string,
  teams: TeamSnapshot<T>[]
): { teamId: T | null; name: string } {
  const norm = normalizeTeamName(markstatsTeam);
  const candidates = [TEAM_ALIASES[norm], markstatsTeam].filter(Boolean) as string[];
  for (const cand of candidates) {
    const hit = teams.find((t) => normalizeTeamName(t.name) === normalizeTeamName(cand));
    if (hit) return { teamId: hit._id, name: hit.name };
  }
  return { teamId: null, name: markstatsTeam };
}

// ---------------------------------------------------------------------------
// Positions
// ---------------------------------------------------------------------------

/** markstats ATT/MID/DEF → the warehouse's fuller position vocabulary. */
export function positionsFromMarkstats(pos: MarkstatsPerfRow["position"]): string[] {
  switch (pos) {
    case "ATT":
      return ["FW"];
    case "MID":
      return ["MF"];
    case "DEF":
      return ["DF"];
  }
}

// ---------------------------------------------------------------------------
// Snapshot input (what the Convex action reads from the DB before planning)
// ---------------------------------------------------------------------------

export type PlayerSnapshot<PlayerIdT extends string = string> = {
  _id: PlayerIdT;
  name: string;
  positions: string[];
};

// ---------------------------------------------------------------------------
// Plan output
// ---------------------------------------------------------------------------

export type PlanRow<PlayerIdT extends string = string, TeamIdT extends string = string> = {
  /** Index into the source `rows` array (for traceability). */
  sourceIndex: number;
  name: string;
  /** Existing player id when matched, else null (player must be created). */
  playerId: PlayerIdT | null;
  teamId: TeamIdT | null;
  teamName: string;
  positions: string[];
  /** Canonical per90 map — same shape playerSeasonStats.per90 expects. */
  per90: Record<string, number>;
  minutes: number;
  /** True when Minutes was estimated from appearances (historical seasons). */
  minutesEstimated: boolean;
  appearances: number;
};

export type PlanCreatePlayer = {
  name: string;
  /** Normalized display name — the stable external id for this source. */
  externalId: string;
  positions: string[];
};

export type PlanCreateTeam = { name: string; league: string };

export type PlanSkip = {
  sourceIndex: number;
  name: string;
  team: string;
  reason: "low_minutes" | "no_minutes";
};

export type SyncPlan<PlayerIdT extends string = string, TeamIdT extends string = string> = {
  leagueKey: MarkstatsLeagueKey;
  competition: string;
  seasonYear: string;
  rows: PlanRow<PlayerIdT, TeamIdT>[];
  createPlayers: PlanCreatePlayer[];
  createTeams: PlanCreateTeam[];
  skipped: PlanSkip[];
  /** markstats rows whose name matched an existing warehouse player. */
  matchedPlayers: number;
  /** markstats rows with no match → new player created. */
  newPlayers: number;
};

// ---------------------------------------------------------------------------
// Plan builder
// ---------------------------------------------------------------------------

export type PlanInput<PlayerIdT extends string = string, TeamIdT extends string = string> = {
  leagueKey: MarkstatsLeagueKey;
  season: string;
  rows: MarkstatsPerfRow[];
  /** Appearance/xT log, used to estimate minutes when pl_perf omits Minutes. */
  matchPlayers?: Record<string, MarkstatsMatchPlayer[]>;
  players: PlayerSnapshot<PlayerIdT>[];
  teams: TeamSnapshot<TeamIdT>[];
  minMinutes?: number;
};

/**
 * Build the write plan. Pure and deterministic: same inputs → same plan.
 *
 * Player identity is resolved in two passes:
 *   1. Exact normalized-name match (must be unique).
 *   2. "Loose" match: same surname token AND same first initial — catches
 *      "Emi Buendía"↔"Emiliano Buendía", "Max Kilman"↔"Maximilian Kilman",
 *      "Tino Livramento"↔"Valentino Livramento". Must ALSO be unique, else
 *      we refuse to guess.
 * Anything still unresolved is created as a new player. Ambiguity is always
 * treated as "no match" — we never attach stats to a guessed identity.
 */
export function buildSyncPlan<PlayerIdT extends string, TeamIdT extends string>(
  input: PlanInput<PlayerIdT, TeamIdT>
): SyncPlan<PlayerIdT, TeamIdT> {
  const minMinutes = input.minMinutes ?? MIN_MINUTES;
  const competition = MARKSTATS_COMPETITION[input.leagueKey];

  // Pass 1 index: normalized full name → warehouse player ids.
  const byName = new Map<string, PlayerIdT[]>();
  // Pass 2 index: "surname|initial" → warehouse player ids.
  const bySurnameInitial = new Map<string, PlayerIdT[]>();
  for (const p of input.players) {
    const key = normalizePlayerName(p.name);
    const list = byName.get(key) ?? [];
    list.push(p._id);
    byName.set(key, list);
    const sk = surnameInitialKey(p.name);
    if (sk) {
      const slist = bySurnameInitial.get(sk) ?? [];
      slist.push(p._id);
      bySurnameInitial.set(sk, slist);
    }
  }

  /** Resolve a markstats display name to a unique warehouse player id, or null. */
  const resolvePlayer = (name: string): PlayerIdT | null => {
    // Pass 0: hand-reviewed alias (highest priority — human-confirmed).
    const alias = PLAYER_ALIASES[normalizePlayerName(name)];
    if (alias) {
      const viaAlias = byName.get(normalizePlayerName(alias)) ?? [];
      if (viaAlias.length === 1) return viaAlias[0];
    }
    // Pass 1: exact normalized name, unique.
    const exact = byName.get(normalizePlayerName(name)) ?? [];
    if (exact.length === 1) return exact[0];
    if (exact.length > 1) return null; // ambiguous — don't guess
    // Pass 2: same surname + same first initial, unique.
    const sk = surnameInitialKey(name);
    if (sk) {
      const loose = bySurnameInitial.get(sk) ?? [];
      if (loose.length === 1) return loose[0];
    }
    return null;
  };

  const rollup: Record<string, MatchLogRollup> | null = input.matchPlayers
    ? rollupMatchPlayers(input.matchPlayers)
    : null;

  const rows: PlanRow<PlayerIdT, TeamIdT>[] = [];
  const skipped: PlanSkip[] = [];
  const createPlayers: PlanCreatePlayer[] = [];
  const createTeams: PlanCreateTeam[] = [];
  const createPlayerKeys = new Set<string>();
  const createTeamKeys = new Set<string>();
  let matchedPlayers = 0;
  let newPlayers = 0;

  input.rows.forEach((r, sourceIndex) => {
    if (!r.player) return;

    // ---- minutes (real for current season, estimated otherwise) ----
    let minutes = r.minutes;
    let minutesEstimated = false;
    let appearances = 0;
    if (minutes === undefined) {
      const rl = rollup?.[normalizePlayerName(r.player)];
      appearances = rl?.appearances ?? 0;
      minutes = appearances * AVG_MIN_PER_APPEARANCE;
      minutesEstimated = true;
    } else {
      appearances = Math.max(1, Math.round(minutes / AVG_MIN_PER_APPEARANCE));
    }
    if (minutes === 0) {
      skipped.push({ sourceIndex, name: r.player, team: r.team, reason: "no_minutes" });
      return;
    }
    if (minutes < minMinutes) {
      skipped.push({ sourceIndex, name: r.player, team: r.team, reason: "low_minutes" });
      return;
    }

    // ---- player identity ----
    const positions = positionsFromMarkstats(r.position);
    const playerId = resolvePlayer(r.player);
    if (playerId !== null) {
      matchedPlayers++;
    } else {
      const nameKey = normalizePlayerName(r.player);
      if (!createPlayerKeys.has(nameKey)) {
        createPlayerKeys.add(nameKey);
        createPlayers.push({ name: r.player, externalId: nameKey, positions });
      }
      newPlayers++;
    }

    // ---- team identity ----
    const team = resolveTeam(r.team, input.teams);
    let teamId = team.teamId;
    if (teamId === null && !createTeamKeys.has(normalizeTeamName(team.name))) {
      createTeamKeys.add(normalizeTeamName(team.name));
      createTeams.push({ name: team.name, league: competition });
    }

    rows.push({
      sourceIndex,
      name: r.player,
      playerId,
      teamId,
      teamName: team.name,
      positions,
      per90: r.per90,
      minutes,
      minutesEstimated,
      appearances,
    });
  });

  return {
    leagueKey: input.leagueKey,
    competition,
    seasonYear: seasonKeyToYear(input.season),
    rows,
    createPlayers,
    createTeams,
    skipped,
    matchedPlayers,
    newPlayers,
  };
}
