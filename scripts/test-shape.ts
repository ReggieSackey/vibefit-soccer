/**
 * Unit tests for observed-shape mapping (pure, no Convex).
 *
 *   npx tsx scripts/test-shape.ts
 *
 * Uses the real 2026-2027 team_pass_network files for all five leagues when
 * present under /tmp/ms-formation (see the header of convex/algo/shape.ts for
 * where they come from). Falls back to synthetic lineups otherwise so the
 * test always runs.
 */

import { existsSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import {
  formationFromCodes,
  metresToPitch,
  parsePositionCode,
  shapeFromPassNetwork,
  systemFromShape,
  weightDemandsByInvolvement,
} from "../convex/algo/shape";

const CACHE = "/tmp/ms-formation";
const LEAGUES = [
  "England-Premier-League",
  "Spain-LaLiga",
  "Germany-Bundesliga",
  "Italy-Serie-A",
  "France-Ligue-1",
];
const realFiles = LEAGUES.map((l) => `${CACHE}/tpn_${l}_2026-2027.json`).filter(existsSync);

let passed = 0;
let failed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed++;
    console.log(`  ✗ ${name}\n      ${(e as Error).message.split("\n").join("\n      ")}`);
  }
}

// --- Arsenal 2026-27, as published (abbreviated: 11 nodes, a few edges) ---
const ARSENAL = {
  shape: ["AMC", "AML", "AMR", "DC-L", "DC-R", "DL", "DMC-L", "DMC-R", "DR", "FW", "GK"],
  games: 12,
  gamesTotal: 12,
  nodes: [
    { role: "AML", x: 74.8, y: 55.8, player: "Christos Tzolis", starts: 8 },
    { role: "AMR", x: 73.1, y: 10.6, player: "Bukayo Saka", starts: 7 },
    { role: "FW", x: 70.8, y: 25.9, player: "Kai Havertz", starts: 11 },
    { role: "AMC", x: 64.6, y: 24.3, player: "Martin Ødegaard", starts: 12 },
    { role: "DR", x: 53.7, y: 11.6, player: "Ben White", starts: 7 },
    { role: "DMC-L", x: 53.3, y: 36.3, player: "Myles Lewis-Skelly", starts: 4 },
    { role: "DL", x: 52.4, y: 51.5, player: "Riccardo Calafiori", starts: 11 },
    { role: "DMC-R", x: 50.3, y: 24.8, player: "Declan Rice", starts: 9 },
    { role: "DC-L", x: 37.1, y: 47.6, player: "Gabriel Magalhães", starts: 12 },
    { role: "DC-R", x: 35.8, y: 20.4, player: "Ezri Konsa", starts: 10 },
    { role: "GK", x: 12.3, y: 31.8, player: "David Raya", starts: 12 },
  ],
  edges: [
    { a: "AMC", b: "AML", share: 1.89 },
    { a: "AMC", b: "DMC-R", share: 5.19 },
    { a: "DMC-R", b: "DC-R", share: 4.1 },
    { a: "GK", b: "DC-L", share: 3.3 },
  ],
};

console.log("\nposition codes");

test("every code in the 2026-27 files parses to a role", () => {
  const codes = new Set<string>();
  for (const f of realFiles) {
    const d = JSON.parse(readFileSync(f, "utf8")) as Record<string, { nodes: Array<{ role: string }> }>;
    for (const v of Object.values(d)) for (const n of v.nodes) codes.add(n.role);
  }
  if (codes.size === 0) return; // no real data — synthetic cases below still run
  const unmapped = [...codes].filter((c) => !parsePositionCode(c));
  assert.deepEqual(unmapped, [], `unmapped: ${unmapped.join(", ")}`);
});

test("a centre-back with a side is still a centre-back, not a full-back", () => {
  assert.equal(parsePositionCode("DC-L")?.role, "cb");
  assert.equal(parsePositionCode("DC-R")?.role, "cb");
  assert.equal(parsePositionCode("DC-C")?.role, "cb");
  assert.equal(parsePositionCode("DC")?.role, "cb");
});

test("DL / DR are the actual full-backs", () => {
  assert.equal(parsePositionCode("DL")?.role, "lb");
  assert.equal(parsePositionCode("DR")?.role, "rb");
});

test("holding midfielders, with or without a side, are dm", () => {
  for (const c of ["DMC", "DMC-L", "DMC-R", "DML", "DMR"]) {
    assert.equal(parsePositionCode(c)?.role, "dm", c);
  }
});

test("central midfielders are cm; wide ones are wingers", () => {
  for (const c of ["MC", "MC-C", "MC-L", "MC-R"]) assert.equal(parsePositionCode(c)?.role, "cm", c);
  assert.equal(parsePositionCode("ML")?.role, "lw");
  assert.equal(parsePositionCode("MR")?.role, "rw");
});

test("the #10 is am; AML / AMR are wingers", () => {
  assert.equal(parsePositionCode("AMC")?.role, "am");
  assert.equal(parsePositionCode("AMC-L")?.role, "am");
  assert.equal(parsePositionCode("AML")?.role, "lw");
  assert.equal(parsePositionCode("AMR")?.role, "rw");
});

test("every forward variant is st", () => {
  for (const c of ["FW", "FW-L", "FW-R", "FWL", "FWR", "ST", "CF"]) {
    assert.equal(parsePositionCode(c)?.role, "st", c);
  }
});

test("unknown codes return null instead of guessing", () => {
  assert.equal(parsePositionCode("XYZ"), null);
  assert.equal(parsePositionCode(""), null);
  assert.equal(parsePositionCode("SUB"), null);
});

test("parsing is case- and space-insensitive", () => {
  assert.equal(parsePositionCode("  dc-l ")?.role, "cb");
  assert.equal(parsePositionCode("dmr")?.role, "dm");
});

console.log("\npitch coordinates");

test("x runs own goal → opponent goal, scaled to 0–1", () => {
  const gk = metresToPitch(12.3, 34);
  const st = metresToPitch(77.1, 34);
  assert.ok(gk.x < 0.15 && gk.x > 0.1, `gk x ${gk.x}`);
  assert.ok(st.x > 0.73, `st x ${st.x}`);
});

test("y is flipped so the engine's y=0 is the LEFT touchline", () => {
  // Saka (AMR, right wing) at raw y=10.6 must end up on the right (y > 0.5).
  assert.ok(metresToPitch(73.1, 10.6).y > 0.8);
  // Tzolis (AML, left wing) at raw y=55.8 must end up on the left (y < 0.5).
  assert.ok(metresToPitch(74.8, 55.8).y < 0.2);
});

test("coordinates are clamped to the pitch", () => {
  assert.deepEqual(metresToPitch(-5, 200), { x: 0, y: 0 });
  assert.deepEqual(metresToPitch(200, -5), { x: 1, y: 1 });
});

test("against all real teams, every sided slot lands on its coded side", () => {
  let agree = 0;
  let disagree = 0;
  for (const f of realFiles) {
    const d = JSON.parse(readFileSync(f, "utf8")) as Record<string, { nodes: Array<{ role: string; x: number; y: number }> }>;
    for (const v of Object.values(d)) {
      for (const n of v.nodes) {
        const p = parsePositionCode(n.role);
        if (!p || p.side === null || p.side === 0) continue;
        const { y } = metresToPitch(n.x, n.y);
        // Ignore players standing within 3% of the centre line: a "right"
        // central midfielder can legitimately average out at y≈0.48.
        if (Math.abs(y - 0.5) < 0.03) continue;
        if ((p.side === -1) === (y < 0.5)) agree++;
        else disagree++;
      }
    }
  }
  if (agree + disagree === 0) return;
  assert.equal(disagree, 0, `${disagree} slots drawn on the wrong side (of ${agree + disagree})`);
});

console.log("\nformation names");

test("every distinct shape in the 2026-27 files gets a conventional name", () => {
  const forms = new Set<string>();
  for (const f of realFiles) {
    const d = JSON.parse(readFileSync(f, "utf8")) as Record<string, { shape: string[] }>;
    for (const v of Object.values(d)) forms.add(formationFromCodes(v.shape));
  }
  if (forms.size === 0) return;
  const expected = new Set(["4-3-3", "3-4-3", "4-4-2", "3-5-2", "5-4-1", "4-1-4-1", "5-3-2", "4-2-3-1"]);
  const odd = [...forms].filter((f) => !expected.has(f));
  assert.deepEqual(odd, [], `unexpected labels: ${odd.join(", ")}`);
});

test("a shape is matched regardless of code order", () => {
  const a = [...ARSENAL.shape].join(" ");
  const b = [...ARSENAL.shape].reverse().join(" ");
  assert.equal(formationFromCodes(a.split(" ")), formationFromCodes(b.split(" ")));
});

test("an unseen shape falls back to counting by group", () => {
  // Back four, a pivot + three 8s, two strikers and no wide players: not a
  // named shape, so the fallback counts 4 / 4 / 2.
  assert.equal(
    formationFromCodes(["GK", "DC-L", "DC-R", "DL", "DR", "DMC", "MC-L", "MC-R", "MC-C", "FW-L", "FW-R"]),
    "4-4-2"
  );
});

test("empty input gives an empty label", () => {
  assert.equal(formationFromCodes([]), "");
  assert.equal(formationFromCodes(["GK"]), "");
});

console.log("\nshape from pass network");

test("produces 11 slots for every real team, none unmapped", () => {
  for (const f of realFiles) {
    const d = JSON.parse(readFileSync(f, "utf8")) as Record<string, any>;
    for (const [team, v] of Object.entries(d)) {
      const r = shapeFromPassNetwork({ ...v, gamesTotal: v.games_total });
      assert.equal(r.slots.length, 11, `${team}: ${r.slots.length} slots`);
      assert.deepEqual(r.unmapped, [], `${team}: unmapped ${r.unmapped}`);
    }
  }
});

test("Arsenal: formation, roles and the players in each slot", () => {
  const r = shapeFromPassNetwork(ARSENAL);
  assert.equal(r.formation, "4-3-3");
  assert.equal(r.confidence, 1);
  const byCode = Object.fromEntries(r.slots.map((s) => [s.code, s]));
  assert.equal(byCode["DC-L"].role, "cb");
  assert.equal(byCode["DC-L"].player, "Gabriel Magalhães");
  assert.equal(byCode["DL"].role, "lb");
  assert.equal(byCode["DR"].role, "rb");
  assert.equal(byCode["AMR"].role, "rw");
  assert.equal(byCode["AML"].role, "lw");
  assert.equal(byCode["AMC"].role, "am");
  assert.equal(byCode["DMC-R"].player, "Declan Rice");
});

test("confidence is games / gamesTotal", () => {
  const r = shapeFromPassNetwork({ ...ARSENAL, games: 3, gamesTotal: 14 });
  assert.equal(r.confidence, 0.214);
  assert.equal(shapeFromPassNetwork({ ...ARSENAL, games: 0, gamesTotal: 0 }).confidence, 0);
});

test("involvement is each slot's share of team passing", () => {
  const r = shapeFromPassNetwork(ARSENAL);
  const byCode = Object.fromEntries(r.slots.map((s) => [s.code, s]));
  // AMC touches 1.89 + 5.19 = 7.08% of passing in this fixture.
  assert.equal(byCode["AMC"].involvement, 0.071);
  // A slot with no links has zero involvement.
  assert.equal(byCode["FW"].involvement, 0);
});

test("slots keep their real code and coordinates", () => {
  const r = shapeFromPassNetwork(ARSENAL);
  const saka = r.slots.find((s) => s.player === "Bukayo Saka")!;
  assert.equal(saka.code, "AMR");
  assert.equal(saka.id, "amr");
  assert.ok(saka.y > 0.8, `Saka y ${saka.y}`);
});

test("links are keyed by lowercased code", () => {
  const r = shapeFromPassNetwork(ARSENAL);
  assert.deepEqual(r.links[1], { from: "amc", to: "dmc-r", share: 5.19 });
});

console.log("\ndemand weighting by passing involvement");

test("demands always sum to 1", () => {
  const base = { progression: 0.3, creation: 0.2, defending: 0.3, aerial: 0.2 };
  for (const inv of [0, 0.05, 0.2, 0.5, 1]) {
    const w = weightDemandsByInvolvement(base, inv, 0.2);
    const sum = Object.values(w).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `inv ${inv}: sum ${sum}`);
  }
});

test("a busier slot is asked for more on the ball; a quieter one less", () => {
  const base = { progression: 0.3, creation: 0.2, defending: 0.3, aerial: 0.2 };
  const busy = weightDemandsByInvolvement(base, 0.4, 0.2);
  const avg = weightDemandsByInvolvement(base, 0.2, 0.2);
  const quiet = weightDemandsByInvolvement(base, 0.05, 0.2);
  assert.ok(busy.progression > avg.progression && avg.progression > quiet.progression);
  // Off-ball axes move the other way once renormalised.
  assert.ok(busy.defending < avg.defending && avg.defending < quiet.defending);
});

test("an average slot is left unchanged", () => {
  const base = { progression: 0.3, creation: 0.2, defending: 0.3, aerial: 0.2 };
  assert.deepEqual(weightDemandsByInvolvement(base, 0.2, 0.2), base);
});

test("the shift is capped so one slot can't dominate", () => {
  const base = { progression: 0.5, defending: 0.5 };
  // 100× the average involvement must land on exactly the same weights as 2×
  // the average once past the cap — i.e. the cap is what binds, not the ratio.
  const extreme = weightDemandsByInvolvement(base, 10, 0.1);
  const capped = weightDemandsByInvolvement(base, 0.2, 0.1);
  assert.deepEqual(extreme, capped);
  // +25% on the on-ball axis before renormalising.
  assert.ok(Math.abs(extreme.progression - (0.5 * 1.25) / (0.5 * 1.25 + 0.5)) < 1e-9);
});

console.log("\nsystem from observed shape");

const NEUTRAL = { press: 0.5, directness: 0.5, width: 0.5, restDefenseRisk: 0.5 };

test("one roleMeta entry per slot, carrying the real code and coordinates", () => {
  const sys = systemFromShape(shapeFromPassNetwork(ARSENAL), NEUTRAL);
  assert.equal(sys.roleMeta.length, 11);
  const saka = sys.roleMeta.find((r) => r.id === "amr")!;
  assert.equal(saka.position, "rw");
  assert.ok(saka.label.includes("AMR"), saka.label);
  assert.ok(saka.defaultY > 0.8, `Saka defaultY ${saka.defaultY}`);
  // Centre-backs keep the cb role, not full-back.
  assert.equal(sys.roleMeta.find((r) => r.id === "dc-l")!.position, "cb");
});

test("demands exist under every slot id AND every bare engine role", () => {
  const sys = systemFromShape(shapeFromPassNetwork(ARSENAL), NEUTRAL);
  for (const m of sys.roleMeta) assert.ok(sys.roleDemands[m.id], `missing ${m.id}`);
  for (const role of ["rwb", "lwb", "st", "cb", "cm", "dm", "am", "rw", "lw", "lb", "rb", "gk"]) {
    assert.ok(sys.roleDemands[role], `missing bare role ${role}`);
  }
  for (const d of Object.values(sys.roleDemands)) {
    const sum = Object.values(d).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `sum ${sum}`);
  }
});

test("two slots with the same role can differ when their passing differs", () => {
  const sys = systemFromShape(shapeFromPassNetwork(ARSENAL), NEUTRAL);
  // Rice (DMC-R) is far more involved than Lewis-Skelly (DMC-L) in the fixture.
  const rice = sys.roleDemands["dmc-r"];
  const skelly = sys.roleDemands["dmc-l"];
  const onBall = (d: Record<string, number>) => d.progression + d.creation + d.possession;
  assert.ok(onBall(rice) > onBall(skelly), `rice ${onBall(rice)} vs skelly ${onBall(skelly)}`);
});

test("club style still reshapes an observed shape", () => {
  const shape = shapeFromPassNetwork(ARSENAL);
  const pressing = { press: 0.9, directness: 0.5, width: 0.5, restDefenseRisk: 0.5 };
  const low = { press: 0.1, directness: 0.5, width: 0.5, restDefenseRisk: 0.5 };
  const hi = systemFromShape(shape, pressing).roleDemands.st;
  const lo = systemFromShape(shape, low).roleDemands.st;
  assert.ok(hi.pressing > lo.pressing, `${hi.pressing} vs ${lo.pressing}`);
});

console.log(`\n${passed} passed, ${failed} failed${realFiles.length ? ` (${realFiles.length} real league files)` : " (synthetic only)"}\n`);
if (failed > 0) process.exit(1);
