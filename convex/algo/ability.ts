import { axisFromStats, clamp01 } from "./stats";
import type { ClubStyle, RoleId } from "./types";

/**
 * Percentile-average of the keys that this data source actually publishes.
 * Missing keys are dropped and weights renormalised so a markstats row
 * (no sca / pressures) and an FBref row both score fairly.
 */
function availableAxis(
  per90: Record<string, number>,
  cohort: Record<string, number>[],
  keys: string[],
  weights?: number[]
): number {
  const present: string[] = [];
  const w: number[] = [];
  keys.forEach((key, i) => {
    if (key in per90) {
      present.push(key);
      w.push(weights?.[i] ?? 1);
    }
  });
  if (present.length === 0) return 0.5;
  return axisFromStats(per90, cohort, present, w);
}

export function computeAbility(
  per90: Record<string, number>,
  cohort: Record<string, number>[]
): number {
  return availableAxis(per90, cohort, [
    "npxG_per90",
    "xAG_per90",
    "op_xga_per90",
    "sca_per90",
    "xthreat_per90",
    "prog_passes_per90",
    "prog_carries_per90",
    "tackles_won_per90",
    "interceptions_per90",
    "high_def_actions_per90",
  ]);
}

export function computeRoleAbility(
  per90: Record<string, number>,
  cohort: Record<string, number>[],
  roleId: RoleId,
  style?: ClubStyle
): number {
  if (roleId === "st") {
    const wide = style && style.width >= 0.65;
    return availableAxis(
      per90,
      cohort,
      wide
        ? [
            "goals_per90",
            "npxG_per90",
            "shots_on_target_per90",
            "aerials_won_per90",
            "sca_per90",
            "aerial_win_pct",
          ]
        : ["goals_per90", "npxG_per90", "shots_on_target_per90", "sca_per90", "op_xga_per90"],
      wide ? [1.4, 1.4, 0.9, 1.2, 0.3, 0.6] : [1.5, 1.5, 1.0, 0.4, 0.6]
    );
  }
  if (roleId === "cb") {
    return availableAxis(
      per90,
      cohort,
      [
        "tackles_won_per90",
        "interceptions_per90",
        "clearances_per90",
        "blocks_per90",
        "aerials_won_per90",
        "aerial_win_pct",
        "prog_passes_per90",
      ],
      [1.1, 1.2, 1.2, 0.8, 1.0, 0.6, 0.4]
    );
  }
  if (roleId === "rwb" || roleId === "lwb" || roleId === "rb" || roleId === "lb") {
    return availableAxis(
      per90,
      cohort,
      [
        "prog_carries_per90",
        "prog_passes_per90",
        "tackles_att_3rd_per90",
        "high_def_actions_per90",
        "crosses_per90",
        "tackles_won_per90",
        "sca_per90",
        "op_xga_per90",
      ],
      [1.2, 1.0, 1.2, 1.2, 1.0, 0.8, 0.5, 0.5]
    );
  }
  if (roleId === "dm" || roleId === "cm") {
    return availableAxis(per90, cohort, [
      "prog_passes_per90",
      "tackles_won_per90",
      "interceptions_per90",
      "sca_per90",
      "touches_per90",
      "passes_per90",
    ]);
  }
  if (roleId === "am" || roleId === "rw" || roleId === "lw") {
    return availableAxis(per90, cohort, [
      "sca_per90",
      "xAG_per90",
      "op_xga_per90",
      "npxG_per90",
      "prog_carries_per90",
      "shots_on_target_per90",
    ]);
  }
  return computeAbility(per90, cohort);
}

export function computeConfidence(minutes: number): number {
  return clamp01(0.25 + 0.75 * clamp01(minutes / 900));
}
