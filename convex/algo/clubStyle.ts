import type { ClubStyle } from "./types";

/**
 * Infer club style dials from observed formation mix.
 * No coach-name hardcoding — formation evidence drives the system.
 */
export function inferStyleFromFormations(
  formationFreq: Record<string, number>,
  primaryFormation: string
): ClubStyle {
  const f = primaryFormation;
  const wingbackShare = shareMatching(formationFreq, /^(3-4|3-5|5-2|5-3)/);
  const backFourShare = shareMatching(formationFreq, /^4-/);
  const fiveBackShare = shareMatching(formationFreq, /^5-/);

  // Base from primary shape
  let press = 0.55;
  let width = 0.55;
  let directness = 0.55;
  let restDefenseRisk = 0.45;

  if (/^3-4-3|^3-4-2-1|^3-5-2/.test(f) || wingbackShare >= 0.45) {
    press = 0.75;
    width = 0.72;
    directness = 0.55;
    restDefenseRisk = 0.55;
  } else if (/^4-2-3-1/.test(f)) {
    // Double pivot + #10 — structured, less pure wingback width
    press = 0.58;
    width = 0.58;
    directness = 0.52;
    restDefenseRisk = 0.4;
  } else if (/^4-3-3/.test(f)) {
    press = 0.62;
    width = 0.65;
    directness = 0.55;
    restDefenseRisk = 0.45;
  } else if (/^4-4-2/.test(f)) {
    press = 0.55;
    width = 0.6;
    directness = 0.65;
    restDefenseRisk = 0.4;
  } else if (fiveBackShare >= 0.4 || /^5-/.test(f)) {
    press = 0.45;
    width = 0.5;
    directness = 0.5;
    restDefenseRisk = 0.3;
  } else if (backFourShare >= 0.5) {
    press = 0.55;
    width = 0.55;
    directness = 0.55;
    restDefenseRisk = 0.4;
  }

  // Blend toward wingback profile if mixed season
  if (wingbackShare > 0 && wingbackShare < 0.45) {
    press = press * (1 - wingbackShare) + 0.75 * wingbackShare;
    width = width * (1 - wingbackShare) + 0.7 * wingbackShare;
  }

  return {
    press: round2(press),
    width: round2(width),
    directness: round2(directness),
    restDefenseRisk: round2(restDefenseRisk),
  };
}

function shareMatching(freq: Record<string, number>, re: RegExp) {
  let num = 0;
  let den = 0;
  for (const [k, v] of Object.entries(freq)) {
    den += v;
    if (re.test(k)) num += v;
  }
  return den > 0 ? num / den : 0;
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function pickPrimaryFormation(formationFreq: Record<string, number>) {
  const ranked = Object.entries(formationFreq).sort((a, b) => b[1] - a[1]);
  return ranked[0]?.[0] ?? "4-3-3";
}

/** Parse "Manager: Michael Carrick" style lines from FBRef meta. */
export function parseManagerName(text: string): string | null {
  const m = text.match(/Manager:\s*([^\n(]+)/i);
  if (!m) return null;
  return m[1].replace(/\s+/g, " ").trim() || null;
}
