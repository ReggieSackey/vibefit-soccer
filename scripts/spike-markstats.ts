/**
 * SPIKE — validate markstats.club → VibeFit vocabulary mapping.
 *
 * Fetches ONE league-season of pl_perf, runs it through the production
 * tendency / ability / fit algorithms (no Convex), and prints leaderboards
 * so a human can eyeball whether each axis means what it should.
 *
 *   npx tsx scripts/spike-markstats.ts [leagueKey] [season]
 *   defaults: england 2025-2026 (full completed season)
 *
 * Caches the CSV under /tmp so repeated runs don't re-hit the source.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { computeAbility } from "../convex/algo/ability";
import { calculateFit } from "../convex/algo/fit";
import { axisCoverage, computeTendencies } from "../convex/algo/tendencies";
import { percentileAmong } from "../convex/algo/stats";
import type { ClubStyle, RoleId, TendencyAxis, Tendencies } from "../convex/algo/types";
import {
  MARKSTATS_COMPETITION,
  MARKSTATS_LEAGUES,
  type MarkstatsLeagueKey,
  type MarkstatsPerfRow,
  markstatsUrl,
  normalizePlayerName,
  parseMatchPlayers,
  parsePlPerfCsv,
  rollupMatchPlayers,
} from "../convex/lib/markstats";

const UA = "vibefit-spike/0.1 (tactical-fit research; contact via repo)";

/** Fetch with a /tmp cache so repeated runs don't re-hit the source. */
async function cached(kind: "pl_perf" | "match_players", league: string, season: string): Promise<string> {
  const cachePath = `/tmp/markstats/spike_${kind}_${league}_${season}`;
  try {
    const txt = readFileSync(cachePath, "utf8");
    console.log(`→ cache  ${kind}`);
    return txt;
  } catch {
    const url = markstatsUrl(kind, league, season);
    console.log(`→ fetch  ${url}`);
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    const txt = await res.text();
    mkdirSync("/tmp/markstats", { recursive: true });
    writeFileSync(cachePath, txt);
    return txt;
  }
}

async function main() {
  const leagueKey = (process.argv[2] as MarkstatsLeagueKey) || "england";
  const season = process.argv[3] || "2025-2026";
  const league = MARKSTATS_LEAGUES[leagueKey];

  // ---------- fetch ----------
  const csv = await cached("pl_perf", league, season);
  const matchPlayersJson = await cached("match_players", league, season);

  // pl_perf only publishes Minutes for the CURRENT season. For historical
  // seasons we estimate from appearance counts (match_players) × avg minutes.
  const AVG_MIN_PER_APPEARANCE = 78;
  const rollup = rollupMatchPlayers(parseMatchPlayers(JSON.parse(matchPlayersJson)));
  let estimated = 0;
  const rows = parsePlPerfCsv(csv)
    .filter((r) => r.player)
    .map((r) => {
      if (r.minutes !== undefined) return r;
      const apps = rollup[normalizePlayerName(r.player)]?.appearances ?? 0;
      estimated++;
      return { ...r, minutes: apps * AVG_MIN_PER_APPEARANCE };
    })
    .filter((r) => (r.minutes ?? 0) >= 450);
  console.log(
    `   ${MARKSTATS_COMPETITION[leagueKey]} ${season}: ${rows.length} players (≥450 min; ${estimated} minutes estimated from appearances)\n`
  );
  if (rows.length === 0) return;

  // ---------- model ----------
  const cohort = rows.map((r) => r.per90);
  type Model = MarkstatsPerfRow & {
    tendencies: Tendencies;
    ability: number;
  };
  const models: Model[] = rows.map((r) => ({
    ...r,
    tendencies: computeTendencies(r.per90, cohort),
    ability: computeAbility(r.per90, cohort),
  }));

  // ---------- 0. axis coverage ----------
  const coverage = axisCoverage(rows[0].per90);
  console.log("═".repeat(78));
  console.log("0) AXIS COVERAGE — can this source even measure each axis?");
  console.log("═".repeat(78));
  console.log(
    "   " +
      (Object.entries(coverage) as [TendencyAxis, boolean][])
        .map(([axis, ok]) => `${axis}:${ok ? "✓" : "✗ NO DATA → neutral 0.5"}`)
        .join("  ")
  );

  const AXES: TendencyAxis[] = [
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

  const pad = (s: string | number, n: number) => String(s).padEnd(n);
  const fmt = (n: number) => n.toFixed(2);

  // ---------- 1. per-axis leaderboards ----------
  console.log("═".repeat(78));
  console.log("1) TENDENCY AXIS LEADERBOARDS — do these names look right for each axis?");
  console.log("═".repeat(78));
  for (const axis of AXES) {
    const top = [...models].sort((a, b) => b.tendencies[axis] - a.tendencies[axis]).slice(0, 8);
    console.log(`\n▸ ${axis.toUpperCase()}`);
    console.log("   " + top.map((m) => `${m.player} (${m.position}, ${fmt(m.tendencies[axis])})`).join(" · "));
  }

  // ---------- 2. markstats pct vs our percentile (sanity) ----------
  console.log("\n" + "═".repeat(78));
  console.log("2) DO OUR PERCENTILES MATCH MARKSTATS' OWN? (within-position pct is their benchmark)");
  console.log("═".repeat(78));
  for (const key of ["xthreat_per90", "prog_passes_per90", "high_def_actions_per90", "npxG_per90"]) {
    let maxDiff = 0;
    let n = 0;
    for (const m of models) {
      const theirs = m.percentiles[key];
      if (theirs === undefined) continue;
      // markstats pct is within-position — compare ours within the same group
      const peers = models.filter((x) => x.position === m.position).map((x) => x.per90[key] ?? 0);
      const oursPos = percentileAmong(m.per90[key] ?? 0, peers) * 100;
      maxDiff = Math.max(maxDiff, Math.abs(oursPos - theirs));
      n++;
    }
    console.log(`   ${pad(key, 28)} max |ours(within-pos) − markstats| = ${fmt(maxDiff)} pts over ${n} players`);
  }

  // ---------- 3. raw stat leaders (grounding) ----------
  console.log("\n" + "═".repeat(78));
  console.log("3) RAW STAT LEADERS — grounding check");
  console.log("═".repeat(78));
  for (const key of ["xthreat_per90", "prog_received_per90", "carries_into_pen_area_per90", "tackles_won_per90", "aerials_won_per90"]) {
    const top = [...models].sort((a, b) => (b.per90[key] ?? 0) - (a.per90[key] ?? 0)).slice(0, 5);
    console.log(`   ${pad(key, 28)} ${top.map((m) => `${m.player} ${fmt(m.per90[key] ?? 0)}`).join(" · ")}`);
  }

  // ---------- 4. fit leaderboards for two contrasting systems ----------
  const PRESS: ClubStyle = { press: 0.8, directness: 0.5, width: 0.45, restDefenseRisk: 0.55 };
  const LOW_BLOCK: ClubStyle = { press: 0.3, directness: 0.75, width: 0.7, restDefenseRisk: 0.3 };
  const NEUTRAL: ClubStyle = { press: 0.5, directness: 0.5, width: 0.5, restDefenseRisk: 0.5 };

  function roleCandidates(role: RoleId): Model[] {
    const want: Record<string, MarkstatsPerfRow["position"][]> = {
      st: ["ATT"], rw: ["ATT"], lw: ["ATT"], am: ["ATT", "MID"],
      cm: ["MID"], dm: ["MID", "DEF"],
      cb: ["DEF"], rb: ["DEF"], lb: ["DEF"], rwb: ["DEF"], lwb: ["DEF"], gk: [],
    };
    return models.filter((m) => want[role].includes(m.position));
  }

  function fitBoard(role: RoleId, style: ClubStyle, n = 10) {
    return roleCandidates(role)
      .map((m) => {
        const fit = calculateFit({
          tendencies: m.tendencies,
          per90: m.per90,
          cohort,
          player: {
            // markstats gives no foot/height — neutral defaults so physical factor ≈ 1
            positions: [m.position === "ATT" ? "FW" : m.position === "MID" ? "MF" : "DF"],
            foot: "B",
            formTrend: 0,
            minutes: m.minutes ?? 0,
          },
          roleId: role,
          style,
          ability: m.ability,
        });
        return { m, fit };
      })
      .sort((a, b) => b.fit.placementScore - a.fit.placementScore)
      .slice(0, n);
  }

  console.log("\n" + "═".repeat(78));
  console.log("4) FIT LEADERBOARDS — neutral system");
  console.log("═".repeat(78));
  for (const role of ["st", "am", "cm", "cb"] as RoleId[]) {
    console.log(`\n▸ ${role.toUpperCase()} (neutral)`);
    for (const { m, fit } of fitBoard(role, NEUTRAL, 8)) {
      console.log(
        `   ${pad(m.player, 22)} ${pad(m.team, 16)} fit=${fmt(fit.fit)} place=${fmt(fit.placementScore)}  top: ${fit.matches.map((x) => x.key).join("/")}`
      );
    }
  }

  console.log("\n" + "═".repeat(78));
  console.log("5) SAME PLAYER, DIFFERENT SYSTEM — does style move the ranking?");
  console.log("═".repeat(78));
  for (const role of ["st", "cb"] as RoleId[]) {
    const press = fitBoard(role, PRESS, 40);
    const low = fitBoard(role, LOW_BLOCK, 40);
    console.log(`\n▸ ${role.toUpperCase()}  — top 6 under HIGH PRESS vs LOW BLOCK`);
    console.log("   HIGH PRESS : " + press.slice(0, 6).map((x) => `${x.m.player} ${fmt(x.fit.fit)}`).join(" · "));
    console.log("   LOW BLOCK  : " + low.slice(0, 6).map((x) => `${x.m.player} ${fmt(x.fit.fit)}`).join(" · "));
    const pressRank = new Map(press.map((x, i) => [x.m.player, i]));
    const movers = low
      .map((x, i) => ({ name: x.m.player, delta: (pressRank.get(x.m.player) ?? 99) - i }))
      .sort((a, b) => b.delta - a.delta)
      .slice(0, 3);
    console.log("   LOW BLOCK favours: " + movers.map((x) => `${x.name} (+${x.delta})`).join(" · "));
  }

  // ---------- 6. axis correlation (are axes distinct?) ----------
  console.log("\n" + "═".repeat(78));
  console.log("6) AXIS CORRELATION — off-diagonal should be modest (axes are distinct)");
  console.log("═".repeat(78));
  function corr(a: number[], b: number[]): number {
    const ma = a.reduce((s, x) => s + x, 0) / a.length;
    const mb = b.reduce((s, x) => s + x, 0) / b.length;
    let num = 0, da = 0, db = 0;
    for (let i = 0; i < a.length; i++) {
      num += (a[i] - ma) * (b[i] - mb);
      da += (a[i] - ma) ** 2;
      db += (b[i] - mb) ** 2;
    }
    return num / Math.sqrt(da * db || 1);
  }
  const header = "            " + AXES.map((a) => a.slice(0, 6).padStart(7)).join("");
  console.log(header);
  for (const a of AXES) {
    const line = AXES.map((b) =>
      corr(models.map((m) => m.tendencies[a]), models.map((m) => m.tendencies[b])).toFixed(2).padStart(7)
    ).join("");
    console.log(a.padEnd(12) + line);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
