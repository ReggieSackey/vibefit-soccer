// Cross-check markstats' two sources against each other for 2026/27:
//   - the season-stats file (squad rows, each with a teamName)
//   - the pass-network file (each club's most-used XI)
// A player filed under club A in the stats but appearing in club B's XI is an
// objective disagreement inside the source — no outside knowledge needed.
// Run: npx tsx scripts/check-source-consistency.ts
import { execSync } from "node:child_process";

const SEASONS: Record<string, string> = {
  "Premier League": "jh79pp73xtrnpfqm1ash79hzx98jfywb",
  "La Liga": "jh737dhcp7j5jd3qsh63kbxkf18k6fyd",
  Bundesliga: "jh7cf3d1trrw1dvrzqe0fnhyv58k67kv",
  "Serie A": "jh7fxjvbqbgjw08dq5ykppd9rx8k7ayc",
  "Ligue 1": "jh72zf5m639gdfagy1zbn3zd2s8k7n8e",
};

function parse(out: string): unknown {
  const o = out.indexOf("{"), a = out.indexOf("[");
  const s = o === -1 ? a : a === -1 ? o : Math.min(o, a);
  if (s === -1) throw new Error("No JSON: " + out.slice(0, 200));
  return JSON.parse(out.slice(s));
}
function run(fn: string, args: object): unknown {
  return parse(
    execSync(`npx convex run ${fn} '${JSON.stringify(args)}'`, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 256 * 1024 * 1024,
    })
  );
}

const teams = run("teams:list", {}) as Array<{ _id: string; name: string }>;
const teamName = new Map(teams.map((t) => [t._id, t.name]));

let totalDisagreements = 0;
for (const [league, seasonId] of Object.entries(SEASONS)) {
  // Players per team from the season-stats warehouse.
  const styleRows = run("teamSeasonStyles:listForSeason", { seasonId }) as Array<{
    teamId: string;
    observedShape?: { slots: Array<{ code: string; player?: string }> };
  }>;
  const xiByTeam = new Map<string, Set<string>>();
  for (const r of styleRows) {
    if (!r.observedShape) continue;
    xiByTeam.set(
      r.teamId,
      new Set(r.observedShape.slots.map((s) => (s.player ?? "").trim().toLowerCase()))
    );
  }

  // Which team does the STATS file file each player under?
  const statsTeamOf = new Map<string, string>();
  for (const r of styleRows) {
    if (!r.observedShape) continue;
    const squad = run("playerSeasonStats:getSquad", { teamId: r.teamId, seasonId }) as Array<{
      player?: { name: string };
    }>;
    for (const p of squad) {
      if (p.player) statsTeamOf.set(p.player.name.trim().toLowerCase(), r.teamId);
    }
  }

  let disagreements = 0;
  const examples: string[] = [];
  for (const [teamId, xi] of xiByTeam) {
    for (const name of xi) {
      if (!name) continue;
      const statsTeam = statsTeamOf.get(name);
      if (statsTeam && statsTeam !== teamId) {
        disagreements++;
        if (examples.length < 4) {
          examples.push(
            `${name} — in ${teamName.get(teamId)}'s XI, but filed under ${teamName.get(statsTeam)} in the stats`
          );
        }
      }
    }
  }
  totalDisagreements += disagreements;
  console.log(`${league.padEnd(16)} stats-vs-XI disagreements: ${String(disagreements).padStart(3)}`);
  for (const e of examples) console.log(`    ${e}`);
}
console.log(`\ntotal disagreements across the five leagues: ${totalDisagreements}`);
