/**
 * MASTER VALIDATION RUNNER
 * 
 * Runs all validation tests in sequence.
 * Stops at first failure.
 * 
 * Usage: npx tsx scripts/run-all-validations.ts
 */

import { execSync } from "child_process";

const TESTS = [
  {
    stage: 1,
    name: "Team Name Matching",
    script: "test-team-matching.ts",
    description: "Validates team name variants work correctly",
  },
  {
    stage: 2,
    name: "Per-Competition Scraping", 
    script: "test-competition-scraping.ts",
    description: "Validates scraping each competition separately",
    note: "⚠️  Will make real FBRef requests (~30 seconds)",
  },
  {
    stage: 3,
    name: "Statistical Inference Engine",
    script: "test-inference-engine.ts",
    description: "Validates ratio calculation and stat inference",
  },
  {
    stage: 4,
    name: "Weighted Composite Calculator",
    script: "test-composite-calculator.ts",
    description: "Validates composite merging with proper weights",
  },
  {
    stage: 5,
    name: "Full Pipeline Integration",
    script: "test-full-tactical-pipeline.ts",
    description: "End-to-end test with real Arsenal data",
    note: "⚠️  Will make ~15 FBRef requests (~2 minutes)",
  },
];

function runTest(test: typeof TESTS[0]): boolean {
  console.log("\n" + "=".repeat(80));
  console.log(`🧪 STAGE ${test.stage}: ${test.name}`);
  console.log("=".repeat(80));
  console.log(`📝 ${test.description}`);
  
  if (test.note) {
    console.log(`${test.note}`);
  }
  
  console.log("\nRunning...\n");
  
  try {
    execSync(`npx tsx scripts/${test.script}`, {
      stdio: 'inherit',
      cwd: process.cwd(),
    });
    
    console.log(`\n✅ Stage ${test.stage} PASSED`);
    return true;
  } catch (error) {
    console.log(`\n❌ Stage ${test.stage} FAILED`);
    console.log(`\n🛑 STOPPING - Fix ${test.script} before proceeding`);
    return false;
  }
}

async function main() {
  console.log("\n" + "█".repeat(80));
  console.log("🚀 VALIDATION TEST SUITE - Option B Full Implementation");
  console.log("█".repeat(80));
  console.log("\nThis will validate each stage of the new architecture:");
  console.log("1. Team matching");
  console.log("2. Per-competition scraping");
  console.log("3. Statistical inference");
  console.log("4. Weighted composites");
  console.log("5. Full integration");
  console.log("\n⏱️  Total time: ~3 minutes (includes FBRef requests)");
  console.log("\n" + "─".repeat(80));
  
  let allPassed = true;
  
  for (const test of TESTS) {
    const passed = runTest(test);
    
    if (!passed) {
      allPassed = false;
      break;
    }
    
    if (test.stage < TESTS.length) {
      console.log(`\n⏭️  Proceeding to Stage ${test.stage + 1}...`);
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
  
  console.log("\n" + "█".repeat(80));
  
  if (allPassed) {
    console.log("✅✅✅ ALL VALIDATIONS PASSED ✅✅✅");
    console.log("\n🎉 Architecture is sound! Ready for implementation.");
    console.log("\n📋 Next Steps:");
    console.log("   1. Review STAGED_IMPLEMENTATION_PLAN.md");
    console.log("   2. Implement each stage");
    console.log("   3. Backup database before Stage 6");
    console.log("   4. Run full import");
    console.log("\n✅ All tests passed - proceed with confidence!");
  } else {
    console.log("❌ VALIDATION SUITE FAILED");
    console.log("\n🔍 Review the failed stage output above");
    console.log("🔧 Fix the issue before proceeding");
    console.log("\n⚠️  Do NOT proceed to implementation until all stages pass");
    process.exit(1);
  }
  
  console.log("█".repeat(80) + "\n");
}

main().catch(console.error);

