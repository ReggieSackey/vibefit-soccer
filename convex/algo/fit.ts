import { computeAbility, computeConfidence, computeRoleAbility } from "./ability";
import { formMultiplier } from "./form";
import { physicalFactor } from "./physical";
import {
  ROLE_TEMPLATES,
  criticalAxesFor,
  reshapeDemands,
  styleFromRecord,
} from "./roles";
import { clamp01, round3 } from "./stats";
import type {
  ClubStyle,
  FitResult,
  PlayerIdentity,
  RoleId,
  Tendencies,
} from "./types";

function positionPrior(player: PlayerIdentity, roleId: RoleId): number {
  // Observed positions count alongside listed ones. A coarse source tag
  // ("DF") stays, but the lineup adds the specific code ("CB") that the
  // per-role rules below actually key on.
  const listed = [...player.positions, ...(player.observedPositions ?? [])].map((p) =>
    p.toUpperCase()
  );
  const natural = ROLE_TEMPLATES[roleId]?.naturalPositions.map((p) =>
    p.toUpperCase()
  ) ?? [];

  if (listed.some((p) => natural.includes(p))) return 1;

  if (roleId === "rwb" || roleId === "lwb" || roleId === "rb" || roleId === "lb") {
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

  if (roleId === "dm" || roleId === "cm" || roleId === "am") {
    if (listed.some((p) => ["MF", "CM", "DM", "AM"].includes(p))) return 0.85;
  }

  if (roleId === "rw" || roleId === "lw") {
    if (listed.some((p) => ["FW", "AM", "RW", "LW", "WF"].includes(p))) return 0.85;
  }

  return 0.25;
}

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

function pct(n: number) {
  return `${Math.round(n * 100)}%`;
}

export function calculateFit(args: {
  tendencies: Tendencies;
  per90: Record<string, number>;
  cohort: Record<string, number>[];
  player: PlayerIdentity;
  roleId: RoleId;
  style: ClubStyle | Record<string, number>;
  ability?: number;
}): FitResult {
  const role = ROLE_TEMPLATES[args.roleId];
  if (!role) {
    throw new Error(`Unknown role: ${args.roleId}`);
  }
  const style =
    "press" in args.style && typeof args.style.press === "number"
      ? (args.style as ClubStyle)
      : styleFromRecord(args.style as Record<string, number>);

  const demands = reshapeDemands(role.demands, style, args.roleId);
  const axes = criticalAxesFor(args.roleId, style, role.criticalAxes);
  const t = args.tendencies as Record<string, number>;

  let weighted = 0;
  let weightSum = 0;
  const rows: {
    key: string;
    player: number;
    demand: number;
  }[] = [];

  for (const [key, weight] of Object.entries(demands)) {
    const playerVal = t[key] ?? 0;
    weighted += playerVal * weight;
    weightSum += weight;
    rows.push({ key, player: playerVal, demand: weight });
  }

  const styleFit = clamp01(weighted / (weightSum || 1));
  const prior = positionPrior(args.player, args.roleId);
  const critical = criticalAxisFactor(t, axes);
  const physical = physicalFactor(
    args.player,
    args.tendencies,
    args.roleId,
    style
  );
  const fit = clamp01(
    (styleFit * 0.6 + prior * 0.4) * critical * (0.85 + 0.15 * physical)
  );

  const ability = args.ability ?? computeAbility(args.per90, args.cohort);
  const roleAbility = computeRoleAbility(
    args.per90,
    args.cohort,
    args.roleId,
    style
  );
  const confidence = computeConfidence(args.player.minutes ?? 0);
  const fMult = formMultiplier(args.player.formTrend ?? 0);
  const placementScore = clamp01(
    fit * roleAbility * (0.5 + 0.5 * confidence) * fMult
  );

  const matches = [...rows]
    .sort((a, b) => b.player - a.player)
    .slice(0, 3)
    .map((r) => ({
      key: r.key,
      player: round3(r.player),
      demand: round3(r.demand),
      note: `strong ${r.key} (${pct(r.player)}; role weight ${pct(r.demand)})`,
    }));
  const gaps = [...rows]
    .sort((a, b) => a.player - b.player)
    .slice(0, 3)
    .map((r) => ({
      key: r.key,
      player: round3(r.player),
      demand: round3(r.demand),
      note: `weak ${r.key} (${pct(r.player)}; role weight ${pct(r.demand)})`,
    }));

  return {
    roleId: args.roleId,
    roleLabel: role.label,
    fit: round3(fit),
    ability: round3(ability),
    roleAbility: round3(roleAbility),
    confidence: round3(confidence),
    formMult: round3(fMult),
    placementScore: round3(placementScore),
    positionPrior: round3(prior),
    criticalFactor: round3(critical),
    physicalFactor: round3(physical),
    styleFit: round3(styleFit),
    matches,
    gaps,
  };
}
