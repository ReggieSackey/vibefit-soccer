/**
 * STAGE 4 VALIDATION: Weighted Composite Calculator
 * 
 * Tests that we can merge per-competition data
 * with proper weighting to create accurate composites.
 */

interface CompData {
  competition: string;
  matches: number;
  weight: number;
  counting: Record<string, number>;
  advanced: Record<string, number | undefined>;
  inferredStats?: string[];
}

function createWeightedComposite(competitionData: CompData[]): {
  counting: Record<string, number>;
  advanced: Record<string, number>;
} {
  const counting: any = {};
  const advanced: any = {};
  const advancedWeights: any = {};
  
  console.log(`   Processing ${competitionData.length} competitions...\n`);
  
  for (const comp of competitionData) {
    const matchWeight = comp.matches * comp.weight;
    
    console.log(`   ${comp.competition}:`);
    console.log(`     Matches: ${comp.matches}, Weight: ${comp.weight}, Total: ${matchWeight}`);
    
    // Counting stats: Simple sum (they're already totals)
    for (const [stat, value] of Object.entries(comp.counting)) {
      counting[stat] = (counting[stat] || 0) + value;
    }
    
    // Advanced stats: Weighted average (they're rates/per-match values)
    for (const [stat, value] of Object.entries(comp.advanced)) {
      if (value !== undefined) {
        advanced[stat] = (advanced[stat] || 0) + (value * matchWeight);
        advancedWeights[stat] = (advancedWeights[stat] || 0) + matchWeight;
      }
    }
  }
  
  // Normalize advanced stats by total weight
  for (const stat in advanced) {
    if (advancedWeights[stat] > 0) {
      advanced[stat] = advanced[stat] / advancedWeights[stat];
    }
  }
  
  return { counting, advanced };
}

async function testCompositeCalculator() {
  console.log("🧪 STAGE 4: Weighted Composite Calculator Validation\n");
  console.log("=".repeat(70));
  
  // Test data (with inferred stats from Stage 3)
  const mockData: CompData[] = [
    {
      competition: "Premier League",
      matches: 7,
      weight: 1.0,
      counting: { shots: 143, passes: 4892 },
      advanced: { xG: 16.2, npxG: 14.6, sca: 98 },
      inferredStats: [],
    },
    {
      competition: "Champions League",
      matches: 2,
      weight: 0.8,
      counting: { shots: 38, passes: 1124 },
      advanced: { xG: 4.2, npxG: 4.2, sca: 22 },
      inferredStats: [],
    },
    {
      competition: "EFL Cup",
      matches: 1,
      weight: 0.4,
      counting: { shots: 11, passes: 387 },
      advanced: { xG: 1.24, npxG: 1.12, sca: 8 }, // These were inferred in Stage 3
      inferredStats: ['xG', 'npxG', 'sca'],
    }
  ];
  
  console.log("📊 Input Data (with inferred stats):\n");
  mockData.forEach(d => {
    console.log(`${d.competition}: ${d.matches} matches × ${d.weight} weight`);
    console.log(`   Shots: ${d.counting.shots}, xG: ${d.advanced.xG?.toFixed(2)} ${d.inferredStats?.includes('xG') ? '(inferred)' : ''}` );
  });
  
  // Create composite
  console.log(`\n${"─".repeat(70)}`);
  console.log("🧮 Calculating Weighted Composite...\n");
  
  const composite = createWeightedComposite(mockData);
  
  console.log("=== Composite Results ===\n");
  console.log(`Counting stats (simple sum):`);
  console.log(`   Total shots: ${composite.counting.shots}`);
  console.log(`   Total passes: ${composite.counting.passes}`);
  
  console.log(`\nAdvanced stats (weighted average):`);
  console.log(`   Composite xG: ${composite.advanced.xG.toFixed(2)}`);
  console.log(`   Composite npxG: ${composite.advanced.npxG.toFixed(2)}`);
  console.log(`   Composite SCA: ${composite.advanced.sca.toFixed(2)}`);
  
  // Manual validation
  console.log(`\n${"─".repeat(70)}`);
  console.log("✓ Manual Validation:\n");
  
  // Counting stats: Should be simple sum
  const expectedShots = 143 + 38 + 11; // 192
  console.log(`Expected total shots: ${expectedShots}`);
  console.log(`Actual total shots: ${composite.counting.shots}`);
  console.log(`${composite.counting.shots === expectedShots ? '✅' : '❌'} Counting stats correct`);
  
  // Advanced stats: Should be weighted average
  const totalWeight = (7 * 1.0) + (2 * 0.8) + (1 * 0.4); // 9.0
  const expectedXg = ((16.2 * 7 * 1.0) + (4.2 * 2 * 0.8) + (1.24 * 1 * 0.4)) / totalWeight;
  
  console.log(`\nExpected composite xG: ${expectedXg.toFixed(2)}`);
  console.log(`Actual composite xG: ${composite.advanced.xG.toFixed(2)}`);
  
  const xgDiff = Math.abs(composite.advanced.xG - expectedXg);
  console.log(`Difference: ${xgDiff.toFixed(4)}`);
  console.log(`${xgDiff < 0.1 ? '✅' : '❌'} Advanced stats weighted correctly`);
  
  // Final checks
  const allPassed = 
    composite.counting.shots === expectedShots &&
    xgDiff < 0.1 &&
    composite.advanced.xG > 0 &&
    composite.advanced.sca > 0;
  
  console.log(`\n${"=".repeat(70)}`);
  
  if (allPassed) {
    console.log("✅✅✅ STAGE 4 VALIDATED ✅✅✅");
    console.log("\n➡️  Ready to proceed to Stage 5: Full Integration");
    console.log("\n💡 Key Finding: Weighted composites work correctly, includes inferred data");
  } else {
    console.log("❌ VALIDATION FAILED - Fix composite calculator");
    process.exit(1);
  }
}

testCompositeCalculator();

