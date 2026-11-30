// Load 2026/27 squad profiles for the four remaining leagues.
// The Premier League (england) is already loaded. Each call is the existing,
// idempotent loader: players/teams already exist (from the shape load), so this
// only creates the per-player season stats rows.
// Run: npx tsx scripts/load-2627-squads.ts
import { execSync } from "node:child_process";

const LEAGUES = [
  { leagueKey: "spain", label: "La Liga" },
  { leagueKey: "germany", label: "Bundesliga" },
  { leagueKey: "italy", label: "Serie A" },
  { leagueKey: "france", label: "Ligue 1" },
];
const SEASON = "2026-2027";

function run(fn: string, args: object): string {
  return execSync(`npx convex run ${fn} '${JSON.stringify(args)}'`, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
  });
}
function applied(out: string) {
  const i = out.indexOf('"applied"');
  if (i === -1) throw new Error(`No "applied" in output: ${out.slice(0, 300)}`);
  // The result is pretty-printed JSON; pull the applied object off the following lines.
  const m = out.slice(i).match(/\{[^}]*\}/);
  if (!m) throw new Error("Could not read applied block");
  return JSON.parse(m[0]) as Record<string, number | string>;
}

for (const lg of LEAGUES) {
  process.stdout.write(`${lg.label.padEnd(12)} `);
  try {
    const a = applied(run("ingest/markstats:loadLeagueSeason", { leagueKey: lg.leagueKey, season: SEASON }));
    console.log(
      `upserted=${a.upserted} merged=${a.merged} newPlayers=${a.createdPlayers} newTeams=${a.createdTeams} models=${a.models}`
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.log(`FAILED: ${msg.split("\n").find((l) => /Error/.test(l)) ?? msg.slice(0, 200)}`);
  }
}
