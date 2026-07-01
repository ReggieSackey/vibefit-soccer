/**
 * STAGE 3 VALIDATION: Statistical Inference Engine
 * 
 * Tests that we can calculate ratios from complete data
 * and use them to infer missing stats accurately.
 */

interface CompData {
  competition: string;
  matches: number;
  weight: number;
  counting: Record<string, number>;
  advanced: Record<string, number | undefined>;
}

function calculateInferenceRatios(competitionData: CompData[]): Record<string, number> {
  const ratios: any = {};
  
  // Only use competitions with complete data
  const complete = competitionData.filter(c => 
    c.advanced.xG !== undefined && c.advanced.sca !== undefined
  );
  
  console.log(`   Using ${complete.length}/${competitionData.length} competitions with complete data`);
  
  if (complete.length === 0) {
    console.log(`   ⚠️  No complete data for ratio calculation`);
    return ratios;
  }
  
  // Calculate xG per shot (weighted by matches)
  let totalShots = 0;
  let totalXg = 0;
  let totalWeight = 0;
  
  for (const comp of complete) {
    const w = comp.matches * comp.weight;
    totalShots += comp.counting.shots * w;
    totalXg += (comp.advanced.xG || 0) * w;
    totalWeight += w;
  }
  
  ratios.xG_per_shot = totalShots > 0 ? totalXg / totalShots : 0;
  
  // Calculate npxG per shot
  let totalNpxg = 0;
  for (const comp of complete) {
    const w = comp.matches * comp.weight;
    totalNpxg += (comp.advanced.npxG || 0) * w;
  }
  ratios.npxG_per_shot = totalShots > 0 ? totalNpxg / totalShots : 0;
  
  // Calculate SCA per touch+pass combo
  let totalTouches = 0;
  let totalSca = 0;
  for (const comp of complete) {
    const w = comp.matches * comp.weight;
    totalTouches += (comp.counting.touches || comp.counting.passes) * w;
    totalSca += (comp.advanced.sca || 0) * w;
  }
  ratios.sca_per_touch = totalTouches > 0 ? totalSca / totalTouches : 0;
  
  return ratios;
}

function inferMissingStats(competitionData: CompData[], ratios: Record<string, number>): CompData[] {
  return competitionData.map(comp => {
    const inferred = JSON.parse(JSON.stringify(comp)); // Deep clone
    const inferredList: string[] = [];
    
    // Infer xG if missing
    if (comp.advanced.xG === undefined && comp.counting.shots && ratios.xG_per_shot) {
      inferred.advanced.xG = comp.counting.shots * ratios.xG_per_shot;
      inferredList.push('xG');
    }
    
    // Infer npxG if missing
    if (comp.advanced.npxG === undefined && comp.counting.shots && ratios.npxG_per_shot) {
      inferred.advanced.npxG = comp.counting.shots * ratios.npxG_per_shot;
      inferredList.push('npxG');
    }
    
    // Infer SCA if missing
    if (comp.advanced.sca === undefined && (comp.counting.touches || comp.counting.passes) && ratios.sca_per_touch) {
      const base = comp.counting.touches || comp.counting.passes;
      inferred.advanced.sca = base * ratios.sca_per_touch;
      inferredList.push('sca');
    }
    
    if (inferredList.length > 0) {
      inferred.inferredStats = inferredList;
    }
    
    return inferred;
  });
}

async function testInferenceEngine() {
  console.log("🧪 STAGE 3: Statistical Inference Engine Validation\n");
  console.log("=".repeat(70));
  
  // Mock data based on actual Arsenal scraping
  const mockData: CompData[] = [
    {
      competition: "Premier League",
      matches: 7,
      weight: 1.0,
      counting: { shots: 143, passes: 4892, touches: 5892 },
      advanced: { xG: 16.2, npxG: 14.6, sca: 98 },
    },
    {
      competition: "Champions League", 
      matches: 2,
      weight: 0.8,
      counting: { shots: 38, passes: 1124, touches: 1389 },
      advanced: { xG: 4.2, npxG: 4.2, sca: 22 },
    },
    {
      competition: "EFL Cup",
      matches: 1,
      weight: 0.4,
      counting: { shots: 11, passes: 387, touches: 512 },
      advanced: { xG: undefined, npxG: undefined, sca: undefined },
    }
  ];
  
  console.log("📊 Input Data:\n");
  mockData.forEach(d => {
    console.log(`${d.competition}:`);
    console.log(`   Matches: ${d.matches}, Weight: ${d.weight}`);
    console.log(`   Shots: ${d.counting.shots}, xG: ${d.advanced.xG || 'MISSING'}`);
    console.log(`   Touches: ${d.counting.touches}, SCA: ${d.advanced.sca || 'MISSING'}`);
  });
  
  // Test 1: Calculate ratios
  console.log(`\n${"─".repeat(70)}`);
  console.log("📐 TEST 1: Calculate Inference Ratios\n");
  
  const ratios = calculateInferenceRatios(mockData);
  
  console.log(`Calculated ratios:`);
  console.log(`   xG per shot: ${ratios.xG_per_shot.toFixed(4)}`);
  console.log(`   npxG per shot: ${ratios.npxG_per_shot.toFixed(4)}`);
  console.log(`   SCA per touch: ${ratios.sca_per_touch.toFixed(6)}`);
  
  // Manual validation
  const totalShots = (143 * 7 * 1.0) + (38 * 2 * 0.8); // Weighted
  const totalXg = (16.2 * 7 * 1.0) + (4.2 * 2 * 0.8);
  const totalWeight = (7 * 1.0) + (2 * 0.8);
  const expectedRatio = totalXg / totalShots;
  
  console.log(`\n   Manual calculation: ${expectedRatio.toFixed(4)}`);
  
  const ratioDiff = Math.abs(ratios.xG_per_shot - expectedRatio);
  if (ratioDiff < 0.001) {
    console.log(`   ✅ Ratio calculation CORRECT`);
  } else {
    console.log(`   ❌ Ratio calculation WRONG (diff: ${ratioDiff})`);
    process.exit(1);
  }
  
  // Test 2: Infer missing stats
  console.log(`\n${"─".repeat(70)}`);
  console.log("🔮 TEST 2: Infer Missing Stats\n");
  
  const withInferred = inferMissingStats(mockData, ratios);
  
  const eflCup = withInferred.find(c => c.competition === "EFL Cup");
  
  if (!eflCup) {
    console.log("❌ EFL Cup data missing");
    process.exit(1);
  }
  
  console.log(`EFL Cup before inference:`);
  console.log(`   Shots: ${eflCup.counting.shots}`);
  console.log(`   xG: ${mockData[2].advanced.xG || 'MISSING'}`);
  
  console.log(`\nEFL Cup after inference:`);
  console.log(`   Shots: ${eflCup.counting.shots}`);
  console.log(`   xG: ${eflCup.advanced.xG?.toFixed(2)} (inferred)`);
  console.log(`   Inferred stats: ${eflCup.inferredStats?.join(', ') || 'None'}`);
  
  const expectedEflXg = 11 * expectedRatio;
  const actualEflXg = eflCup.advanced.xG || 0;
  const xgDiff = Math.abs(actualEflXg - expectedEflXg);
  
  console.log(`\n   Expected xG: ${expectedEflXg.toFixed(2)}`);
  console.log(`   Actual xG: ${actualEflXg.toFixed(2)}`);
  console.log(`   Difference: ${xgDiff.toFixed(4)}`);
  
  if (xgDiff < 0.1) {
    console.log(`   ✅ Inference CORRECT`);
  } else {
    console.log(`   ❌ Inference WRONG`);
    process.exit(1);
  }
  
  // Test 3: Verify complete data unchanged
  console.log(`\n${"─".repeat(70)}`);
  console.log("🔒 TEST 3: Complete Data Unchanged\n");
  
  const pl = withInferred.find(c => c.competition === "Premier League");
  const plOriginal = mockData[0];
  
  if (pl && pl.advanced.xG === plOriginal.advanced.xG) {
    console.log(`   ✅ Premier League xG unchanged: ${pl.advanced.xG}`);
  } else {
    console.log(`   ❌ Premier League xG altered! ${pl?.advanced.xG} vs ${plOriginal.advanced.xG}`);
    process.exit(1);
  }
  
  if (!pl?.inferredStats || pl.inferredStats.length === 0) {
    console.log(`   ✅ Premier League marked as complete (no inferred stats)`);
  } else {
    console.log(`   ❌ Premier League incorrectly marked as inferred`);
    process.exit(1);
  }
  
  // Final summary
  console.log(`\n${"=".repeat(70)}`);
  console.log("📊 VALIDATION SUMMARY\n");
  
  console.log("✅ Ratios calculated correctly from complete data");
  console.log("✅ Missing stats inferred accurately");
  console.log("✅ Complete data unchanged");
  console.log("✅ Inferred stats properly marked");
  
  console.log(`\n✅✅✅ STAGE 3 VALIDATED ✅✅✅`);
  console.log(`\n➡️  Ready to proceed to Stage 4: Composite Calculator`);
}

testInferenceEngine().catch(console.error);

