/**
 * Canonical per90 / total stat keys for the VibeFit warehouse.
 *
 * Scrapers normalize INTO these names on write.
 * Algorithms read ONLY these names — no alias hunting at fit time.
 *
 * Pressing note: FBRef often lacks classic "pressures". Prefer
 * tackles_att_3rd / challenges / recoveries as press proxies.
 */

/** Tendency axes used by player models (0–1 later). */
export const TENDENCY_AXES = [
  "progression", // prog passes + carries
  "width", // crosses, wide touches proxy
  "creation", // SCA, key passes, xAG
  "finishing", // goals, npxG, shots
  "pressing", // att-third tackles, challenges, recoveries
  "defending", // tackles, ints, clearances
  "dueling", // take-ons / challenges
  "possession", // touches, pass volume / security
  "aerial", // aerials won / contested
] as const;

export type TendencyAxis = (typeof TENDENCY_AXES)[number];

/** Canonical per90 keys algorithms may depend on. */
export const CANONICAL_PER90_KEYS = [
  // Playing time helpers stored alongside
  "minutes",
  // Attack
  "goals_per90",
  "assists_per90",
  "npxG_per90",
  "xAG_per90",
  "shots_per90",
  "shots_on_target_per90",
  // Creation / progression
  "sca_per90",
  "gca_per90",
  "key_passes_per90",
  "prog_passes_per90",
  "prog_carries_per90",
  "passes_final_third_per90",
  "passes_pen_area_per90",
  "crosses_per90",
  "crosses_pen_area_per90",
  "through_balls_per90",
  "switches_per90",
  // Possession / carry
  "touches_per90",
  "touches_def_3rd_per90",
  "touches_mid_3rd_per90",
  "touches_att_3rd_per90",
  "take_ons_per90",
  "take_ons_success_per90",
  "carries_into_final_third_per90",
  "carries_into_pen_area_per90",
  // Defense / press proxies
  "tackles_per90",
  "tackles_won_per90",
  "tackles_def_3rd_per90",
  "tackles_mid_3rd_per90",
  "tackles_att_3rd_per90",
  "challenges_per90",
  "challenge_success_pct",
  "interceptions_per90",
  "blocks_per90",
  "clearances_per90",
  "errors_per90",
  "recoveries_per90",
  // Aerial / fouls
  "aerials_won_per90",
  "aerials_contested_per90",
  "aerial_win_pct",
  "fouls_committed_per90",
  "fouls_drawn_per90",
  "challenge_tackles_per90",
  // Legacy / optional if present
  "pressures_per90",
  "pressures_att_3rd_per90",
] as const;

export type CanonicalPer90Key = (typeof CANONICAL_PER90_KEYS)[number];

/**
 * Map messy FBRef / legacy keys → canonical warehouse keys.
 * Values that are already totals (not per90) are converted by callers using minutes.
 */
export const STAT_ALIASES: Record<string, CanonicalPer90Key | "minutes" | "appearances" | "goals" | "assists"> = {
  // Minutes / counting
  minutes: "minutes",
  Min: "minutes",
  MP: "appearances",
  appearances: "appearances",
  goals: "goals",
  Gls: "goals",
  assists: "assists",
  Ast: "assists",

  // Attack per90 / raw
  goals_per90: "goals_per90",
  assists_per90: "assists_per90",
  npxG_per90: "npxG_per90",
  npxg_per90: "npxG_per90",
  npxG: "npxG_per90",
  npxg: "npxG_per90",
  xAG_per90: "xAG_per90",
  xag_per90: "xAG_per90",
  xAG: "xAG_per90",
  shots_per90: "shots_per90",
  shots: "shots_per90",
  shots_on_target_per90: "shots_on_target_per90",
  shots_on_target: "shots_on_target_per90",

  // Creation / progression
  sca_per90: "sca_per90",
  sca: "sca_per90",
  gca_per90: "gca_per90",
  gca: "gca_per90",
  key_passes_per90: "key_passes_per90",
  key_passes: "key_passes_per90",
  assisted_shots: "key_passes_per90",
  assisted_shots_per90: "key_passes_per90",
  prog_passes_per90: "prog_passes_per90",
  progressive_passes: "prog_passes_per90",
  progressive_passes_per90: "prog_passes_per90",
  prog_carries_per90: "prog_carries_per90",
  progressive_carries: "prog_carries_per90",
  progressive_carries_per90: "prog_carries_per90",
  passes_final_third_per90: "passes_final_third_per90",
  passes_into_final_third: "passes_final_third_per90",
  passes_pen_area_per90: "passes_pen_area_per90",
  passes_into_penalty_area: "passes_pen_area_per90",
  crosses_per90: "crosses_per90",
  crosses: "crosses_per90",
  crosses_pen_area_per90: "crosses_pen_area_per90",
  crosses_into_penalty_area: "crosses_pen_area_per90",
  through_balls_per90: "through_balls_per90",
  through_balls: "through_balls_per90",
  switches_per90: "switches_per90",
  switches: "switches_per90",

  // Possession
  touches_per90: "touches_per90",
  touches: "touches_per90",
  touches_def_3rd_per90: "touches_def_3rd_per90",
  touches_def_3rd: "touches_def_3rd_per90",
  touches_mid_3rd_per90: "touches_mid_3rd_per90",
  touches_mid_3rd: "touches_mid_3rd_per90",
  touches_att_3rd_per90: "touches_att_3rd_per90",
  touches_att_3rd: "touches_att_3rd_per90",
  take_ons_per90: "take_ons_per90",
  take_ons: "take_ons_per90",
  take_ons_attempted: "take_ons_per90",
  take_ons_success_per90: "take_ons_success_per90",
  take_ons_successful: "take_ons_success_per90",
  carries_into_final_third_per90: "carries_into_final_third_per90",
  carries_into_final_third: "carries_into_final_third_per90",
  carries_into_pen_area_per90: "carries_into_pen_area_per90",
  carries_into_penalty_area: "carries_into_pen_area_per90",

  // Defense / press proxies
  tackles_per90: "tackles_per90",
  tackles: "tackles_per90",
  tackles_won_per90: "tackles_won_per90",
  tackles_won: "tackles_won_per90",
  tackles_def_3rd_per90: "tackles_def_3rd_per90",
  tackles_def_3rd: "tackles_def_3rd_per90",
  "tackles_(def_3rd)": "tackles_def_3rd_per90",
  tackles_mid_3rd_per90: "tackles_mid_3rd_per90",
  tackles_mid_3rd: "tackles_mid_3rd_per90",
  tackles_att_3rd_per90: "tackles_att_3rd_per90",
  tackles_att_3rd: "tackles_att_3rd_per90",
  challenges_per90: "challenges_per90",
  dribbles_challenged: "challenges_per90",
  challenge_success_pct: "challenge_success_pct",
  interceptions_per90: "interceptions_per90",
  interceptions: "interceptions_per90",
  blocks_per90: "blocks_per90",
  blocks: "blocks_per90",
  clearances_per90: "clearances_per90",
  clearances: "clearances_per90",
  errors_per90: "errors_per90",
  errors: "errors_per90",
  recoveries_per90: "recoveries_per90",
  ball_recoveries: "recoveries_per90",
  pressures_per90: "pressures_per90",
  pressures: "pressures_per90",
  pressures_att_3rd_per90: "pressures_att_3rd_per90",
  pressures_att_3rd: "pressures_att_3rd_per90",

  // Aerial / fouls
  aerials_won_per90: "aerials_won_per90",
  aerials_won: "aerials_won_per90",
  aerials_contested_per90: "aerials_contested_per90",
  aerials_contested: "aerials_contested_per90",
  aerial_win_pct: "aerial_win_pct",
  fouls_committed_per90: "fouls_committed_per90",
  fouls: "fouls_committed_per90",
  fouls_drawn_per90: "fouls_drawn_per90",
  fouls_drawn: "fouls_drawn_per90",
  challenge_tackles_per90: "challenge_tackles_per90",
  challenge_tackles: "challenge_tackles_per90",
  xg_assist: "xAG_per90",
  xg_assist_per90: "xAG_per90",
};

const COUNTING_KEYS = new Set(["minutes", "appearances", "goals", "assists"]);
const RATE_KEYS = new Set<string>(CANONICAL_PER90_KEYS.filter((k) => k !== "minutes"));

/**
 * Flatten nested/legacy per90 bags into canonical per90 numbers.
 * Raw counting stats that are NOT already per90 are divided by 90s when minutes known.
 */
export function normalizeToCanonicalPer90(
  raw: Record<string, unknown>,
  minutes?: number
): Record<string, number> {
  const flat: Record<string, unknown> = { ...raw };
  if (raw.additional && typeof raw.additional === "object") {
    Object.assign(flat, raw.additional as Record<string, unknown>);
  }

  const out: Record<string, number> = {};
  const nineties = minutes && minutes > 0 ? minutes / 90 : undefined;

  for (const [key, value] of Object.entries(flat)) {
    if (typeof value !== "number" || Number.isNaN(value)) continue;
    const canonical = STAT_ALIASES[key] ?? STAT_ALIASES[key.toLowerCase()];
    if (!canonical) continue;

    if (COUNTING_KEYS.has(canonical)) {
      // totals handled elsewhere; skip in per90 map except minutes marker
      if (canonical === "minutes") out.minutes = value;
      continue;
    }

    const alreadyPer90 = key.includes("per90") || key.endsWith("_90");
    if (alreadyPer90 || !nineties) {
      out[canonical] = value;
    } else if (RATE_KEYS.has(canonical) && canonical !== "challenge_success_pct" && canonical !== "aerial_win_pct") {
      out[canonical] = value / nineties;
    } else {
      out[canonical] = value;
    }
  }

  return out;
}

export function extractTotals(raw: Record<string, unknown>, metricsTotals?: {
  minutes?: number;
  appearances?: number;
  goals?: number;
  assists?: number;
}): {
  minutes: number;
  appearances: number;
  goals: number;
  assists: number;
} {
  const fromRaw = (k: string) => {
    const v = raw[k];
    return typeof v === "number" ? v : undefined;
  };

  return {
    minutes: metricsTotals?.minutes ?? fromRaw("minutes") ?? 0,
    appearances: metricsTotals?.appearances ?? fromRaw("appearances") ?? fromRaw("MP") ?? 0,
    goals: metricsTotals?.goals ?? fromRaw("goals") ?? fromRaw("Gls") ?? 0,
    assists: metricsTotals?.assists ?? fromRaw("assists") ?? fromRaw("Ast") ?? 0,
  };
}
