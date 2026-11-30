import type { TendencyAxis } from "../lib/canonicalStats";
import { ROLE_TEMPLATES, reshapeDemands } from "./roles";
import type { ClubStyle, RoleId } from "./types";

/**
 * Observed team shape → engine roles.
 *
 * markstats publishes each team's most-used lineup as Football-Manager style
 * position codes with average pitch positions (metres) and the share of the
 * team's passing between every pair of positions:
 *
 *   team_pass_network_{League}_{Season}.json
 *   { "Arsenal": { shape: ["GK","DC-L",…], games, games_total,
 *                   nodes: [{ role:"DMC-R", x:50.3, y:24.8, player:"Declan Rice", starts:9 }],
 *                   edges: [{ a:"AMC", b:"DMC-R", share:5.19 }] } }
 *
 * This module is the ONLY place that knows what those codes mean. Everything
 * downstream (fit scores, the canvas) keeps speaking the engine's 12 roles.
 *
 * Pure module — no Convex runtime. Safe to import from scripts/ and tests.
 */

// ---------------------------------------------------------------------------
// Position codes
// ---------------------------------------------------------------------------

export type ParsedCode = {
  /** Raw code, e.g. "DMC-R". Kept so the UI can show what the source said. */
  code: string;
  /** Engine role that evaluates this slot. */
  role: RoleId;
  /** Outfield line: 0 GK, 1 defence, 2 pivot, 3 midfield, 4 creator, 5 wing, 6 forward. */
  line: number;
  /** -1 = left, 0 = centre, +1 = right. `null` when the code gives no side. */
  side: -1 | 0 | 1 | null;
  /** Human-readable label, e.g. "Left centre-back". */
  label: string;
};

/**
 * Split a code into its group, whether it's a CENTRE slot, and its side.
 * A code is always
 *
 *   GROUP ["C"] [side]        side = "L" | "R" | "-L" | "-R" | "-C"
 *
 * where GROUP ∈ {GK, D, DM, M, AM, F}. "C" marks the centre of a group and
 * changes what a side means:
 *
 *   "DC-L"  → D,  centre, left    centre-back on the LEFT OF THE PAIR (still a CB)
 *   "DL"    → D,  wide,   left    the actual left-back
 *   "DMC-R" → DM, centre, right   right half of a double pivot
 *   "DML"   → DM, wide,   left    left holding midfielder in a three
 *   "FW"    → F,  —,      —       a lone striker has no side
 *
 * Without the "C", a side means "out wide". With it, the side only says which
 * half of a central pairing — and that distinction is the difference between
 * scoring Gabriel as a centre-back or as a left-back.
 */
const CODE_RE = /^(GK|DM|AM|D|M|F|FW|ST|CF)(C)?(?:-([LRC]))?([LR])?$/;

type CodeSplit = {
  group: "GK" | "D" | "DM" | "M" | "AM" | "F";
  /** True when "C" was present (or implied): this is a central slot. */
  centre: boolean;
  side: -1 | 0 | 1 | null;
};

function splitCode(code: string): CodeSplit | null {
  const m = code.match(CODE_RE);
  if (!m) return null;
  // "FW", "ST", "CF" are all just forwards to the engine.
  const group = (m[1] === "FW" || m[1] === "ST" || m[1] === "CF" ? "F" : m[1]) as CodeSplit["group"];
  const sideCh = m[3] ?? m[4];
  const side = sideCh === "L" ? -1 : sideCh === "R" ? 1 : sideCh === "C" ? 0 : null;
  // Explicit "C", or a "-C" side. A bare "M"/"AM" with no side at all is
  // central by default; so is anything with no side EXCEPT full-backs, which
  // are always written with their side.
  const centre = m[2] === "C" || side === 0 || (side === null && group !== "D");
  return { group, centre, side };
}

/**
 * Codes seen in the 2026-27 files (96 teams), by group:
 *   GK
 *   DC(-C|-L|-R)            centre-backs
 *   DL, DR                  full-backs
 *   DMC(-L|-R), DML, DMR    holding midfielders
 *   MC(-C|-L|-R), ML, MR    central midfielders
 *   AMC(-L|-R), AML, AMR    attacking midfielders / wide creators
 *   FW, FW-L, FW-R, FWL, FWR, ST, CF
 *
 * The mapping is by GROUP + SIDE so an unseen variant of a known group still
 * lands on a sensible role instead of being dropped.
 */
export function parsePositionCode(code: string): ParsedCode | null {
  const c = code.trim().toUpperCase();
  const split = c ? splitCode(c) : null;
  if (!split) return null;
  const { group, centre, side } = split;
  // "Wide" means a genuinely out-wide slot. A central player with a side
  // (DC-L = left centre-back) is NOT wide — that side is just which half of
  // the pairing they occupy.
  const wide = !centre && (side === -1 || side === 1);

  let role: RoleId;
  let line: number;
  let what: string;

  if (group === "GK") {
    role = "gk"; line = 0; what = "Goalkeeper";
  } else if (group === "D") {
    if (wide) { role = side === -1 ? "lb" : "rb"; what = "full-back"; }
    else { role = "cb"; what = "centre-back"; }
    line = 1;
  } else if (group === "DM") {
    role = "dm"; line = 2; what = "holding midfielder";
  } else if (group === "M") {
    // A wide central midfielder (ML/MR) is a wide player in a midfield four;
    // the engine scores those with its winger role.
    if (wide) { role = side === -1 ? "lw" : "rw"; what = "wide midfielder"; }
    else { role = "cm"; what = "midfielder"; }
    line = 3;
  } else if (group === "AM") {
    // Wide attacking midfielders (AML/AMR) are wingers, but they sit in the
    // midfield band for the formation string (a 4-3-3's "3" includes its wingers
    // only when they're level with the midfield — the COORDINATES decide that,
    // not the code; see formationString).
    if (wide) { role = side === -1 ? "lw" : "rw"; line = 5; what = "winger"; }
    else { role = "am"; line = 4; what = "attacking midfielder"; }
  } else {
    role = "st"; line = 6; what = side === null ? "centre forward" : "forward";
  }

  // "side" is pitch side, not foot: a right-footed left back is common.
  const sideLabel = side === -1 ? "Left " : side === 1 ? "Right " : "";
  const label = role === "gk" ? what : sideLabel ? `${sideLabel}${what}` : capitalize(what);
  return { code: c, role, line, side, label };
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ---------------------------------------------------------------------------
// Pitch coordinates
// ---------------------------------------------------------------------------

/** Pitch dimensions markstats positions are measured on (metres). */
export const PITCH_LENGTH_M = 105;
export const PITCH_WIDTH_M = 68;

/**
 * markstats x/y in metres → the engine's 0–1 pitch coordinates.
 *
 * Engine convention (ROLE_TEMPLATES.defaultX/Y, tactics.roles, canvases):
 * x = 0 own goal → x = 1 opponent goal; y = 0 LEFT touchline → y = 1 right.
 *
 * markstats' axes, established from the 2026-27 files:
 *   GK x≈12, deepest defender x≈36, striker x≈71–77  → x runs up the pitch.
 *   Saka (AMR, right wing) y≈10.6, Tzolis (AML) y≈55.8 → y grows to the LEFT,
 *   so y is flipped here.
 */
export function metresToPitch(x: number, y: number): { x: number; y: number } {
  return {
    x: round3(clamp01(x / PITCH_LENGTH_M)),
    y: round3(clamp01(1 - y / PITCH_WIDTH_M)),
  };
}

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}

function round3(n: number) {
  return Math.round(n * 1000) / 1000;
}

// ---------------------------------------------------------------------------
// Shape → slots
// ---------------------------------------------------------------------------

export type ShapeNode = {
  role: string;
  x: number;
  y: number;
  player?: string;
  starts?: number;
};

export type ShapeEdge = { a: string; b: string; share: number };

export type ShapeInput = {
  shape: string[];
  games: number;
  gamesTotal: number;
  nodes: ShapeNode[];
  edges?: ShapeEdge[];
};

export type ShapeSlot = {
  /** Stable per-slot id: the code, lowercased ("dc-l"). Unique within a shape. */
  id: string;
  /** Engine role that evaluates this slot. */
  role: RoleId;
  /** Raw source code ("DC-L"). */
  code: string;
  /** Human label ("Left centre-back"). */
  label: string;
  /** 0–1 pitch coordinates. */
  x: number;
  y: number;
  /** Who played here most often, per the source. */
  player?: string;
  starts?: number;
  /** Share of the team's passing this slot takes part in (0–1). */
  involvement: number;
};

export type ShapeResult = {
  slots: ShapeSlot[];
  /** e.g. "4-3-3" — players per outfield band, defence→attack. */
  formation: string;
  /** games / gamesTotal: how often the team actually used this shape. */
  confidence: number;
  games: number;
  gamesTotal: number;
  /** Passing links between slots, by slot id. `share` is a % of team passing. */
  links: Array<{ from: string; to: string; share: number }>;
  /** Position codes this module couldn't map (skipped). */
  unmapped: string[];
};

/** Slots ordered back → front, then left → right (the order a lineup sheet reads). */
function sortSlots(a: ShapeSlot, b: ShapeSlot): number {
  if (a.x !== b.x) return a.x - b.x;
  return a.y - b.y;
}

/**
 * Formation string ("4-3-3") from the players' position CODES.
 *
 * Deliberately NOT from the coordinates: markstats' positions are
 * IN-POSSESSION averages, where full-backs push up level with the pivot
 * (Arsenal: White x≈0.51, Rice x≈0.48). There is no depth gap to find there.
 * The codes, by contrast, describe each player's job, and their groups are
 * exactly the formation's lines:
 *
 *   D*            defence      (DC, DC-L, DL, DR)
 *   DM*, M*       midfield     (DMC-R, MC-L, ML)
 *   AM*, F*       attack       (AML, AMC, FW)
 *
 * Convention: these strings are NAMES, not measurements — a 3-4-3's wing-backs
 * are defenders out of possession and midfielders in it, so no counting rule
 * is "correct". Rather than pile on special cases, the handful of shapes that
 * actually occur are named explicitly (12 across 96 teams in 2026-27), and an
 * unseen shape falls back to counting by code group. The team's real shape is
 * in the slots and coordinates regardless; this string is only a label.
 */
const NAMED_SHAPES: Record<string, string> = {
  // 4-3-3 / 4-2-3-1 family: back four, double pivot, 10 + two wides, striker
  "AMC AML AMR DC-L DC-R DL DMC-L DMC-R DR FW GK": "4-3-3",
  // back four, midfield three, front three (classic 4-3-3 / 4-1-4-1-ish)
  "DC-L DC-R DL DR FW FWL FWR GK MC-C MC-L MC-R": "4-3-3",
  // 3-4-3 / 3-4-2-1: back three, wing-backs, two 8s, two 10s, striker
  "AMC-L AMC-R DC-C DC-L DC-R DML DMR FW GK MC-L MC-R": "3-4-3",
  // 4-4-2
  "DC-L DC-R DL DR FW-L FW-R GK MC-L MC-R ML MR": "4-4-2",
  // 3-5-2: back three, wing-backs, three central mids, two strikers
  "DC-C DC-L DC-R DML DMR FW-L FW-R GK MC-C MC-L MC-R": "3-5-2",
  // 5-4-1: back five
  "DC-C DC-L DC-R DL DR FW GK MC-L MC-R ML MR": "5-4-1",
  // 4-1-4-1
  "DC-L DC-R DL DMC DR FW GK MC-L MC-R ML MR": "4-1-4-1",
  // 5-3-2 / 5-2-3: back five, three midfielders
  "DC-C DC-L DC-R DL DR FW-L FW-R GK MC-C MC-L MC-R": "5-3-2",
  "DC-C DC-L DC-R DML DMR FW FWL FWR GK MC-L MC-R": "3-4-3",
  "DC-L DC-R DL DMC DR FW-L FW-R GK MC-C MC-L MC-R": "4-4-2",
  "AMC-L AMC-R DC-L DC-R DL DR FW GK MC-C MC-L MC-R": "4-2-3-1",
  "DC-C DC-L DC-R DMC FW-L FW-R GK MC-L MC-R ML MR": "3-5-2",
};

/** Sort codes so a shape matches regardless of the source's ordering. */
function shapeKey(codes: string[]): string {
  return [...codes].sort().join(" ");
}

/**
 * Formation label ("4-3-3") for a set of position codes.
 * See NAMED_SHAPES for why this is a table and not a formula.
 */
export function formationFromCodes(codes: string[]): string {
  const named = NAMED_SHAPES[shapeKey(codes)];
  if (named) return named;

  // Fallback for a shape not seen before: count by code group. The central #10
  // counts in midfield; wide holding midfielders (wing-backs) in defence.
  let def = 0;
  let mid = 0;
  let att = 0;
  for (const code of codes) {
    const p = parsePositionCode(code);
    if (!p || p.role === "gk") continue;
    if (p.line === 1 || code === "DML" || code === "DMR") def++;
    else if (p.line === 2 || p.line === 3 || p.role === "am") mid++;
    else att++;
  }
  if (def + mid + att === 0) return "";
  return `${def}-${mid}-${att}`;
}

/**
 * Turn one team's pass network into engine slots.
 *
 * Asymmetric shapes lose their nuance in the formation string but keep it in
 * the coordinates and in each slot's real code.
 */
export function shapeFromPassNetwork(input: ShapeInput): ShapeResult {
  // Edge `share` is a % of the team's passes on that link and the shares sum
  // to 100, so a slot's involvement in the team's passing is its links / 100.
  const involvement = new Map<string, number>();
  for (const e of input.edges ?? []) {
    involvement.set(e.a, (involvement.get(e.a) ?? 0) + e.share);
    involvement.set(e.b, (involvement.get(e.b) ?? 0) + e.share);
  }

  const slots: ShapeSlot[] = [];
  const unmapped: string[] = [];
  for (const n of input.nodes) {
    const p = parsePositionCode(n.role);
    if (!p) {
      unmapped.push(n.role);
      continue;
    }
    const { x, y } = metresToPitch(n.x, n.y);
    slots.push({
      id: p.code.toLowerCase(),
      role: p.role,
      code: p.code,
      label: p.label,
      x,
      y,
      player: n.player,
      starts: n.starts,
      involvement: round3((involvement.get(n.role) ?? 0) / 100),
    });
  }
  slots.sort(sortSlots);

  const gamesTotal = Math.max(input.gamesTotal, input.games);
  return {
    slots,
    formation: formationFromCodes(slots.map((s) => s.code)),
    confidence: gamesTotal > 0 ? round3(input.games / gamesTotal) : 0,
    games: input.games,
    gamesTotal,
    links: (input.edges ?? []).map((e) => ({
      from: e.a.toLowerCase(),
      to: e.b.toLowerCase(),
      share: e.share,
    })),
    unmapped,
  };
}

// ---------------------------------------------------------------------------
// Slot demands: observed passing → on-the-ball weighting
// ---------------------------------------------------------------------------

/**
 * The engine's base demand for a role, as this club's style reshapes it.
 * Public so a UI can show "what this role asks for" next to a slot.
 */
export function baseDemandsFor(role: RoleId, style: ClubStyle): Record<string, number> {
  return reshapeDemands(ROLE_TEMPLATES[role].demands, style, role);
}

/** Axes that are about what a player does WITH the ball. */
const ON_BALL_AXES: TendencyAxis[] = ["progression", "creation", "possession"];

/**
 * Re-weight a slot's demands by how involved it is in the team's passing.
 *
 * A slot that touches 25% of the team's passing is asked to do more on the
 * ball than one that touches 5%, whatever its code says. `involvement` is
 * measured against the lineup's own average, so it's relative to this team.
 *
 * Shift is deliberately gentle (±25% at most): passing share is evidence
 * about role, not a verdict on it, and the base role still does most of the
 * work. Demands stay normalised to sum 1.
 */
export function weightDemandsByInvolvement(
  base: Record<string, number>,
  involvement: number,
  avgInvolvement: number
): Record<string, number> {
  const out: Record<string, number> = {};
  // How much busier than average this slot is. Unbounded above (a playmaker
  // can be 3× the average), floored at 0 below.
  const ratio = avgInvolvement > 0 ? Math.max(0, involvement / avgInvolvement) : 1;
  // Clamp the SHIFT, not the ratio: ±0.25 at most, so a hugely busy slot is
  // asked for at most 25% more on the ball and never dominates.
  const shift = Math.max(-0.25, Math.min(0.25, (ratio - 1) * 0.25));
  for (const [axis, w] of Object.entries(base)) {
    out[axis] = w * (ON_BALL_AXES.includes(axis as TendencyAxis) ? 1 + shift : 1);
  }
  const sum = Object.values(out).reduce((a, b) => a + b, 0) || 1;
  for (const k of Object.keys(out)) out[k] = out[k] / sum;
  return out;
}

// ---------------------------------------------------------------------------
// System from observed slots
// ---------------------------------------------------------------------------

export type SystemSlot = {
  id: string;
  /** Engine role — what evaluates this slot. */
  position: string;
  label: string;
  defaultX: number;
  defaultY: number;
};

/**
 * Build the `systems` document pieces for a team from its observed shape.
 *
 * `roleDemands` is keyed by slot id (so two centre-backs can differ when their
 * passing involvement differs) AND by the bare engine role, so a lookup by
 * either works — the convention systems.buildFromTeamStyle also uses.
 *
 * Style still reshapes every slot's base demands first, so an observed shape
 * and a template shape are scored the same way. The shape changes WHERE the
 * roles are and how on-the-ball each one is; it does not change the maths.
 */
export function systemFromShape(
  shape: ShapeResult,
  style: ClubStyle
): {
  roleMeta: SystemSlot[];
  roleDemands: Record<string, Record<string, number>>;
} {
  const avg =
    shape.slots.reduce((s, x) => s + x.involvement, 0) / Math.max(shape.slots.length, 1);

  const roleDemands: Record<string, Record<string, number>> = {};
  const roleMeta: SystemSlot[] = shape.slots.map((s) => {
    const demands = weightDemandsByInvolvement(baseDemandsFor(s.role, style), s.involvement, avg);
    roleDemands[s.id] = demands;
    // Bare engine role: the first slot fielding it wins (e.g. "dc-l" → "cb").
    if (!roleDemands[s.role]) roleDemands[s.role] = demands;
    return {
      id: s.id,
      // `position` is the engine role. fit.evaluate maps an unknown role id
      // back to a template through this field.
      position: s.role,
      label: `${s.label} (${s.code})`,
      defaultX: s.x,
      defaultY: s.y,
    };
  });

  // Every engine role gets demands, so evaluate-by-bare-role never misses for
  // a role this shape doesn't field.
  for (const role of Object.keys(ROLE_TEMPLATES) as RoleId[]) {
    if (!roleDemands[role]) roleDemands[role] = baseDemandsFor(role, style);
  }
  return { roleMeta, roleDemands };
}
