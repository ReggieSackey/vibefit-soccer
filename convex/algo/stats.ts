/** Shared percentile / axis helpers for production algorithms. */

export function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}

export function percentileAmong(value: number, peers: number[]) {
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

export function getStat(per90: Record<string, number>, key: string) {
  return per90[key] ?? 0;
}

export function axisFromStats(
  per90: Record<string, number>,
  cohort: Record<string, number>[],
  keys: string[],
  weights?: number[]
) {
  const w = weights ?? keys.map(() => 1);
  const sumW = w.reduce((a, b) => a + b, 0) || 1;
  const parts = keys.map((key, i) => {
    const peers = cohort.map((c) => getStat(c, key));
    return percentileAmong(getStat(per90, key), peers) * w[i];
  });
  return clamp01(parts.reduce((a, b) => a + b, 0) / sumW);
}

export function round3(n: number) {
  return Math.round(n * 1000) / 1000;
}
