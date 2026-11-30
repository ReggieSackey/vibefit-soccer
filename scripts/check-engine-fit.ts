// Verify the NEW fit engine (fit:evaluate) works for 2026/27, in contrast to the
// legacy canvas action (fitness/calculateLineupFit), which reads the legacy
// `profiles` table and has no 2026/27 data.
// Evaluates every player in a club's observed shape, in their real slot.
// Run: npx tsx scripts/check-engine-fit.ts
import { execSync } from "node:child_process";

const ARSENAL = "js773ghav3nm19cas2sbhrat397skrhw";
const SEASON_2026_PL = "jh79pp73xtrnpfqm1ash79hzx98jfywb";

function parseResult(out: string): unknown {
  const objAt = out.indexOf("{");
  const arrAt = out.indexOf("[");
  const start = objAt === -1 ? arrAt : arrAt === -1 ? objAt : Math.min(objAt, arrAt);
  if (start === -1) throw new Error(`No JSON in output: ${out.slice(0, 200)}`);
  return JSON.parse(out.slice(start));
}
function run(fn: string, args: object): unknown {
  const out = execSync(`npx convex run ${fn} '${JSON.stringify(args)}'`, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
  });
  return parseResult(out);
}

type Slot = { id: string; code: string; role: string; player?: string; playerId?: string };
const style = run("teamSeasonStyles:getByTeamSeason", {
  teamId: ARSENAL,
  seasonId: SEASON_2026_PL,
}) as { observedShape: { formation: string; slots: Slot[] } } | null;
if (!style?.observedShape) throw new Error("No observed shape for this club/season");

// Find the system the shape loader created for this team + season.
const system = run("systems:getByTeamSeason", {
  teamId: ARSENAL,
  seasonId: SEASON_2026_PL,
}) as { _id: string; seasonId: string; source?: string } | null;
if (!system) throw new Error("No system found; run the shape loader first");

console.log(`\nArsenal 2026/27 — observed ${style.observedShape.formation}, via the NEW engine (fit:evaluate)`);
console.log(`system: ${system._id}${system.source ? ` (${system.source})` : ""}\n`);

let scored = 0;
const rows: string[] = [];
for (const slot of style.observedShape.slots) {
  if (!slot.playerId) {
    rows.push(`  ${slot.code.padEnd(6)} ${(slot.player ?? "(no player)").padEnd(22)} — not linked to a player record`);
    continue;
  }
  const res = run("fit:evaluate", {
    playerId: slot.playerId as `${string}`,
    systemId: system._id as `${string}`,
    roleId: slot.id,
    seasonId: SEASON_2026_PL,
  }) as { fit?: number; score?: number };
  const fit = res.fit ?? res.score;
  rows.push(`  ${slot.code.padEnd(6)} ${(slot.player ?? "?").padEnd(22)} fit=${typeof fit === "number" ? fit.toFixed(3) : JSON.stringify(res).slice(0, 60)}`);
  if (typeof fit === "number") scored++;
}
console.log(rows.join("\n"));
console.log(`\n${scored} of ${style.observedShape.slots.length} slots scored by the new engine`);
