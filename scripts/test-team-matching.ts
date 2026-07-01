/**
 * STAGE 1 VALIDATION: Team Name Matching
 * 
 * Tests that team name variant mapping works correctly
 * for matching FBRef abbreviated names to canonical names.
 */

const TEAM_NAME_VARIANTS: Record<string, string[]> = {
  "Arsenal": ["Arsenal"],
  "Aston Villa": ["Aston Villa"],
  "Bournemouth": ["Bournemouth", "AFC Bournemouth"],
  "Brentford": ["Brentford"],
  "Brighton and Hove Albion": ["Brighton", "Brighton & Hove Albion", "Brighton and Hove Albion"],
  "Burnley": ["Burnley"],
  "Chelsea": ["Chelsea"],
  "Crystal Palace": ["Crystal Palace"],
  "Everton": ["Everton"],
  "Fulham": ["Fulham"],
  "Leeds United": ["Leeds United"],
  "Liverpool": ["Liverpool"],
  "Manchester City": ["Manchester City", "Man City"],
  "Manchester United": ["Manchester United", "Man United", "Manchester Utd"],
  "Newcastle United": ["Newcastle United", "Newcastle Utd", "Newcastle"],
  "Nottingham Forest": ["Nottingham Forest", "Nott'ham Forest", "Nottingham"],
  "Sunderland": ["Sunderland"],
  "Tottenham Hotspur": ["Tottenham Hotspur", "Tottenham", "Spurs"],
  "West Ham United": ["West Ham United", "West Ham"],
  "Wolverhampton Wanderers": ["Wolverhampton Wanderers", "Wolves", "Wolverhampton"],
};

interface TestCase {
  canonical: string;
  fbrefShows: string;
  shouldMatch: boolean;
  description: string;
}

const testCases: TestCase[] = [
  // Critical cases from investigation
  { canonical: "Wolverhampton Wanderers", fbrefShows: "Wolves", shouldMatch: true, description: "Wolves abbreviation" },
  { canonical: "Wolverhampton Wanderers", fbrefShows: "Wolverhampton", shouldMatch: true, description: "Wolves first word" },
  { canonical: "Nottingham Forest", fbrefShows: "Nott'ham Forest", shouldMatch: true, description: "Forest with apostrophe" },
  { canonical: "Nottingham Forest", fbrefShows: "Nottingham", shouldMatch: true, description: "Forest short" },
  
  // Other common abbreviations
  { canonical: "Manchester United", fbrefShows: "Man United", shouldMatch: true, description: "Man United short" },
  { canonical: "Manchester United", fbrefShows: "Manchester Utd", shouldMatch: true, description: "Man United abbrev" },
  { canonical: "Manchester City", fbrefShows: "Man City", shouldMatch: true, description: "Man City short" },
  { canonical: "Newcastle United", fbrefShows: "Newcastle Utd", shouldMatch: true, description: "Newcastle abbrev" },
  { canonical: "Newcastle United", fbrefShows: "Newcastle", shouldMatch: true, description: "Newcastle short" },
  { canonical: "Tottenham Hotspur", fbrefShows: "Tottenham", shouldMatch: true, description: "Tottenham short" },
  { canonical: "Tottenham Hotspur", fbrefShows: "Spurs", shouldMatch: true, description: "Spurs nickname" },
  { canonical: "West Ham United", fbrefShows: "West Ham", shouldMatch: true, description: "West Ham short" },
  { canonical: "Brighton and Hove Albion", fbrefShows: "Brighton", shouldMatch: true, description: "Brighton short" },
  
  // Negative tests
  { canonical: "Arsenal", fbrefShows: "Liverpool", shouldMatch: false, description: "Wrong team" },
  { canonical: "Chelsea", fbrefShows: "Man United", shouldMatch: false, description: "Wrong team 2" },
  { canonical: "Wolverhampton Wanderers", fbrefShows: "West Ham", shouldMatch: false, description: "Wrong team 3" },
];

function testTeamMatching() {
  console.log("🧪 STAGE 1: Team Name Matching Validation\n");
  console.log("=".repeat(70));
  
  let passed = 0;
  let failed = 0;
  const failures: string[] = [];
  
  for (const test of testCases) {
    const variants = TEAM_NAME_VARIANTS[test.canonical] || [test.canonical];
    const matches = variants.some(variant => test.fbrefShows.includes(variant));
    
    const success = matches === test.shouldMatch;
    const icon = success ? "✅" : "❌";
    
    console.log(`${icon} ${test.description}`);
    console.log(`   Canonical: "${test.canonical}"`);
    console.log(`   FBRef shows: "${test.fbrefShows}"`);
    console.log(`   Expected: ${test.shouldMatch ? 'MATCH' : 'NO MATCH'}, Got: ${matches ? 'MATCH' : 'NO MATCH'}`);
    
    if (success) {
      passed++;
    } else {
      failed++;
      failures.push(test.description);
    }
    console.log();
  }
  
  console.log("=".repeat(70));
  console.log(`\n📊 Results: ${passed}/${testCases.length} tests passed`);
  
  if (failed > 0) {
    console.log(`\n❌ FAILED TESTS:`);
    failures.forEach(f => console.log(`   - ${f}`));
    console.log(`\n🛑 FIX REQUIRED - Do not proceed to Stage 2`);
    process.exit(1);
  } else {
    console.log(`\n✅✅✅ STAGE 1 VALIDATED ✅✅✅`);
    console.log(`\n➡️  Ready to proceed to Stage 2: Competition Scraping`);
  }
}

testTeamMatching();

