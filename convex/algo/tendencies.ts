import type { TendencyAxis } from "../lib/canonicalStats";
import { axisFromStats } from "./stats";
import type { Tendencies } from "./types";

/**
 * Stat recipes per tendency axis.
 *
 * Each recipe lists (canonical key, weight) pairs. Keys the source doesn't
 * publish are skipped and weights renormalised, so the same axis works for
 * FBref-shaped rows (sca_per90…) and markstats-shaped rows (xthreat_per90…).
 *
 * markstats additions are genuinely better signals for some axes:
 *   progression → xThreat + fields-gained style carries + penbox carries
 *   pressing     → High Def Actions (actions high up the pitch, not a tackle proxy)
 *   possession   → passes + pass completion (volume * security)
 */
const AXIS_RECIPES: Record<TendencyAxis, [string, number][]> = {
  progression: [
    ["prog_passes_per90", 1.2],
    ["prog_carries_per90", 1.2],
    ["carries_into_final_third_per90", 1.0],
    ["carries_into_pen_area_per90", 0.8],
    ["prog_received_per90", 0.5],
    ["xthreat_per90", 0.8],
  ],
  width: [
    ["crosses_per90", 1.0],
    ["crosses_pen_area_per90", 0.8],
    ["touches_att_3rd_per90", 1.0],
  ],
  creation: [
    ["sca_per90", 1.0],
    ["key_passes_per90", 1.0],
    ["xAG_per90", 1.2],
    ["op_xga_per90", 1.2],
    ["xthreat_per90", 0.8],
    ["noncross_xt_per90", 0.5],
  ],
  finishing: [
    ["goals_per90", 1.2],
    ["npxG_per90", 1.2],
    ["shots_on_target_per90", 0.8],
  ],
  pressing: [
    ["high_def_actions_per90", 1.5],
    ["pressures_att_3rd_per90", 1.2],
    ["tackles_att_3rd_per90", 1.0],
    ["tackles_mid_3rd_per90", 0.6],
    ["challenges_per90", 0.8],
  ],
  defending: [
    // Pure defensive output volume. Deliberately NO high_def_actions — that is a
    // pressing signal; mixing it in makes attackers score as elite defenders.
    ["tackles_won_per90", 1.2],
    ["interceptions_per90", 1.2],
    ["clearances_per90", 1.5],
    ["blocks_per90", 1.0],
  ],
  dueling: [
    // 1v1 contest quality: dribbling + tackle success WITH a volume floor.
    // (tackles_won sits in `defending` and aerials_won in `aerial` — keep distinct.)
    ["take_ons_per90", 1.0],
    ["take_ons_success_per90", 1.0],
    ["challenge_tackles_per90", 0.6],
    ["duel_quality", 1.0],
  ],
  possession: [
    ["touches_per90", 1.0],
    ["touches_mid_3rd_per90", 1.0],
    ["passes_per90", 1.2],
    ["pass_completion_pct", 0.8],
  ],
  aerial: [
    ["aerials_won_per90", 1.4],
    ["aerials_contested_per90", 0.6],
    ["aerial_win_pct", 0.8],
  ],
};

function axisWithRecipe(
  per90: Record<string, number>,
  cohort: Record<string, number>[],
  axis: TendencyAxis
): number {
  const available = AXIS_RECIPES[axis].filter(([key]) => key in per90);
  if (available.length === 0) return 0.5; // no source data → neutral, flag via axisCoverage
  return axisFromStats(
    per90,
    cohort,
    available.map(([k]) => k),
    available.map(([, w]) => w)
  );
}

/** Which axes this row's source can actually measure (false = neutral placeholder). */
export function axisCoverage(per90: Record<string, number>): Record<TendencyAxis, boolean> {
  const out = {} as Record<TendencyAxis, boolean>;
  for (const axis of Object.keys(AXIS_RECIPES) as TendencyAxis[]) {
    out[axis] = AXIS_RECIPES[axis].some(([key]) => key in per90);
  }
  return out;
}

/** Build 0–1 tendency dials from canonical per90 vs a peer cohort. */
export function computeTendencies(
  per90: Record<string, number>,
  cohort: Record<string, number>[]
): Tendencies {
  const t = {} as Tendencies;
  for (const axis of Object.keys(AXIS_RECIPES) as TendencyAxis[]) {
    t[axis] = axisWithRecipe(per90, cohort, axis);
  }
  return t;
}

export function emptyTendencies(): Tendencies {
  const axes: TendencyAxis[] = [
    "progression",
    "width",
    "creation",
    "finishing",
    "pressing",
    "defending",
    "dueling",
    "possession",
    "aerial",
  ];
  return Object.fromEntries(axes.map((a) => [a, 0.5])) as Tendencies;
}
