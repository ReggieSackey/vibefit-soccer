// End-to-end check that the drag-and-drop fit pipeline works with the squad
// sourced from the warehouse (playerSeasonStats) for 2026/27.
// Builds the exact payload the club page sends to calculateFit, for one club.
// Run: npx tsx scripts/check-canvas-fit.ts
import { execSync } from "node:child_process";

const ARSENAL = "js773ghav3nm19cas2sbhrat397skrhw";
const SEASON_2026_PL = "jh79pp73xtrnpfqm1ash79hzx98jfywb";
// The club page's hard-coded 4-3-3 template, in the order it renders slots.
const TEMPLATE_ROLES = ["gk", "lb", "lcb", "rcb", "rb", "cdm", "lcm", "rcm", "lw", "cf", "rw"];

/** Parse a `npx convex run` result, which is a JSON object or array possibly preceded by log noise. */
function parseResult(out: string): unknown {
  const objAt = out.indexOf("{");
  const arrAt = out.indexOf("[");
  const start =
    objAt === -1 ? arrAt : arrAt === -1 ? objAt : Math.min(objAt, arrAt);
  if (start === -1) throw new Error(`No JSON in output: ${out.slice(0, 200)}`);
  return JSON.parse(out.slice(start));
}

function run(fn: string, args: object | string): unknown {
  const argJson = typeof args === "string" ? args : JSON.stringify(args);
  // Keep stderr so a failure shows its real message instead of a bare exit code.
  const out = execSync(`npx convex run ${fn} '${argJson}'`, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
  });
  return parseResult(out);
}

const club = run("teams:getWithTactic", { id: ARSENAL }) as {
  tactic: { _id: string; formation: string } | null;
};
if (!club.tactic) throw new Error("Arsenal has no tactic; cannot run the canvas fit check");

const squad = run("playerSeasonStats:getSquad", {
  teamId: ARSENAL,
  seasonId: SEASON_2026_PL,
}) as Array<{ playerId: string; totals: { minutes: number }; player: { name: string } }>;

// Assign the top-minutes players to the template roles, exactly as a user
// dragging the first 11 bench players onto the slots would.
const lineup = TEMPLATE_ROLES.map((roleId, i) => ({ roleId, playerId: squad[i].playerId }));

const result = run("fitness/calculateLineupFit:calculateFit", {
  lineup,
  tacticId: club.tactic._id,
  seasonId: SEASON_2026_PL,
}) as {
  teamScore: number;
  metadata: { formation: string; playerCount: number };
  roleFits: Array<{ roleId: string; playerId: string; fit: number }>;
};

console.log(`\nsquad size: ${squad.length} | tactic: ${club.tactic.formation}`);
console.log(`team fit: ${result.teamScore.toFixed(3)} | players scored: ${result.metadata.playerCount}`);
const byPlayer = new Map(squad.map((s) => [s.playerId, s.player.name]));
for (const rf of result.roleFits) {
  console.log(`  ${rf.roleId.padEnd(5)} ${byPlayer.get(rf.playerId)?.padEnd(22) ?? "?"} fit=${rf.fit.toFixed(3)}`);
}
const allScored = result.roleFits.length === lineup.length && result.roleFits.every((r) => r.fit > 0);
console.log(allScored ? "\nPASS: every slot got a fit score" : "\nFAIL: some slots got no fit score");
