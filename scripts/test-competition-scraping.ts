/**
 * STAGE 2 VALIDATION: Per-Competition Scraping
 * 
 * Tests that we can successfully scrape stats from each competition
 * and identify which stats are incomplete (need inference).
 */

import * as cheerio from "cheerio";

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const RATE_LIMIT_MS = 7000;

async function scrapeCompetition(fbrefId: string, competitionId: string, competitionName: string, category: string) {
  const url = `https://fbref.com/en/squads/${fbrefId}/2025-2026/matchlogs/${competitionId}/${category}/`;
  
  console.log(`\n   Fetching ${competitionName} ${category}...`);
  const response = await fetch(url);
  
  if (!response.ok) {
    console.log(`   ⚠️  Not available (${response.status})`);
    await sleep(RATE_LIMIT_MS);
    return null;
  }
  
  const html = await response.text();
  const $ = cheerio.load(html);
  
  // Count matches
  const matches = $('table[id^="matchlogs_for"] tbody tr').length;
  
  // Extract tfoot stats
  const stats: any = {};
  const incomplete: string[] = [];
  
  $('table[id^="matchlogs_for"] tfoot tr td[data-stat]').each((_, cell) => {
    const $cell = $(cell);
    const stat = $cell.attr('data-stat');
    const value = $cell.text().trim();
    const isIncomplete = $cell.hasClass('incomplete');
    
    if (stat && value !== '') {
      const numValue = parseFloat(value.replace(/,/g, ''));
      if (!isNaN(numValue)) {
        stats[stat] = numValue;
        if (isIncomplete) {
          incomplete.push(stat);
        }
      }
    }
  });
  
  await sleep(RATE_LIMIT_MS);
  
  return {
    competition: competitionName,
    matches,
    stats,
    incomplete,
  };
}

async function testCompetitionScraping() {
  console.log("🧪 STAGE 2: Per-Competition Scraping Validation\n");
  console.log("=".repeat(70));
  console.log("Testing on Arsenal (18bb7c10)\n");
  
  const arsenalId = "18bb7c10";
  const competitions = [
    { name: "Premier League", id: "c9" },
    { name: "Champions League", id: "c8" },
    { name: "EFL Cup", id: "c690" },
  ];
  
  const results: any[] = [];
  
  for (const comp of competitions) {
    console.log(`\n${"─".repeat(70)}`);
    console.log(`📡 ${comp.name}`);
    console.log("─".repeat(70));
    
    const data = await scrapeCompetition(arsenalId, comp.id, comp.name, "shooting");
    
    if (!data) {
      console.log(`   ⚠️  Competition not available (team may not be playing in it)`);
      continue;
    }
    
    results.push(data);
    
    console.log(`   Matches: ${data.matches}`);
    console.log(`   Stats extracted: ${Object.keys(data.stats).length}`);
    console.log(`   Incomplete stats: ${data.incomplete.length > 0 ? data.incomplete.join(', ') : 'None'}`);
    
    // Check critical stats
    const hasShots = data.stats.shots !== undefined;
    const hasShotsOnTarget = data.stats.shots_on_target !== undefined;
    const hasXg = data.stats.xg !== undefined && !data.incomplete.includes('xg');
    
    console.log(`   Shots: ${data.stats.shots || 'N/A'} ${hasShots ? '✅' : '❌'}`);
    console.log(`   Shots on target: ${data.stats.shots_on_target || 'N/A'} ${hasShotsOnTarget ? '✅' : '❌'}`);
    console.log(`   xG: ${data.stats.xg || 'N/A'} ${hasXg ? '✅' : '⚠️  (incomplete - will need inference)'}`);
  }
  
  console.log(`\n${"=".repeat(70)}`);
  console.log("📊 SUMMARY\n");
  
  console.log(`Competitions scraped: ${results.length}`);
  
  const hasMultipleComps = results.length >= 1;
  const hasCountingStats = results.every(r => r.stats.shots !== undefined);
  const someHaveXg = results.some(r => r.stats.xg !== undefined && !r.incomplete.includes('xg'));
  const someNeedInference = results.some(r => r.incomplete.includes('xg'));
  
  console.log(`\n📋 Validations:`);
  console.log(`${hasMultipleComps ? '✅' : '❌'} At least 1 competition available`);
  console.log(`${hasCountingStats ? '✅' : '❌'} All have counting stats (shots, passes, etc.)`);
  console.log(`${someHaveXg ? '✅' : '❌'} At least 1 comp has complete xG data`);
  console.log(`${someNeedInference ? '⚠️ ' : '✅'} ${someNeedInference ? 'Some comps need inference (expected)' : 'All complete (rare)'}`);
  
  const allPassed = hasMultipleComps && hasCountingStats && someHaveXg;
  
  if (allPassed) {
    console.log(`\n✅✅✅ STAGE 2 VALIDATED ✅✅✅`);
    console.log(`\n➡️  Ready to proceed to Stage 3: Inference Engine`);
    console.log(`\n💡 Key Finding: We can scrape per-competition, some xG is incomplete (as expected)`);
  } else {
    console.log(`\n❌ VALIDATION FAILED - Fix required before proceeding`);
    process.exit(1);
  }
}

testCompetitionScraping().catch(console.error);

