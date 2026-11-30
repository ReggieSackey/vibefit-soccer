// Verify fit:evaluateLineup returns EXACTLY what fit:evaluate returns, per slot.
// Run: npx tsx scripts/check-lineup-parity.ts
import { execSync } from "node:child_process";

const ARSENAL = "js773ghav3nm19cas2sbhrat397skrhw";
const SEASON = "jh79pp73xtrnpfqm1ash79hzx98jfywb";

function parse(out: string): unknown {
  const o = out.indexOf("{"), a = out.indexOf("[");
  const s = o === -1 ? a : a === -1 ? o : Math.min(o, a);
  if (s === -1) throw new Error("No JSON: " + out.slice(0, 200));
  return JSON.parse(out.slice(s));
}
function run(fn: string, args: object): any {
  return parse(
    execSync(`npx convex run ${fn} '${JSON.stringify(args)}'`, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 64 * 1024 * 1024,
    })
  );
}

type Fit = { playerId: string; playerName?: string; fit?: number; error?: string };
const style = run("teamSeasonStyles:getByTeamSeason", { teamId: ARSENAL, seasonId: SEASON });
const system = run("systems:getByTeamSeason", { teamId: ARSENAL, seasonId: SEASON });
const slots = (style.observedShape.slots as Array<{ id: string; code: string; playerId?: string }>).filter(
  (s) => s.playerId
);

const lineup = slots.map((s) => ({ roleId: s.id, playerId: s.playerId }));
const batchAll = run("fit:evaluateLineup", { lineup, systemId: system._id, seasonId: SEASON });
const batch = batchAll.results as (Fit & { roleId?: string; engineRole?: string })[];

console.log(`\n${slots.length} slots, single evaluate vs batch evaluateLineup:\n`);
let mismatches = 0;

// The UI keys results by "roleId:playerId" (the SLOT id, e.g. "dc-l"), not by
// order. Two slots can resolve to the same engine role ("dc-l" and "dc-r" are
// both "cb"), so a result stamped with the engine role would collide. Guard it.
const keyed = new Map(batch.map((r) => [`${r.roleId ?? ""}:${r.playerId}`, r]));
const keyMismatches = slots.filter((s) => !keyed.has(`${s.id}:${s.playerId}`));
const distinctKeys = new Set(batch.map((r) => `${r.roleId ?? ""}:${r.playerId}`)).size;
if (keyMismatches.length > 0 || distinctKeys !== slots.length) {
  mismatches += keyMismatches.length || 1;
  console.log(
    `  KEY FAIL: ${keyMismatches.length} slot(s) not findable by "slotId:playerId" ` +
      `(${distinctKeys} distinct keys for ${slots.length} slots). ` +
      `roleIds returned: ${batch.map((r) => r.roleId).join(", ")}`
  );
} else {
  console.log(`  KEY OK: every slot findable by "slotId:playerId" (${distinctKeys} distinct keys)\n`);
}
for (let i = 0; i < slots.length; i++) {
  const s = slots[i];
  const one = run("fit:evaluate", { playerId: s.playerId!, systemId: system._id, roleId: s.id, seasonId: SEASON }) as Fit;
  const many = batch[i];
  const samePlayer = one.playerId === many.playerId;
  const sameOutcome = one.fit === many.fit && one.error === many.error;
  if (!(samePlayer && sameOutcome)) mismatches++;
  const fmt = (r: Fit) => (typeof r.fit === "number" ? `fit=${r.fit.toFixed(4)}` : `error=${r.error}`);
  console.log(
    `  ${s.code.padEnd(6)} ${(many.playerName ?? "?").padEnd(20)} single: ${fmt(one).padEnd(18)} batch: ${fmt(many).padEnd(18)} ${
      samePlayer && sameOutcome ? "match" : "MISMATCH"
    }`
  );
}
console.log(mismatches === 0 ? "\nPASS: batch is identical to single for every slot" : `\nFAIL: ${mismatches} mismatched slot(s)`);
