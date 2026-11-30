/**
 * Minimal algorithm lab — ability, tendencies, style-conditioned fit.
 * All scores 0–1. Peer-normalized within the lab kit (relative, not league-wide).
 */

import {
  LAB_PLAYERS,
  LAB_SYSTEM,
  toPer90,
  type LabPlayer,
  type LabRoleId,
  type LabPer90,
  type LabStyle,
  type LabSystemDef,
} from "./fixtures";
import { formTrendFor } from "./form";

export type Tendencies = {
  progression: number;
  width: number;
  creation: number;
  finishing: number;
  pressing: number;
  defending: number;
  dueling: number;
  possession: number;
  aerial: number;
};

export type PlayerModel = {
  player: LabPlayer;
  per90: LabPer90;
  ability: number;
  confidence: number;
  tendencies: Tendencies;
};

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}

/** Rank percentile within peers (0–1). Ties get mid-rank. */
function percentileAmong(value: number, peers: number[]) {
  if (peers.length === 0) return 0.5;
  const sorted = [...peers].sort((a, b) => a - b);
  let below = 0;
  let equal = 0;
  for (const p of sorted) {
    if (p < value) below++;
    else if (p === value) equal++;
  }
  return (below + equal * 0.5) / sorted.length;
}

function get(p: LabPer90, key: string) {
  return p[key] ?? 0;
}

function buildCohort() {
  return LAB_PLAYERS.map((player) => ({ player, per90: toPer90(player) }));
}

function axisFromStats(
  per90: LabPer90,
  cohort: { per90: LabPer90 }[],
  keys: string[],
  weights?: number[]
) {
  const w = weights ?? keys.map(() => 1);
  const sumW = w.reduce((a, b) => a + b, 0) || 1;
  const parts = keys.map((key, i) => {
    const peers = cohort.map((c) => get(c.per90, key));
    return percentileAmong(get(per90, key), peers) * w[i];
  });
  return clamp01(parts.reduce((a, b) => a + b, 0) / sumW);
}

export function computeTendencies(
  per90: LabPer90,
  cohort: { per90: LabPer90 }[]
): Tendencies {
  return {
    progression: axisFromStats(per90, cohort, [
      "progressive_passes_per90",
      "progressive_carries_per90",
      "carries_into_final_third_per90",
    ]),
    width: axisFromStats(per90, cohort, [
      "crosses_per90",
      "crosses_into_penalty_area_per90",
      "touches_att_3rd_per90",
    ]),
    creation: axisFromStats(per90, cohort, [
      "sca_per90",
      "assisted_shots_per90",
      "xg_assist_per90",
    ]),
    finishing: axisFromStats(
      per90,
      cohort,
      ["goals_per90", "npxg_per90", "shots_on_target_per90"],
      [1.2, 1.2, 0.8]
    ),
    pressing: axisFromStats(per90, cohort, [
      "tackles_att_3rd_per90",
      "tackles_mid_3rd_per90",
      "challenges_per90",
    ]),
    // Clearances/blocks/ints define CB defending; raw tackles inflate FB scores
    defending: axisFromStats(
      per90,
      cohort,
      ["tackles_per90", "interceptions_per90", "clearances_per90", "blocks_per90"],
      [0.4, 1.2, 1.5, 1.0]
    ),
    dueling: axisFromStats(per90, cohort, [
      "take_ons_per90",
      "take_ons_won_per90",
      "challenge_tackles_per90",
    ]),
    possession: axisFromStats(per90, cohort, [
      "touches_per90",
      "touches_mid_3rd_per90",
    ]),
    aerial: axisFromStats(
      per90,
      cohort,
      ["aerials_won_per90", "aerials_contested_per90"],
      [1.4, 0.6]
    ),
  };
}

/** General ability — used when no role context. */
export function computeAbility(
  per90: LabPer90,
  cohort: { per90: LabPer90 }[]
): number {
  const keys = [
    "npxg_per90",
    "xg_assist_per90",
    "sca_per90",
    "progressive_passes_per90",
    "progressive_carries_per90",
    "tackles_won_per90",
    "interceptions_per90",
  ];
  return axisFromStats(per90, cohort, keys);
}

/**
 * Role-conditioned ability: specialists aren't punished for being one-dimensional
 * when evaluating them in their job.
 */
export function computeRoleAbility(
  per90: LabPer90,
  cohort: { per90: LabPer90 }[],
  roleId: LabRoleId,
  style?: LabStyle
): number {
  if (roleId === "st") {
    const wide = style && style.width >= 0.65;
    return axisFromStats(
      per90,
      cohort,
      wide
        ? [
            "goals_per90",
            "npxg_per90",
            "shots_on_target_per90",
            "aerials_won_per90",
            "sca_per90",
          ]
        : ["goals_per90", "npxg_per90", "shots_on_target_per90", "sca_per90"],
      wide ? [1.4, 1.4, 0.9, 1.2, 0.3] : [1.5, 1.5, 1.0, 0.4]
    );
  }
  if (roleId === "cb") {
    return axisFromStats(
      per90,
      cohort,
      [
        "tackles_won_per90",
        "interceptions_per90",
        "clearances_per90",
        "blocks_per90",
        "aerials_won_per90",
        "progressive_passes_per90",
      ],
      [1.1, 1.2, 1.2, 0.8, 1.0, 0.4]
    );
  }
  if (roleId === "rwb" || roleId === "lwb") {
    return axisFromStats(
      per90,
      cohort,
      [
        "progressive_carries_per90",
        "progressive_passes_per90",
        "tackles_att_3rd_per90",
        "crosses_per90",
        "tackles_won_per90",
        "sca_per90",
      ],
      [1.2, 1.0, 1.2, 1.0, 0.8, 0.5]
    );
  }
  return computeAbility(per90, cohort);
}

/** Minutes sample → base confidence. */
export function computeConfidence(player: LabPlayer): number {
  const fromMinutes = clamp01(player.minutes / 900);
  return clamp01(0.25 + 0.75 * fromMinutes);
}

/**
 * Form lifts/cuts placement.
 * trend -1..+1 → multiplier 0.8..1.2
 */
export function formMultiplier(trend: number): number {
  const t = Math.max(-1, Math.min(1, trend));
  return 1 + 0.2 * t;
}

export function buildAllModels(): PlayerModel[] {
  const cohort = buildCohort();
  return cohort.map(({ player, per90 }) => {
    // Prefer FBRef-derived form when present; fixtures stay as fallback
    const formTrend = formTrendFor(player.id);
    const withForm = { ...player, formTrend };
    return {
      player: withForm,
      per90,
      ability: computeAbility(per90, cohort),
      confidence: computeConfidence(withForm),
      tendencies: computeTendencies(per90, cohort),
    };
  });
}

/**
 * Club style reshapes the role's job description.
 * High press → more pressing weight. High width → more aerial/width.
 */
export function reshapeDemands(
  base: Record<string, number>,
  style: LabStyle,
  roleId: LabRoleId
): Record<string, number> {
  const d: Record<string, number> = { ...base };
  const pressShift = (style.press - 0.5) * 0.5; // ~-0.25..+0.25
  const widthShift = (style.width - 0.5) * 0.5;

  if (roleId === "st" || roleId === "rwb" || roleId === "lwb") {
    d.pressing = clamp01((d.pressing ?? 0) + pressShift);
  }
  if (roleId === "st") {
    d.aerial = clamp01((d.aerial ?? 0.05) + widthShift);
    // Crossing teams care less about press from the 9
    d.pressing = clamp01((d.pressing ?? 0) - widthShift * 0.6);
  }
  if (roleId === "rwb" || roleId === "lwb") {
    d.width = clamp01((d.width ?? 0) + widthShift);
  }
  if (roleId === "cb" && style.width >= 0.65) {
    d.aerial = clamp01((d.aerial ?? 0.1) + 0.1);
  }

  const sum = Object.values(d).reduce((a, b) => a + b, 0) || 1;
  for (const k of Object.keys(d)) d[k] = d[k] / sum;
  return d;
}

/** Style can add must-haves (e.g. aerial for crossing #9). */
export function criticalAxesFor(
  roleId: LabRoleId,
  style: LabStyle,
  base: readonly string[]
): string[] {
  const axes = [...base];
  if (roleId === "st" && style.width >= 0.65 && !axes.includes("aerial")) {
    axes.push("aerial");
  }
  if (
    (roleId === "st" || roleId === "rwb" || roleId === "lwb") &&
    style.press >= 0.7 &&
    !axes.includes("pressing")
  ) {
    // Soft: pressing already in WB critical; for ST only add if not already finishing-only test risk
    if (roleId !== "st") axes.push("pressing");
  }
  return axes;
}

function positionPrior(player: LabPlayer, roleId: LabRoleId): number {
  const listed = player.listedPositions.map((p) => p.toUpperCase());
  const natural = LAB_SYSTEM.roles[roleId].naturalPositions.map((p) =>
    p.toUpperCase()
  );

  if (listed.some((p) => natural.includes(p))) return 1;

  if (roleId === "rwb" || roleId === "lwb") {
    if (listed.some((p) => ["RB", "LB", "FB", "WB", "RWB", "LWB"].includes(p)))
      return 1;
    if (listed.some((p) => ["RW", "LW", "AM"].includes(p))) return 0.55;
    if (listed.some((p) => ["MF", "FW"].includes(p))) return 0.45;
    if (listed.some((p) => ["CB", "ST", "CF", "GK"].includes(p))) return 0.15;
  }

  if (roleId === "st") {
    if (listed.some((p) => ["ST", "CF"].includes(p))) return 1;
    if (
      listed.some((p) => ["FW"].includes(p)) &&
      !listed.some((p) => ["AM", "RW", "LW"].includes(p))
    )
      return 0.7;
    if (listed.some((p) => ["AM", "RW", "LW"].includes(p))) return 0.4;
    if (listed.some((p) => ["MF"].includes(p))) return 0.3;
  }

  if (roleId === "cb") {
    if (listed.some((p) => ["CB"].includes(p))) return 1;
    if (listed.some((p) => ["FB", "RB", "LB", "WB"].includes(p))) return 0.25;
    if (listed.some((p) => ["DF"].includes(p))) return 0.35;
  }

  return 0.25;
}

/** Preferred foot soft prior for wide roles. */
export function footFactor(player: LabPlayer, roleId: LabRoleId): number {
  if (roleId === "rwb") {
    if (player.foot === "R" || player.foot === "B") return 1;
    return 0.82; // left-footed on the right — usable, not ideal
  }
  if (roleId === "lwb") {
    if (player.foot === "L" || player.foot === "B") return 1;
    return 0.82;
  }
  return 1;
}

/**
 * Height + foot soft score (0–1). Crossing systems reward tall aerial #9s.
 */
export function physicalFactor(
  player: LabPlayer,
  tendencies: Tendencies,
  roleId: LabRoleId,
  style: LabStyle
): number {
  let f = footFactor(player, roleId); // 0.82 or 1

  if (roleId === "st" && style.width >= 0.65) {
    const tall = player.heightCm >= 185;
    const short = player.heightCm < 175;
    const aerialOk = tendencies.aerial >= 0.55;
    if (tall && aerialOk) f = Math.min(1, f * 1.08);
    else if (short && tendencies.aerial < 0.4) f *= 0.82;
    else if (short) f *= 0.9;
  }

  if (roleId === "cb" && player.heightCm >= 188 && tendencies.aerial >= 0.5) {
    f = Math.min(1, f * 1.05);
  }

  return clamp01(f);
}

/** Critical axes: geometric mean penalty if weak where the role can't compromise. */
function criticalAxisFactor(
  tendencies: Record<string, number>,
  axes: string[]
): number {
  if (axes.length === 0) return 1;
  const vals = axes.map((a) => tendencies[a] ?? 0);
  const geo = Math.exp(
    vals.reduce((s, v) => s + Math.log(Math.max(v, 0.05)), 0) / vals.length
  );
  return clamp01(0.35 + 0.65 * geo);
}

export type FitResult = {
  playerId: string;
  playerName: string;
  roleId: LabRoleId;
  roleLabel: string;
  systemId: string;
  fit: number;
  ability: number;
  roleAbility: number;
  confidence: number;
  formMult: number;
  placementScore: number;
  positionPrior: number;
  criticalFactor: number;
  physicalFactor: number;
  styleFit: number;
  matches: { key: string; player: number; demand: number; note: string }[];
  gaps: { key: string; player: number; demand: number; note: string }[];
};

export type FitOptions = {
  cohort?: { per90: LabPer90 }[];
  system?: LabSystemDef;
  /** Override form for A/B tests */
  formTrend?: number;
};

export function calculateFit(
  model: PlayerModel,
  roleId: LabRoleId,
  cohortOrOpts?: { per90: LabPer90 }[] | FitOptions,
  maybeOpts?: FitOptions
): FitResult {
  // Support legacy (model, role, cohort) and (model, role, opts)
  let opts: FitOptions = {};
  if (Array.isArray(cohortOrOpts)) {
    opts = { ...(maybeOpts ?? {}), cohort: cohortOrOpts };
  } else if (cohortOrOpts) {
    opts = cohortOrOpts;
  }

  const system = opts.system ?? LAB_SYSTEM;
  const role = system.roles[roleId];
  const style = system.style;
  const demands = reshapeDemands(
    role.demands as Record<string, number>,
    style,
    roleId
  );
  const axes = criticalAxesFor(
    roleId,
    style,
    role.criticalAxes as readonly string[]
  );
  const t = model.tendencies as Record<string, number>;
  const peers = opts.cohort ?? LAB_PLAYERS.map((p) => ({ per90: toPer90(p) }));
  const formTrend = opts.formTrend ?? model.player.formTrend;

  let weighted = 0;
  let weightSum = 0;
  const rows: {
    key: string;
    player: number;
    demand: number;
    weight: number;
    score: number;
  }[] = [];

  for (const [key, weight] of Object.entries(demands)) {
    const playerVal = t[key] ?? 0;
    weighted += playerVal * weight;
    weightSum += weight;
    rows.push({
      key,
      player: playerVal,
      demand: weight,
      weight,
      score: playerVal * weight,
    });
  }

  const styleFit = clamp01(weighted / (weightSum || 1));
  const prior = positionPrior(model.player, roleId);
  const critical = criticalAxisFactor(t, axes);
  const physical = physicalFactor(
    model.player,
    model.tendencies,
    roleId,
    style
  );
  // Style leads; prior keeps off-position all-rounders from outranking naturals
  const fit = clamp01(
    (styleFit * 0.6 + prior * 0.4) * critical * (0.85 + 0.15 * physical)
  );

  const roleAbility = computeRoleAbility(model.per90, peers, roleId, style);
  const fMult = formMultiplier(formTrend);
  const placementScore = clamp01(
    fit * roleAbility * (0.5 + 0.5 * model.confidence) * fMult
  );

  const matches = [...rows]
    .sort((a, b) => b.player - a.player)
    .slice(0, 3)
    .map((r) => ({
      key: r.key,
      player: round(r.player),
      demand: round(r.demand),
      note: `strong ${r.key} (${pct(r.player)}; role weight ${pct(r.demand)})`,
    }));
  const gaps = [...rows]
    .sort((a, b) => a.player - b.player)
    .slice(0, 3)
    .map((r) => ({
      key: r.key,
      player: round(r.player),
      demand: round(r.demand),
      note: `weak ${r.key} (${pct(r.player)}; role weight ${pct(r.demand)})`,
    }));

  return {
    playerId: model.player.id,
    playerName: model.player.name,
    roleId,
    roleLabel: role.label,
    systemId: system.id,
    fit: round(fit),
    ability: round(model.ability),
    roleAbility: round(roleAbility),
    confidence: round(model.confidence),
    formMult: round(fMult),
    placementScore: round(placementScore),
    positionPrior: round(prior),
    criticalFactor: round(critical),
    physicalFactor: round(physical),
    styleFit: round(styleFit),
    matches,
    gaps,
  };
}

function round(n: number) {
  return Math.round(n * 1000) / 1000;
}
function pct(n: number) {
  return `${Math.round(n * 100)}%`;
}
