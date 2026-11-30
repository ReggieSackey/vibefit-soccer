/**
 * Unit tests for the markstats sync planner (pure, no Convex).
 *
 *   npx tsx scripts/test-markstats-sync.ts
 *
 * Uses the real cached England 2025-2026 pl_perf + match_players files when
 * present under /tmp/markstats (written by scripts/spike-markstats.ts), so the
 * name-matching assertions reflect real-world data. Falls back to synthetic
 * rows otherwise so the test always runs.
 */

import { existsSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { parseMatchPlayers, parsePlPerfCsv, normalizePlayerName } from "../convex/lib/markstats";
import {
  AVG_MIN_PER_APPEARANCE,
  buildSyncPlan,
  MIN_MINUTES,
  resolveTeam,
  seasonKeyToYear,
} from "../convex/lib/markstatsSync";

const CACHE = "/tmp/markstats";
const hasReal =
  existsSync(`${CACHE}/spike_pl_perf_England-Premier-League_2025-2026`) &&
  existsSync(`${CACHE}/spike_match_players_England-Premier-League_2025-2026`);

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

console.log(`\nmarkstats sync planner — ${hasReal ? "REAL cached data" : "synthetic data"}\n`);

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const syntheticCsv = [
  "Player,Team,Position,xThreat,Progression Pass,Minutes",
  "Bruno Fernandes,Man Utd,MID,0.29,3.1,3000",
  "Unknown New Guy,Arsenal,ATT,0.10,1.0,900",
  "Fringe Player,Chelsea,DEF,0.01,0.2,120",
  "No Minutes Man,Leeds,MID,0.05,0.5,",
].join("\n");

const syntheticMatchPlayers = {
  m1: [
    { playerName: "No Minutes Man", teamName: "Leeds", xT: 0.01, fields_gained_pass: 1, fields_gained_carry: 0 },
  ],
  m2: [
    { playerName: "No Minutes Man", teamName: "Leeds", xT: 0.02, fields_gained_pass: 2, fields_gained_carry: 1 },
  ],
};

function loadRows() {
  if (!hasReal) {
    return {
      rows: parsePlPerfCsv(syntheticCsv),
      matchPlayers: parseMatchPlayers(syntheticMatchPlayers),
    };
  }
  return {
    rows: parsePlPerfCsv(readFileSync(`${CACHE}/spike_pl_perf_England-Premier-League_2025-2026`, "utf8")),
    matchPlayers: parseMatchPlayers(
      JSON.parse(readFileSync(`${CACHE}/spike_match_players_England-Premier-League_2025-2026`, "utf8"))
    ),
  };
}

// Mirrors the warehouse's FBref-style team names (see dev DB `teams` table).
const WAREHOUSE_TEAMS = [
  "Arsenal", "Aston Villa", "Bournemouth", "Brentford", "Brighton", "Burnley", "Chelsea",
  "Crystal Palace", "Everton", "Fulham", "Leeds United", "Liverpool", "Manchester City",
  "Manchester Utd", "Newcastle Utd", "Nott'ham Forest", "Sunderland", "Tottenham", "West Ham", "Wolves",
].map((name, i) => ({ _id: `team_${i}`, name, league: "Premier League" }));

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

test("seasonKeyToYear converts markstats → warehouse format", () => {
  assert.equal(seasonKeyToYear("2025-2026"), "2025/2026");
  assert.equal(seasonKeyToYear("2026-2027"), "2026/2027");
});

test("resolveTeam maps markstats abbreviations to warehouse names", () => {
  const cases: Array<[string, string]> = [
    ["Man Utd", "Manchester Utd"],
    ["Man City", "Manchester City"],
    ["Newcastle", "Newcastle Utd"],
    ["Leeds", "Leeds United"],
    ["Nottingham Forest", "Nott'ham Forest"],
    ["Arsenal", "Arsenal"],
  ];
  for (const [input, expected] of cases) {
    const r = resolveTeam(input, WAREHOUSE_TEAMS);
    assert.ok(r.teamId, `${input} should resolve`);
    const hit = WAREHOUSE_TEAMS.find((t) => t._id === r.teamId)!;
    assert.equal(hit.name, expected, `${input} → ${hit.name}`);
  }
});

test("resolveTeam returns null for an unknown team (caller creates it)", () => {
  const r = resolveTeam("Real Madrid", WAREHOUSE_TEAMS);
  assert.equal(r.teamId, null);
  assert.equal(r.name, "Real Madrid");
});

// ---------------------------------------------------------------------------
// Plan builder — identity
// ---------------------------------------------------------------------------

const { rows, matchPlayers } = loadRows();

test("every markstats team resolves or is queued for creation — never dangling", () => {
  const plan = buildSyncPlan({
    leagueKey: "england",
    season: "2025-2026",
    rows,
    matchPlayers,
    players: [],
    teams: WAREHOUSE_TEAMS,
  });
  const createdNames = new Set(plan.createTeams.map((t) => t.name));
  for (const row of plan.rows) {
    assert.ok(
      row.teamId !== null || createdNames.has(row.teamName),
      `${row.name}: team "${row.teamName}" neither resolved nor queued`
    );
  }
});

test("name matching is Unicode/case-insensitive and attaches to the existing player", () => {
  // Two warehouse players, one with a diacritic the source spells without.
  const players = [
    { _id: "p_bruno", name: "Bruno Fernandes", positions: ["MF"] },
    { _id: "p_gabriel", name: "Gabriel Magalhães", positions: ["DF"] },
  ];
  const plan = buildSyncPlan({
    leagueKey: "england",
    season: "2025-2026",
    rows: [
      { player: "bruno fernandes", team: "Man Utd", position: "MID", per90: {}, percentiles: {}, minutes: 3000 },
      { player: "Gabriel Magalhaes", team: "Arsenal", position: "DEF", per90: {}, percentiles: {}, minutes: 3000 },
    ],
    players,
    teams: WAREHOUSE_TEAMS,
  });
  const byName = new Map(plan.rows.map((r) => [r.name, r]));
  assert.equal(byName.get("bruno fernandes")?.playerId, "p_bruno");
  assert.equal(byName.get("Gabriel Magalhaes")?.playerId, "p_gabriel");
  assert.equal(plan.matchedPlayers, 2);
  assert.equal(plan.newPlayers, 0);
});

test("an ambiguous name (two warehouse players) is NOT matched — creates a distinct player", () => {
  const players = [
    { _id: "p_a", name: "Bruno Fernandes", positions: ["MF"] },
    { _id: "p_b", name: "Bruno Fernândes", positions: ["MF"] }, // normalizes identically
  ];
  const plan = buildSyncPlan({
    leagueKey: "england",
    season: "2025-2026",
    rows: [{ player: "Bruno Fernandes", team: "Man Utd", position: "MID", per90: {}, percentiles: {}, minutes: 3000 }],
    players,
    teams: WAREHOUSE_TEAMS,
  });
  assert.equal(plan.rows[0].playerId, null, "must not pick one arbitrarily");
  assert.equal(plan.matchedPlayers, 0);
  assert.equal(plan.newPlayers, 1);
  assert.equal(plan.createPlayers.length, 1);
});

test("a player appearing on two teams in one season yields two rows, one player", () => {
  const plan = buildSyncPlan({
    leagueKey: "england",
    season: "2025-2026",
    rows: [
      { player: "New Signing", team: "Chelsea", position: "ATT", per90: {}, percentiles: {}, minutes: 900 },
      { player: "New Signing", team: "Arsenal", position: "ATT", per90: {}, percentiles: {}, minutes: 900 },
    ],
    players: [],
    teams: WAREHOUSE_TEAMS,
  });
  assert.equal(plan.rows.length, 2);
  assert.equal(plan.createPlayers.length, 1, "deduped — one player, not two");
});

// --- loose matching (surname + first initial) — real cases from the dev-DB audit ---

const loose = (markstatsName: string, warehouseName: string) =>
  buildSyncPlan({
    leagueKey: "england",
    season: "2025-2026",
    rows: [{ player: markstatsName, team: "Aston Villa", position: "MID", per90: {}, percentiles: {}, minutes: 900 }],
    players: [{ _id: "p1", name: warehouseName, positions: ["MF"] }],
    teams: WAREHOUSE_TEAMS,
  }).rows[0].playerId;

test("LOOSE: curly vs straight apostrophe is the same person", () => {
  assert.equal(loose("Nico O'Reilly", "Nico O’Reilly"), "p1");
});

test("LOOSE: nickname ↔ full first name with same surname (Emi ↔ Emiliano Buendía)", () => {
  assert.equal(loose("Emiliano Buendía", "Emi Buendía"), "p1");
});

test("LOOSE: short ↔ full first name (Max ↔ Maximilian Kilman)", () => {
  assert.equal(loose("Maximilian Kilman", "Max Kilman"), "p1");
});

test("LOOSE: non-prefix nickname (T ≠ V) is refused by the RULE alone — alias table handles it", () => {
  // Build a plan with NO alias in play by using an un-aliased name pair.
  assert.equal(loose("Chucky Lozano", "Hirving Lozano"), null, "C ≠ H, no alias → new player");
});

test("LOOSE: Dan ↔ Daniel Ballard", () => {
  assert.equal(loose("Dan Ballard", "Daniel Ballard"), "p1");
});

test("LOOSE: mononym ↔ full name with same surname (Florentino ↔ Florentino Luís) is NOT matched by the RULE — no surname anchor", () => {
  // The automated rule refuses (single token → null key). The hand-reviewed
  // alias table handles this specific case — see ALIAS tests below.
  const plan = buildSyncPlan({
    leagueKey: "england",
    season: "2025-2026",
    rows: [{ player: "Florentino", team: "Aston Villa", position: "MID", per90: {}, percentiles: {}, minutes: 900 }],
    players: [{ _id: "p9", name: "Florentino Luís", positions: ["MF"] }],
    teams: WAREHOUSE_TEAMS,
    // NOTE: alias maps to the literal "Florentino Luís", which IS present → matches via alias.
  });
  assert.equal(plan.rows[0].playerId, "p9");
});

test("LOOSE: different first initial, same surname, is NOT matched", () => {
  assert.equal(loose("Lisandro Martínez", "Emiliano Martínez"), null, "L ≠ E");
});

test("LOOSE: ambiguous (two warehouse players share surname+initial) → NOT matched", () => {
  const plan = buildSyncPlan({
    leagueKey: "england",
    season: "2025-2026",
    rows: [{ player: "Rayan Cherki", team: "Man City", position: "ATT", per90: {}, percentiles: {}, minutes: 900 }],
    players: [
      { _id: "p1", name: "Rayan Cherki", positions: ["FW"] },
      { _id: "p2", name: "Rayan Cherki", positions: ["FW"] },
    ],
    teams: WAREHOUSE_TEAMS,
  });
  assert.equal(plan.rows[0].playerId, null);
});

test("LOOSE: middle name present on one side only (Idrissa Gueye ↔ Idrissa Gana Gueye)", () => {
  // Surname = last token (gueye), first initial = i on both → match.
  assert.equal(loose("Idrissa Gueye", "Idrissa Gana Gueye"), "p1");
});

// --- hand-reviewed aliases ---

test("ALIAS: mononym resolves via the reviewed alias table (Florentino → Florentino Luís)", () => {
  assert.equal(loose("Florentino", "Florentino Luís"), "p1");
});

test("ALIAS: non-prefix nickname resolves (Tino → Valentino Livramento)", () => {
  assert.equal(loose("Tino Livramento", "Valentino Livramento"), "p1");
});

test("ALIAS: name-order difference resolves (Junior Kroupi → Eli Junior Kroupi)", () => {
  assert.equal(loose("Junior Kroupi", "Eli Junior Kroupi"), "p1");
});

test("ALIAS: only fires when the aliased target actually exists (no phantom match)", () => {
  // Alias says Florentino → Florentino Luís, but warehouse has someone else.
  assert.equal(loose("Florentino", "Some Other Guy"), null);
});

test("ALIAS: a non-prefix nickname WITHOUT an alias is still refused (safe default)", () => {
  assert.equal(loose("Chucky Lozano", "Hirving Lozano"), null, "C ≠ H, no alias → new player");
});

// ---------------------------------------------------------------------------
// Plan builder — minutes
// ---------------------------------------------------------------------------

test("minutes below the gate are skipped with reason=low_minutes", () => {
  const plan = buildSyncPlan({
    leagueKey: "england",
    season: "2025-2026",
    rows: [{ player: "Fringe", team: "Chelsea", position: "DEF", per90: {}, percentiles: {}, minutes: 120 }],
    players: [],
    teams: WAREHOUSE_TEAMS,
  });
  assert.equal(plan.rows.length, 0);
  assert.equal(plan.skipped.length, 1);
  assert.equal(plan.skipped[0].reason, "low_minutes");
});

test("missing Minutes are estimated from appearance count × AVG_MIN_PER_APPEARANCE", () => {
  const plan = buildSyncPlan({
    leagueKey: "england",
    season: "2025-2026",
    rows: [{ player: "No Minutes Man", team: "Leeds", position: "MID", per90: {}, percentiles: {} }],
    matchPlayers: parseMatchPlayers({
      a: [{ playerName: "No Minutes Man", teamName: "Leeds", xT: 0, fields_gained_pass: 0, fields_gained_carry: 0 }],
      b: [{ playerName: "No Minutes Man", teamName: "Leeds", xT: 0, fields_gained_pass: 0, fields_gained_carry: 0 }],
    }),
    players: [],
    teams: WAREHOUSE_TEAMS,
    minMinutes: 0,
  });
  assert.equal(plan.rows.length, 1);
  assert.equal(plan.rows[0].minutes, 2 * AVG_MIN_PER_APPEARANCE);
  assert.equal(plan.rows[0].minutesEstimated, true);
  assert.equal(plan.rows[0].appearances, 2);
});

test("when Minutes IS present it is used as-is and not flagged estimated", () => {
  const plan = buildSyncPlan({
    leagueKey: "england",
    season: "2025-2026",
    rows: [{ player: "Bruno Fernandes", team: "Man Utd", position: "MID", per90: {}, percentiles: {}, minutes: 3000 }],
    players: [],
    teams: WAREHOUSE_TEAMS,
  });
  assert.equal(plan.rows[0].minutes, 3000);
  assert.equal(plan.rows[0].minutesEstimated, false);
});

test("zero minutes → skipped with reason=no_minutes, never written", () => {
  const plan = buildSyncPlan({
    leagueKey: "england",
    season: "2025-2026",
    rows: [{ player: "Ghost", team: "Chelsea", position: "DEF", per90: {}, percentiles: {} }],
    players: [],
    teams: WAREHOUSE_TEAMS,
    minMinutes: 0,
  });
  assert.equal(plan.rows.length, 0);
  assert.equal(plan.skipped[0].reason, "no_minutes");
});

// ---------------------------------------------------------------------------
// Plan builder — shape / invariants
// ---------------------------------------------------------------------------

test("per90 is carried through untouched (no re-normalization)", () => {
  const per90 = { xthreat_per90: 0.29, prog_passes_per90: 3.1, tackles_won_per90: 1.2 };
  const plan = buildSyncPlan({
    leagueKey: "england",
    season: "2025-2026",
    rows: [{ player: "Bruno Fernandes", team: "Man Utd", position: "MID", per90, percentiles: {}, minutes: 3000 }],
    players: [],
    teams: WAREHOUSE_TEAMS,
  });
  assert.deepEqual(plan.rows[0].per90, per90);
});

test("positions map ATT→FW, MID→MF, DEF→DF", () => {
  const mk = (position: "ATT" | "MID" | "DEF") =>
    buildSyncPlan({
      leagueKey: "england",
      season: "2025-2026",
      rows: [{ player: `P_${position}`, team: "Arsenal", position, per90: {}, percentiles: {}, minutes: 900 }],
      players: [],
      teams: WAREHOUSE_TEAMS,
    }).rows[0].positions;
  assert.deepEqual(mk("ATT"), ["FW"]);
  assert.deepEqual(mk("MID"), ["MF"]);
  assert.deepEqual(mk("DEF"), ["DF"]);
});

test("plan is deterministic — same input yields identical plan", () => {
  const input = {
    leagueKey: "england" as const,
    season: "2025-2026",
    rows: rows.slice(0, 50),
    matchPlayers,
    players: [{ _id: "p1", name: "Bruno Fernandes", positions: ["MF"] }],
    teams: WAREHOUSE_TEAMS,
  };
  assert.deepEqual(buildSyncPlan(input), buildSyncPlan(input));
});

test("every kept row has minutes ≥ MIN_MINUTES (default gate)", () => {
  const plan = buildSyncPlan({
    leagueKey: "england",
    season: "2025-2026",
    rows,
    matchPlayers,
    players: [],
    teams: WAREHOUSE_TEAMS,
  });
  for (const r of plan.rows) assert.ok(r.minutes >= MIN_MINUTES, `${r.name} ${r.minutes}`);
});

test("competition + seasonYear are derived from the league/season keys", () => {
  const plan = buildSyncPlan({
    leagueKey: "england",
    season: "2025-2026",
    rows: [],
    players: [],
    teams: WAREHOUSE_TEAMS,
  });
  assert.equal(plan.competition, "Premier League");
  assert.equal(plan.seasonYear, "2025/2026");
});

// ---------------------------------------------------------------------------
// Real-data sanity (only when cache present)
// ---------------------------------------------------------------------------

if (hasReal) {
  const plan = buildSyncPlan({
    leagueKey: "england",
    season: "2025-2026",
    rows,
    matchPlayers,
    players: [],
    teams: WAREHOUSE_TEAMS,
  });

  test("REAL: every markstats team resolved to a warehouse team (no creation needed)", () => {
    assert.equal(plan.createTeams.length, 0, `unresolved: ${plan.createTeams.map((t) => t.name).join(", ")}`);
  });

  test("REAL: a full PL season produces a plausible cohort (300–600 players)", () => {
    assert.ok(plan.rows.length >= 300 && plan.rows.length <= 600, `got ${plan.rows.length}`);
  });

  test("REAL: no duplicate (player, team) pairs in the plan", () => {
    const seen = new Set<string>();
    for (const r of plan.rows) {
      const k = `${normalizePlayerName(r.name)}|${r.teamName}`;
      assert.ok(!seen.has(k), `duplicate ${k}`);
      seen.add(k);
    }
  });

  test("REAL: no player row is left without a resolvable player path", () => {
    const createKeys = new Set(plan.createPlayers.map((p) => p.externalId));
    for (const r of plan.rows) {
      assert.ok(
        r.playerId !== null || createKeys.has(normalizePlayerName(r.name)),
        `${r.name} has neither an id nor a create entry`
      );
    }
  });

  console.log(
    `    (real: ${rows.length} source rows → ${plan.rows.length} kept, ${plan.skipped.length} skipped, ` +
      `${plan.newPlayers} would be new, ${plan.createTeams.length} new teams)\n`
  );
}

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
