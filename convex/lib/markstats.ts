/**
 * markstats.club → VibeFit warehouse mapping.
 *
 * Source files are plain static assets under https://markstats.club/static/:
 *   pl_perf_{League}_{Season}.csv              per-player season rates + within-position pct
 *   matches_{League}_{Season}.json             per-match team style signals (ppda, field tilt, …)
 *   team_pass_network_{League}_{Season}.json   per-team observed shape (role codes)
 *
 * All pl_perf value columns are ALREADY per-90 rates (except *_pct columns,
 * which are 0–100 within-position percentiles, and Minutes).
 *
 * Pure module — no Convex runtime. Safe to import from scripts/ and algo/.
 */

export const MARKSTATS_LEAGUES = {
  england: "England-Premier-League",
  spain: "Spain-LaLiga",
  germany: "Germany-Bundesliga",
  italy: "Italy-Serie-A",
  france: "France-Ligue-1",
  ucl: "Europe-Champions-League",
} as const;

export type MarkstatsLeagueKey = keyof typeof MARKSTATS_LEAGUES;

export const MARKSTATS_BASE = "https://markstats.club/static";

export function markstatsUrl(
  kind:
    | "pl_perf"
    | "matches"
    | "team_pass_network"
    | "team_perf"
    | "match_players"
    | "match_shots",
  league: string,
  season: string
): string {
  const ext = kind === "pl_perf" || kind === "team_perf" ? "csv" : "json";
  return `${MARKSTATS_BASE}/${kind}_${league}_${season}.${ext}`;
}

/** Competition name used in `seasons` / `playerSeasonStats.competition`. */
export const MARKSTATS_COMPETITION: Record<MarkstatsLeagueKey, string> = {
  england: "Premier League",
  spain: "La Liga",
  germany: "Bundesliga",
  italy: "Serie A",
  france: "Ligue 1",
  ucl: "Champions League",
};

/** markstats only publishes ATT / MID / DEF — not full position codes. */
export type MarkstatsPosition = "ATT" | "MID" | "DEF";

/**
 * CSV column → canonical key.
 *
 * Keep markstats' richer vocabulary as first-class canonical keys
 * (xT, penbox carries, high def actions) rather than pretending they
 * are FBref's SCA / pressures / tackles.
 */
export const MARKSTATS_COLUMNS: Record<string, string> = {
  // Possession value / progression
  xThreat: "xthreat_per90",
  "Non-Cross xT": "noncross_xt_per90",
  "Progression Pass": "prog_passes_per90",
  "Progression Carry": "prog_carries_per90",
  "Penbox Carries": "carries_into_pen_area_per90",
  "Progression Received": "prog_received_per90",
  Passes: "passes_per90",
  "Pass Completion %": "pass_completion_pct",
  // Defence / duels
  "High Def Actions": "high_def_actions_per90",
  "Tackle Attempts": "tackle_attempts_per90",
  "Tackle %": "tackle_success_pct",
  "Aerial Attempts": "aerials_contested_per90",
  "Aerial %": "aerial_win_pct",
  // Shooting / creation
  xG: "npxG_per90",
  "Open-Play xGA": "op_xga_per90",
  "SP xGA": "sp_xga_per90",
  "Progression Efficiency": "prog_efficiency",
};

/** Percentage columns stored 0–1 instead of 0–100. */
const FRACTION_COLUMNS = new Set(["Pass Completion %", "Tackle %", "Aerial %"]);

export type MarkstatsPerfRow = {
  player: string;
  team: string;
  position: MarkstatsPosition;
  minutes?: number;
  /** Canonical per90 map — matches playerSeasonStats.per90 shape. */
  per90: Record<string, number>;
  /** markstats' own within-position percentile for each metric (0–100). */
  percentiles: Record<string, number>;
};

function num(v: string | number | undefined | null): number | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  const n = typeof v === "number" ? v : Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : undefined;
}

/** Minimal CSV line splitter — handles double-quoted cells with commas. */
function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

/** Parse pl_perf CSV text into typed rows. */
export function parsePlPerfCsv(csv: string): MarkstatsPerfRow[] {
  const lines = csv.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const header = splitCsvLine(lines[0]);
  const indexOf = (col: string) => header.indexOf(col);
  const rows: MarkstatsPerfRow[] = [];

  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    if (cells.length < 3) continue;
    const get = (col: string) => {
      const i = indexOf(col);
      return i >= 0 ? cells[i] : undefined;
    };

    const per90: Record<string, number> = {};
    const percentiles: Record<string, number> = {};
    const position = (get("Position") as MarkstatsPosition) || "MID";

    for (const [col, key] of Object.entries(MARKSTATS_COLUMNS)) {
      const v = num(get(col));
      if (v === undefined) continue;
      per90[key] = FRACTION_COLUMNS.has(col) ? v / 100 : v;
    }

    // Derived: duels actually WON per 90 = attempts × success rate.
    // Success rate alone is misleading — a CB who attempts 0.5 tackles/90
    // and wins 92% is not an elite ball-winner. Volume × rate is.
    const tackleAtt = per90.tackle_attempts_per90;
    const tacklePct = per90.tackle_success_pct;
    if (tackleAtt !== undefined && tacklePct !== undefined) {
      per90.tackles_won_per90 = tackleAtt * tacklePct;
    }
    const aerialAtt = per90.aerials_contested_per90;
    const aerialPct = per90.aerial_win_pct;
    if (aerialAtt !== undefined && aerialPct !== undefined) {
      per90.aerials_won_per90 = aerialAtt * aerialPct;
    }
    // Derived: 1v1 contest QUALITY — success rates gated by engagement.
    // A player who rarely contests can't be an elite dueler: scale each rate
    // by min(1, attempts / floor) so volume caps the score.
    if (tacklePct !== undefined && tackleAtt !== undefined && aerialPct !== undefined && aerialAtt !== undefined) {
      const tackleGate = Math.min(1, tackleAtt / 1.5);
      const aerialGate = Math.min(1, aerialAtt / 2.0);
      const a = tacklePct * tackleGate;
      const b = aerialPct * aerialGate;
      per90.duel_quality = Math.sqrt(Math.max(a, 0.01) * Math.max(b, 0.01));
    }

    const minutes = num(get("Minutes"));
    if (minutes !== undefined) per90.minutes = minutes;

    for (const col of header) {
      if (!col.endsWith("_pct")) continue;
      const key = MARKSTATS_COLUMNS[col.slice(0, -4)];
      const v = num(get(col));
      if (key && v !== undefined) percentiles[key] = v;
    }

    rows.push({
      player: get("Player") ?? "",
      team: get("Team") ?? "",
      position,
      minutes,
      per90,
      percentiles,
    });
  }

  return rows;
}

// ---------------------------------------------------------------------------
// match_players_{League}_{Season}.json
//   { [matchId]: [{ playerName, teamName, xT, fields_gained_pass, fields_gained_carry }] }
// One row per player who appeared. Gives appearance counts + per-match xT
// for every season (pl_perf only publishes Minutes for the current season).
// ---------------------------------------------------------------------------

export type MarkstatsMatchPlayer = {
  playerName: string;
  teamName: string;
  xT: number;
  fields_gained_pass: number;
  fields_gained_carry: number;
};

export type MatchLogRollup = {
  appearances: number;
  teams: string[];
  /** Per-match xT in appearance order (for form). */
  xtByMatch: number[];
  xtTotal: number;
  fgPassTotal: number;
  fgCarryTotal: number;
};

export function parseMatchPlayers(json: unknown): Record<string, MarkstatsMatchPlayer[]> {
  if (!json || typeof json !== "object") return {};
  return json as Record<string, MarkstatsMatchPlayer[]>;
}

/** Aggregate per-match rows → per-player season rollup keyed by player name. */
export function rollupMatchPlayers(
  byMatch: Record<string, MarkstatsMatchPlayer[]>
): Record<string, MatchLogRollup> {
  const out: Record<string, MatchLogRollup> = {};
  for (const rows of Object.values(byMatch)) {
    for (const r of rows ?? []) {
      const key = normalizePlayerName(r.playerName);
      const acc = (out[key] ??= {
        appearances: 0,
        teams: [],
        xtByMatch: [],
        xtTotal: 0,
        fgPassTotal: 0,
        fgCarryTotal: 0,
      });
      acc.appearances += 1;
      if (!acc.teams.includes(r.teamName)) acc.teams.push(r.teamName);
      const xt = Number(r.xT) || 0;
      acc.xtByMatch.push(xt);
      acc.xtTotal += xt;
      acc.fgPassTotal += Number(r.fields_gained_pass) || 0;
      acc.fgCarryTotal += Number(r.fields_gained_carry) || 0;
    }
  }
  return out;
}

/**
 * Unicode-fold + collapse so "Caoimhín Kelleher" ≈ "Caoimhin Kelleher".
 * Also folds curly punctuation ("O’Reilly" → "o'reilly") and drops periods,
 * since sources disagree on typography for the same person.
 */
export function normalizePlayerName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2018\u2019\u02BC]/g, "'") // curly single quotes → '
    .replace(/[\u201C\u201D]/g, '"') // curly double quotes → "
    .replace(/\./g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}
