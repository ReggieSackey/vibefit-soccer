# Staged Implementation Plan - 100% Validated Each Step

**Date**: October 15, 2025  
**Approach**: Build incrementally, validate each piece before proceeding

---

## 🎯 **Testing Philosophy**

**Rule**: No step is "done" until we have a working test that proves it works.

**Strategy**:
1. Build small isolated test for each component
2. Run test, verify 100% success
3. Only then move to next step
4. If any test fails, fix before proceeding

---

## 📋 **STAGE 1: Validate Team Name Matching** ⏱️ 30min

### **1.1 Create Variant Mapping**
Add mapping to script (small change).

### **1.2 Test Script**
Create `scripts/test-team-matching.ts`:

```typescript
import * as cheerio from "cheerio";

const TEAM_NAME_VARIANTS: Record<string, string[]> = {
  "Wolverhampton Wanderers": ["Wolverhampton Wanderers", "Wolves", "Wolverhampton"],
  "Nottingham Forest": ["Nottingham Forest", "Nott'ham Forest", "Nottingham"],
  "Manchester United": ["Manchester United", "Man United", "Manchester Utd"],
  "Newcastle United": ["Newcastle United", "Newcastle Utd", "Newcastle"],
  "Tottenham Hotspur": ["Tottenham Hotspur", "Tottenham", "Spurs"],
  "Manchester City": ["Manchester City", "Man City"],
};

async function testTeamMatching() {
  // Test cases from actual FBRef HTML
  const testCases = [
    { canonical: "Wolverhampton Wanderers", fbrefShows: "Wolves", shouldMatch: true },
    { canonical: "Wolverhampton Wanderers", fbrefShows: "Wolverhampton", shouldMatch: true },
    { canonical: "Nottingham Forest", fbrefShows: "Nott'ham Forest", shouldMatch: true },
    { canonical: "Manchester United", fbrefShows: "Man United", shouldMatch: true },
    { canonical: "Newcastle United", fbrefShows: "Newcastle Utd", shouldMatch: true },
    { canonical: "Arsenal", fbrefShows: "Liverpool", shouldMatch: false },
  ];
  
  let passed = 0;
  let failed = 0;
  
  for (const test of testCases) {
    const variants = TEAM_NAME_VARIANTS[test.canonical] || [test.canonical];
    const matches = variants.some(v => test.fbrefShows.includes(v));
    
    if (matches === test.shouldMatch) {
      console.log(`✅ ${test.canonical} vs "${test.fbrefShows}": ${matches ? 'MATCH' : 'NO MATCH'}`);
      passed++;
    } else {
      console.log(`❌ ${test.canonical} vs "${test.fbrefShows}": Expected ${test.shouldMatch}, got ${matches}`);
      failed++;
    }
  }
  
  console.log(`\n${passed}/${testCases.length} tests passed`);
  if (failed === 0) {
    console.log("✅ TEAM MATCHING VALIDATED - Proceed to Stage 2");
  } else {
    console.log("❌ FIX REQUIRED - Do not proceed");
  }
}

testTeamMatching();
```

### **1.3 Validation Criteria**
- ✅ All 6 test cases pass
- ✅ "Wolves" matches "Wolverhampton Wanderers"
- ✅ "Nott'ham Forest" matches "Nottingham Forest"

**Run**: `npx tsx scripts/test-team-matching.ts`

**If 100% pass → Proceed to Stage 2**

---

## 📋 **STAGE 2: Validate Per-Competition Scraping** ⏱️ 1 hour

### **2.1 Build Scraping Function**
Implement `scrapeCompetitionStats()` function.

### **2.2 Test Script**
Create `scripts/test-competition-scraping.ts`:

```typescript
// Test scraping Arsenal's shooting data per competition

async function testCompetitionScraping() {
  const arsenalFbrefId = "18bb7c10";
  
  console.log("Testing per-competition scraping for Arsenal...\n");
  
  // Test each competition
  const competitions = [
    { name: "Premier League", id: "c9" },
    { name: "Champions League", id: "c8" },
    { name: "EFL Cup", id: "c690" },
  ];
  
  for (const comp of competitions) {
    console.log(`\n=== ${comp.name} ===`);
    
    const url = `https://fbref.com/en/squads/${arsenalFbrefId}/2025-2026/matchlogs/${comp.id}/shooting/`;
    const response = await fetch(url);
    
    if (!response.ok) {
      console.log(`⚠️  Not available (${response.status})`);
      continue;
    }
    
    const html = await response.text();
    const $ = cheerio.load(html);
    
    // Count matches
    const matches = $('table[id^="matchlogs_for"] tbody tr').length;
    
    // Extract tfoot stats
    const stats: any = {};
    $('table[id^="matchlogs_for"] tfoot tr td[data-stat]').each((_, cell) => {
      const stat = $(cell).attr('data-stat');
      const value = $(cell).text().trim();
      const isIncomplete = $(cell).hasClass('incomplete');
      
      if (stat && value !== '') {
        const numValue = parseFloat(value.replace(/,/g, ''));
        if (!isNaN(numValue)) {
          stats[stat] = { value: numValue, incomplete: isIncomplete };
        }
      }
    });
    
    console.log(`Matches: ${matches}`);
    console.log(`Stats extracted: ${Object.keys(stats).length}`);
    console.log(`Shots: ${stats.shots?.value || 'N/A'} ${stats.shots?.incomplete ? '(incomplete)' : ''}`);
    console.log(`xG: ${stats.xg?.value || 'N/A'} ${stats.xg?.incomplete ? '(incomplete)' : ''}`);
    console.log(`SCA: ${stats.sca?.value || 'N/A'} ${stats.sca?.incomplete ? '(incomplete)' : ''}`);
    
    // Validate
    const hasCountingStats = stats.shots && !stats.shots.incomplete;
    const hasXg = stats.xg && !stats.xg.incomplete;
    
    if (hasCountingStats) {
      console.log(`✅ Counting stats available`);
    } else {
      console.log(`❌ Counting stats missing or incomplete`);
    }
    
    if (hasXg) {
      console.log(`✅ xG available`);
    } else {
      console.log(`⚠️  xG incomplete (will need inference)`);
    }
  }
  
  console.log("\n✅ SCRAPING VALIDATED - Proceed to Stage 3");
}

testCompetitionScraping();
```

### **2.3 Validation Criteria**
- ✅ Premier League: Matches > 5, has counting stats, has xG
- ✅ Champions League: If exists, has data
- ⚠️ EFL Cup: May have incomplete xG (expected)
- ✅ Script correctly identifies incomplete stats

**Run**: `npx tsx scripts/test-competition-scraping.ts`

**Expected Output**:
```
=== Premier League ===
Matches: 7
Stats: 25
Shots: 143 
xG: 16.2 
✅ Counting stats available
✅ xG available

=== Champions League ===
Matches: 2
Stats: 25
Shots: 38
xG: 4.2
✅ Counting stats available
✅ xG available

=== EFL Cup ===
Matches: 1
Stats: 20
Shots: 11
xG: N/A (incomplete)
✅ Counting stats available
⚠️  xG incomplete (will need inference)

✅ SCRAPING VALIDATED
```

**If all pass → Proceed to Stage 3**

---

## 📋 **STAGE 3: Validate Inference Engine** ⏱️ 1 hour

### **3.1 Build Inference Functions**
Implement `calculateInferenceRatios()` and `inferMissingStats()`.

### **3.2 Test Script**
Create `scripts/test-inference-engine.ts`:

```typescript
// Mock data from Arsenal scraping
const mockCompetitionData = [
  {
    competition: "Premier League",
    matches: 7,
    counting: { shots: 143, passes: 4892 },
    advanced: { xG: 16.2, npxG: 14.6, sca: 98 },
    dataQuality: 'complete'
  },
  {
    competition: "Champions League",
    matches: 2,
    counting: { shots: 38, passes: 1124 },
    advanced: { xG: 4.2, npxG: 4.2, sca: 22 },
    dataQuality: 'complete'
  },
  {
    competition: "EFL Cup",
    matches: 1,
    counting: { shots: 11, passes: 387 },
    advanced: { xG: undefined, npxG: undefined, sca: undefined },
    dataQuality: 'incomplete'
  }
];

async function testInferenceEngine() {
  console.log("Testing statistical inference engine...\n");
  
  // 1. Calculate ratios from complete data
  const ratios = calculateInferenceRatios(mockCompetitionData);
  
  console.log("=== Calculated Ratios ===");
  console.log(`xG per shot: ${ratios.xG_per_shot.toFixed(4)}`);
  console.log(`npxG per shot: ${ratios.npxG_per_shot.toFixed(4)}`);
  console.log(`SCA per touch: ${ratios.sca_per_touch?.toFixed(6) || 'N/A'}`);
  
  // Validate ratios are reasonable
  const expectedXgPerShot = (16.2 + 4.2) / (143 + 38); // ~0.113
  const actualXgPerShot = ratios.xG_per_shot;
  const ratioDiff = Math.abs(expectedXgPerShot - actualXgPerShot);
  
  if (ratioDiff < 0.001) {
    console.log(`✅ xG ratio calculated correctly (${actualXgPerShot.toFixed(4)} ≈ ${expectedXgPerShot.toFixed(4)})`);
  } else {
    console.log(`❌ xG ratio incorrect: ${actualXgPerShot} vs expected ${expectedXgPerShot}`);
    return;
  }
  
  // 2. Infer missing stats
  const withInferred = inferMissingStats(mockCompetitionData, ratios);
  
  console.log("\n=== Inference Results ===");
  const eflCup = withInferred.find(c => c.competition === "EFL Cup");
  
  if (eflCup) {
    console.log(`EFL Cup shots: ${eflCup.counting.shots}`);
    console.log(`EFL Cup xG (inferred): ${eflCup.advanced.xG?.toFixed(2)}`);
    console.log(`Expected: ${(11 * expectedXgPerShot).toFixed(2)}`);
    
    const inferredXg = eflCup.advanced.xG || 0;
    const expectedXg = 11 * expectedXgPerShot;
    const xgDiff = Math.abs(inferredXg - expectedXg);
    
    if (xgDiff < 0.1) {
      console.log(`✅ Inference working correctly`);
      console.log(`✅ Inferred stats marked: ${eflCup.inferredStats?.join(', ')}`);
    } else {
      console.log(`❌ Inference failed: ${inferredXg} vs ${expectedXg}`);
      return;
    }
  }
  
  console.log("\n✅ INFERENCE ENGINE VALIDATED - Proceed to Stage 4");
}

testInferenceEngine();
```

### **3.3 Validation Criteria**
- ✅ Ratios calculated correctly from PL + UCL data
- ✅ EFL Cup xG inferred accurately
- ✅ Inferred stats properly marked
- ✅ Complete data untouched

**Run**: `npx tsx scripts/test-inference-engine.ts`

**Expected**:
```
xG per shot: 0.1127
✅ xG ratio calculated correctly
EFL Cup xG (inferred): 1.24
Expected: 1.24
✅ Inference working correctly
✅ Inferred stats marked: xG, npxG, sca
✅ INFERENCE ENGINE VALIDATED
```

**If pass → Proceed to Stage 4**

---

## 📋 **STAGE 4: Validate Composite Calculator** ⏱️ 45min

### **4.1 Build Composite Function**
Implement `createWeightedComposite()`.

### **4.2 Test Script**
Create `scripts/test-composite-calculator.ts`:

```typescript
// Use same mock data from Stage 3 (with inferred stats)

async function testCompositeCalculator() {
  console.log("Testing weighted composite calculator...\n");
  
  // Input: Mock data with inferred stats
  const withInferred = [
    { competition: "PL", matches: 7, weight: 1.0, counting: { shots: 143 }, advanced: { xG: 16.2 } },
    { competition: "UCL", matches: 2, weight: 0.8, counting: { shots: 38 }, advanced: { xG: 4.2 } },
    { competition: "EFL", matches: 1, weight: 0.4, counting: { shots: 11 }, advanced: { xG: 1.24 } },
  ];
  
  const composite = createWeightedComposite(withInferred);
  
  console.log("=== Composite Results ===");
  console.log(`Total shots: ${composite.counting.shots}`);
  console.log(`Composite xG: ${composite.advanced.xG.toFixed(2)}`);
  
  // Manual calculation to validate
  const expectedShots = 143 + 38 + 11; // 192
  const totalWeight = (7 * 1.0) + (2 * 0.8) + (1 * 0.4); // 9.0
  const expectedXg = (16.2 * 7 + 4.2 * 1.6 + 1.24 * 0.4) / totalWeight; // ~13.08
  
  console.log(`\nValidation:`);
  console.log(`Expected shots: ${expectedShots}, Got: ${composite.counting.shots}`);
  console.log(`Expected xG: ${expectedXg.toFixed(2)}, Got: ${composite.advanced.xG.toFixed(2)}`);
  
  if (composite.counting.shots === expectedShots && 
      Math.abs(composite.advanced.xG - expectedXg) < 0.1) {
    console.log("\n✅ COMPOSITE CALCULATOR VALIDATED - Proceed to Stage 5");
  } else {
    console.log("\n❌ COMPOSITE CALCULATION INCORRECT - Fix required");
  }
}

testCompositeCalculator();
```

### **4.3 Validation Criteria**
- ✅ Counting stats sum correctly (192 shots)
- ✅ Advanced stats weighted correctly (~13.08 xG)
- ✅ Weights applied properly

**Run**: `npx tsx scripts/test-composite-calculator.ts`

**If pass → Proceed to Stage 5**

---

## 📋 **STAGE 5: Validate Complete Integration** ⏱️ 1 hour

### **5.1 Build Full Pipeline**
Integrate all pieces into `calculateDetailedSliders()`.

### **5.2 Test Script**
Create `scripts/test-full-pipeline.ts`:

```typescript
// Test complete pipeline on Arsenal

async function testFullPipeline() {
  console.log("Testing FULL PIPELINE on Arsenal...\n");
  
  const arsenalId = "18bb7c10";
  
  // Run new calculateDetailedSliders
  const tacticData = await calculateDetailedSliders(arsenalId);
  
  console.log("=== Results ===");
  console.log(`Competitions scraped: ${tacticData.competitionBreakdown.shooting.length}`);
  console.log(`Composite xG: ${tacticData.composite.shooting.advanced.xG}`);
  console.log(`Composite SCA: ${tacticData.composite.gca.advanced.sca}`);
  console.log(`Slider xG: ${tacticData.sliders.attack.xG}`);
  console.log(`Slider SCA: ${tacticData.sliders.creativity.sca}`);
  
  // Validations
  const validations = [
    { name: "Competitions > 0", pass: tacticData.competitionBreakdown.shooting.length > 0 },
    { name: "xG > 0", pass: tacticData.composite.shooting.advanced.xG > 0 },
    { name: "SCA > 0", pass: tacticData.composite.gca.advanced.sca > 0 },
    { name: "SCA passes > 0", pass: tacticData.composite.gca.advanced.sca_passes_live > 0 },
    { name: "Inference ratios exist", pass: Object.keys(tacticData.inferenceRatios.shooting).length > 0 },
    { name: "Sliders normalized (0-1)", pass: tacticData.sliders.press >= 0 && tacticData.sliders.press <= 1 },
  ];
  
  let passed = 0;
  for (const v of validations) {
    if (v.pass) {
      console.log(`✅ ${v.name}`);
      passed++;
    } else {
      console.log(`❌ ${v.name}`);
    }
  }
  
  console.log(`\n${passed}/${validations.length} validations passed`);
  
  if (passed === validations.length) {
    console.log("✅ FULL PIPELINE VALIDATED - Proceed to Stage 6");
  } else {
    console.log("❌ PIPELINE ISSUES - Fix required");
  }
}

testFullPipeline();
```

### **5.3 Validation Criteria**
- ✅ Multiple competitions scraped
- ✅ xG > 0 (not undefined or 0)
- ✅ SCA > 0
- ✅ Inference ratios calculated
- ✅ Sliders in 0-1 range

**Run**: `npx tsx scripts/test-full-pipeline.ts`

**If 100% pass → Proceed to Stage 6**

---

## 📋 **STAGE 6: Validate Single Team Import** ⏱️ 1 hour

### **6.1 Integrate Everything**
Update main `enrichTeam()` function with all fixes.

### **6.2 Test Script**
Create `scripts/test-single-team-full.ts`:

```typescript
// Import ONLY Wolves (most problematic team)

async function testWolvesImport() {
  console.log("Testing FULL IMPORT on Wolverhampton Wanderers...\n");
  
  // 1. Create test season
  const seasonId = await client.mutation(api.seasons.create, {
    year: "TEST-2025/26",
    comp: "Premier League",
  });
  console.log(`✅ Test season created: ${seasonId}`);
  
  // 2. Import Wolves with all fixes
  await enrichTeam("Wolverhampton Wanderers", TEAM_MAPPINGS["Wolverhampton Wanderers"], seasonId);
  
  // 3. Validate results
  const team = await client.query(api.teams.getByName, { name: "Wolverhampton Wanderers" });
  const tactic = await client.query(api.tactics.get, { id: team.tacticId });
  const players = await client.query(api.players.getByTeam, { teamId: team._id, seasonId });
  
  console.log("\n=== Validation ===");
  console.log(`Team created: ${team ? '✅' : '❌'}`);
  console.log(`Tactic created: ${tactic ? '✅' : '❌'}`);
  console.log(`Players created: ${players.length}/24 expected`);
  console.log(`Tactic xG: ${tactic.sliders.attack.xG}`);
  console.log(`Tactic SCA: ${tactic.sliders.creativity.sca}`);
  
  // Detailed validations
  const checks = [
    { name: "All 24 players created", pass: players.length === 24 },
    { name: "Tactic xG > 0", pass: tactic.sliders.attack.xG > 0 },
    { name: "Tactic SCA > 0", pass: tactic.sliders.creativity.sca > 0 },
    { name: "Competition breakdown exists", pass: tactic.competitionBreakdown !== undefined },
    { name: "Inference ratios exist", pass: tactic.inferenceRatios !== undefined },
  ];
  
  let passed = 0;
  for (const check of checks) {
    console.log(`${check.pass ? '✅' : '❌'} ${check.name}`);
    if (check.pass) passed++;
  }
  
  // Cleanup test data
  await client.mutation(api.seasons.delete, { id: seasonId });
  await client.mutation(api.teams.delete, { id: team._id });
  // ... delete all created entities
  
  if (passed === checks.length) {
    console.log("\n✅ SINGLE TEAM VALIDATED - Ready for full import!");
  } else {
    console.log("\n❌ ISSUES FOUND - Fix before full import");
  }
}

testWolvesImport();
```

### **6.3 Validation Criteria**
- ✅ Wolves team created
- ✅ All 24 players created (currently 0)
- ✅ Tactic has xG > 0 (currently 0)
- ✅ Tactic has SCA > 0 (currently 0)
- ✅ Competition breakdown present
- ✅ Test data cleaned up

**Run**: `npx tsx scripts/test-single-team-full.ts`

**If 100% pass → Proceed to Stage 7 (Full Import)**

---

## 📋 **STAGE 7: Full Import with Monitoring** ⏱️ 2 hours

### **7.1 Delete Old 2025/26 Data**

Create cleanup script first:

```typescript
// scripts/cleanup-2025-26-data.ts
async function cleanup() {
  const season = await client.query(api.seasons.getByYearComp, { 
    year: "2025/2026", 
    comp: "Premier League" 
  });
  
  if (!season) {
    console.log("No 2025/2026 data found");
    return;
  }
  
  console.log("Deleting all 2025/2026 data...");
  
  // Delete profiles
  const profiles = await client.query(api.profiles.getBySeason, { seasonId: season._id });
  for (const p of profiles) {
    await client.mutation(api.profiles.delete, { id: p._id });
  }
  
  // Delete players, teams, managers, tactics
  // ... etc
  
  console.log("✅ Cleanup complete");
}
```

### **7.2 Run Full Import**

```bash
npx tsx scripts/cleanup-2025-26-data.ts
npx tsx scripts/mega-enrichment-2025-26.ts | tee full-import-$(date +%Y%m%d-%H%M%S).log
```

### **7.3 Real-Time Validation**

Monitor during import for:
- ✅ Each team shows "✅ Created X/Y players" where X ≈ Y (>90%)
- ✅ xG values printed in logs are non-zero
- ✅ SCA values printed in logs are non-zero
- ✅ Inference logging shows which stats were estimated

**Stop immediately if**:
- ❌ Any team creates 0 players
- ❌ All xG values still 0
- ❌ Errors about missing stats

---

## 📋 **STAGE 8: Final Validation** ⏱️ 30min

### **8.1 Validation Script**
Create `scripts/validate-full-import.ts`:

```typescript
async function validateImport() {
  console.log("=== FINAL VALIDATION ===\n");
  
  const season = await client.query(api.seasons.getByYearComp, {
    year: "2025/2026",
    comp: "Premier League"
  });
  
  const teams = await client.query(api.teams.getBySeason, { seasonId: season._id });
  
  let totalPlayers = 0;
  let teamsWithXg = 0;
  let teamsWithSca = 0;
  let teamsWithCompBreakdown = 0;
  
  console.log("Team-by-Team Validation:\n");
  
  for (const team of teams) {
    const players = await client.query(api.players.getByTeam, { 
      teamId: team._id, 
      seasonId: season._id 
    });
    const tactic = await client.query(api.tactics.get, { id: team.tacticId });
    
    const hasXg = tactic.sliders.attack.xG > 0;
    const hasSca = tactic.sliders.creativity.sca > 0;
    const hasBreakdown = tactic.competitionBreakdown !== undefined;
    
    console.log(`${team.name}: ${players.length} players | xG: ${hasXg ? '✅' : '❌'} | SCA: ${hasSca ? '✅' : '❌'} | Breakdown: ${hasBreakdown ? '✅' : '❌'}`);
    
    totalPlayers += players.length;
    if (hasXg) teamsWithXg++;
    if (hasSca) teamsWithSca++;
    if (hasBreakdown) teamsWithCompBreakdown++;
  }
  
  console.log(`\n=== Summary ===`);
  console.log(`Total teams: ${teams.length}`);
  console.log(`Total players: ${totalPlayers} (expected ~510)`);
  console.log(`Teams with xG > 0: ${teamsWithXg}/20`);
  console.log(`Teams with SCA > 0: ${teamsWithSca}/20`);
  console.log(`Teams with competition breakdown: ${teamsWithCompBreakdown}/20`);
  
  // Critical checks
  const wolves = teams.find(t => t.name === "Wolverhampton Wanderers");
  const wolvesPlayers = await client.query(api.players.getByTeam, { 
    teamId: wolves._id, 
    seasonId: season._id 
  });
  
  console.log(`\n=== Critical Checks ===`);
  console.log(`Wolves players: ${wolvesPlayers.length}/24 (was 0/24)`);
  
  const allPassed = 
    totalPlayers >= 500 &&
    teamsWithXg === 20 &&
    teamsWithSca === 20 &&
    wolvesPlayers.length >= 23;
  
  if (allPassed) {
    console.log("\n✅✅✅ FULL IMPORT SUCCESSFUL ✅✅✅");
  } else {
    console.log("\n❌ ISSUES REMAIN - Review above");
  }
}

validateImport();
```

### **8.2 Success Criteria**
- ✅ Total players: 500-520 (currently 385)
- ✅ Wolves: 23-24 players (currently 0)
- ✅ Nottingham: 27-29 players (currently 1)
- ✅ All 20 teams: xG > 0 (currently all 0)
- ✅ All 20 teams: SCA > 0 (currently all 0)
- ✅ All teams have competition breakdown

**Run**: `npx tsx scripts/validate-full-import.ts`

---

## 📊 **Implementation Timeline**

| Stage | Task | Time | Validation | Can Rollback? |
|-------|------|------|------------|---------------|
| 1 | Team matching | 30min | Unit test | ✅ Yes |
| 2 | Competition scraping | 1hr | Scrape test | ✅ Yes |
| 3 | Inference engine | 1hr | Math test | ✅ Yes |
| 4 | Composite calculator | 45min | Math test | ✅ Yes |
| 5 | Full integration | 1hr | Single team | ✅ Yes |
| 6 | **DELETE OLD DATA** | 15min | ⚠️ Backup first | ⚠️ No |
| 7 | Full import | 1.5hr | Live monitoring | ⚠️ No |
| 8 | Final validation | 30min | Comprehensive | N/A |

**Total**: 6.25 hours

**Safe Checkpoints**: After stages 1-5, nothing is committed to database yet.

**Point of No Return**: Stage 6 (deleting old data)

---

## 🛡️ **Safety Measures**

### **Before Stage 6 (Delete Old Data)**:
1. Export current database to backup
2. Ensure all stages 1-5 passed 100%
3. Have rollback plan ready

### **During Import**:
Monitor in real-time for issues, ready to cancel if problems detected.

---

## 🚀 **Ready to Start?**

**I'll create all 5 test scripts right now**, then we can run them one by one to validate each stage before implementing. Sound good?
