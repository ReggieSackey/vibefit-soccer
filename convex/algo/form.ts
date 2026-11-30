/**
 * Recent form from match-level rows (scraped by Convex FBRef jobs).
 * Same math as the lab — production reads warehouse match logs.
 */

export type MatchOutputRow = {
  date: string;
  minutes: number;
  goals: number;
  assists: number;
  shots: number;
  shots_on_target: number;
  crosses: number;
  tackles_won: number;
  interceptions: number;
};

export function matchOutput(r: MatchOutputRow): number {
  return (
    r.goals * 1.5 +
    r.assists * 1.2 +
    r.shots_on_target * 0.4 +
    r.shots * 0.15 +
    r.tackles_won * 0.25 +
    r.interceptions * 0.25 +
    r.crosses * 0.1
  );
}

export function outputPer90(rows: MatchOutputRow[]): number {
  const mins = rows.reduce((s, r) => s + r.minutes, 0);
  if (mins <= 0) return 0;
  return (rows.reduce((s, r) => s + matchOutput(r), 0) / mins) * 90;
}

export function computeFormTrend(
  matches: MatchOutputRow[],
  recentWindow = 5
): {
  formTrend: number;
  seasonOutputPer90: number;
  recentOutputPer90: number;
  matchCount: number;
} {
  const sorted = [...matches].sort((a, b) => a.date.localeCompare(b.date));
  const season = outputPer90(sorted);
  const recentRows =
    sorted.length >= recentWindow ? sorted.slice(-recentWindow) : sorted;
  const recent = outputPer90(recentRows);
  const denom = Math.max(0.35, season * 0.5 + 0.15);
  const formTrend = Math.max(-1, Math.min(1, (recent - season) / denom));
  return {
    formTrend,
    seasonOutputPer90: season,
    recentOutputPer90: recent,
    matchCount: sorted.length,
  };
}

/** trend -1..+1 → placement multiplier 0.8..1.2 */
export function formMultiplier(trend: number): number {
  const t = Math.max(-1, Math.min(1, trend));
  return 1 + 0.2 * t;
}
