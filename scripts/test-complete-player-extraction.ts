/**
 * TEST: COMPLETE Player Stats Extraction
 * 
 * Extracts EVERY SINGLE stat from ALL tables for a player
 * Per-competition breakdown with weighted composite
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import {
  logWithTime,
  parseFloatSafe,
  parseIntSafe,
  delay,
  RATE_LIMITS,
} from './import-utils';
import * as cheerio from 'cheerio';
import axios from 'axios';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

const COMPETITION_WEIGHTS: Record<string, number> = {
  'Premier League': 1.0,
  'Champions Lg': 0.9,
  'Europa Lg': 0.8,
  'FA Cup': 0.6,
  'EFL Cup': 0.5,
  'Community Shield': 0.3,
};

const COMP_ID_MAP: Record<string, string> = {
  '9': 'Premier League',
  '8': 'Champions Lg',
  '18': 'Europa Lg',
  '13': 'FA Cup',
  '690': 'EFL Cup',
  '528': 'Community Shield',
};

interface CompetitionPlayerStats {
  competition: string;
  competitionId: string;
  weight: number;
  stats: Record<string, number>; // Store ALL stats dynamically
}

/**
 * Extract competition ID from row
 */
function extractCompetitionId($: cheerio.CheerioAPI, $row: cheerio.Cheerio<any>): string | null {
  const compLink = $row.find('td[data-stat="comp_level"] a, th[data-stat="comp_level"] a');
  const href = compLink.attr('href');
  const match = href?.match(/\/comps\/(\d+)\//);
  return match ? match[1] : null;
}

/**
 * Extract ALL stats from a row dynamically
 */
function extractAllStatsFromRow($: cheerio.CheerioAPI, $row: cheerio.Cheerio<any>): Record<string, number> {
  const stats: Record<string, number> = {};

  $row.find('[data-stat]').each((_, cell) => {
    const $cell = $(cell);
    const statName = $cell.attr('data-stat');
    const value = $cell.text().trim();

    if (statName && value && value !== '') {
      // Try to parse as number
      const cleaned = value.replace(/,/g, ''); // Remove commas
      const num = parseFloat(cleaned);
      
      if (!isNaN(num)) {
        stats[statName] = num;
      }
    }
  });

  return stats;
}

/**
 * Scrape ALL player stats with per-competition breakdown
 */
async function scrapeCompletePlayerStats(fbrefId: string): Promise<{
  competitionBreakdown: CompetitionPlayerStats[];
  composite: Record<string, number>;
  totalMinutes: number;
}> {
  const url = `https://fbref.com/en/players/${fbrefId}/all_comps/`;

  console.log(`   📥 Scraping: ${url}`);

  const response = await axios.get(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    },
    timeout: 60000,
  });

  const html = response.data;
  const $ = cheerio.load(html);

  // Store per-competition stats
  const competitionMap: Record<string, CompetitionPlayerStats> = {};

  // List of all stat tables to process
  const TABLES = [
    'stats_standard_expanded',
    'stats_shooting_expanded',
    'stats_passing_expanded',
    'stats_passing_types_expanded',
    'stats_defense_expanded',
    'stats_possession_expanded',
    'stats_gca_expanded',
  ];

  // ========================================================================
  // EXTRACT FROM EVERY TABLE
  // ========================================================================
  
  for (const tableId of TABLES) {
    console.log(`   📊 Processing ${tableId}...`);

    $(`table[id^="${tableId}"] tbody tr`).each((_, row) => {
      const $row = $(row);
      const yearId = $row.find('[data-stat="year_id"]').text().trim();

      if (yearId.includes('2025-2026')) {
        const compId = extractCompetitionId($, $row);
        if (!compId) return;

        const compName = COMP_ID_MAP[compId] || `Competition ${compId}`;
        const weight = COMPETITION_WEIGHTS[compName] || 0.5;

        // Initialize competition entry if needed
        if (!competitionMap[compId]) {
          competitionMap[compId] = {
            competition: compName,
            competitionId: compId,
            weight,
            stats: {},
          };
        }

        // Extract ALL stats from this row
        const rowStats = extractAllStatsFromRow($, $row);

        // Merge into competition stats (later tables override earlier if conflict)
        Object.assign(competitionMap[compId].stats, rowStats);
      }
    });
  }

  await delay(RATE_LIMITS.fbref);

  // ========================================================================
  // CALCULATE WEIGHTED COMPOSITE
  // ========================================================================
  console.log('   🧮 Calculating weighted composite...');

  const competitionBreakdown = Object.values(competitionMap);
  const composite: Record<string, number> = {};
  const weights: Record<string, number> = {};

  // Calculate weighted sums for ALL stats
  for (const comp of competitionBreakdown) {
    const minutes = comp.stats.minutes || 0;
    const minuteWeight = minutes * comp.weight;

    for (const [statName, statValue] of Object.entries(comp.stats)) {
      if (typeof statValue === 'number') {
        // For most stats, weight by minutes
        if (statName !== 'minutes' && statName !== 'games') {
          composite[statName] = (composite[statName] || 0) + (statValue * minuteWeight);
          weights[statName] = (weights[statName] || 0) + minuteWeight;
        }
      }
    }
  }

  // Normalize by total weighted minutes
  for (const statName in composite) {
    if (weights[statName] > 0) {
      composite[statName] = composite[statName] / weights[statName];
    }
  }

  // Total minutes and games are simple sums (not weighted)
  composite.minutes = competitionBreakdown.reduce((sum, c) => sum + (c.stats.minutes || 0), 0);
  composite.games = competitionBreakdown.reduce((sum, c) => sum + (c.stats.games || 0), 0);

  return {
    competitionBreakdown,
    composite,
    totalMinutes: composite.minutes,
  };
}

/**
 * Main test function
 */
async function testCompleteExtraction() {
  const startTime = Date.now();

  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🧪 TEST: COMPLETE Player Stats Extraction');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');

  try {
    // Get Saka
    const players: any[] = await client.query(api.players.list);
    const saka = players.find((p: any) => p.name === 'Bukayo Saka');

    if (!saka) {
      throw new Error('Bukayo Saka not found!');
    }

    console.log(`✅ Player: ${saka.name}`);

    const fbrefExternal = saka.external?.find((e: any) => e.source === 'fbref');
    const fbrefId = fbrefExternal.externalId;
    console.log(`✅ FBRef ID: ${fbrefId}`);
    console.log('');

    // Scrape complete stats
    const result = await scrapeCompletePlayerStats(fbrefId);

    console.log('');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  📊 PER-COMPETITION BREAKDOWN');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');

    for (const comp of result.competitionBreakdown) {
      console.log(`🏆 ${comp.competition} (Weight: ${comp.weight})`);
      console.log(`   Stats extracted: ${Object.keys(comp.stats).length}`);
      console.log(`   Minutes: ${comp.stats.minutes || 0}`);
      console.log(`   Goals: ${comp.stats.goals || 0}`);
      console.log(`   Progressive Passes: ${comp.stats.progressive_passes || 0}`);
      console.log(`   Dribbles (take_ons_won): ${comp.stats.take_ons_won || 0}`);
      console.log(`   xG: ${(comp.stats.xg || 0).toFixed(2)}`);
      console.log('');
    }

    console.log('═══════════════════════════════════════════════════════════');
    console.log('  🎯 WEIGHTED COMPOSITE');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');
    console.log(`Total stats in composite: ${Object.keys(result.composite).length}`);
    console.log(`Total Minutes: ${result.composite.minutes}`);
    console.log(`Goals (composite): ${result.composite.goals?.toFixed(2) || 0}`);
    console.log(`Progressive Passes (composite): ${result.composite.progressive_passes?.toFixed(2) || 0}`);
    console.log(`Dribbles (composite): ${result.composite.take_ons_won?.toFixed(2) || 0}`);
    console.log(`Touches (composite): ${result.composite.touches?.toFixed(2) || 0}`);
    console.log('');

    // Show sample of ALL stats
    console.log('Sample of composite stats:');
    const sampleStats = [
      'goals', 'assists', 'xg', 'npxg', 'xg_assist',
      'shots', 'shots_on_target', 'average_shot_distance',
      'passes', 'passes_completed', 'progressive_passes', 'assisted_shots',
      'passes_into_final_third', 'passes_into_penalty_area',
      'tackles', 'tackles_won', 'interceptions', 'blocks',
      'touches', 'take_ons', 'take_ons_won', 'carries', 'progressive_carries',
      'sca', 'gca', 'sca_passes_live', 'sca_take_ons',
    ];

    for (const stat of sampleStats) {
      if (result.composite[stat] !== undefined) {
        console.log(`  ${stat}: ${result.composite[stat].toFixed(2)}`);
      }
    }

    console.log('');

    // Calculate per90 for ALL stats
    const mins90 = result.totalMinutes / 90;
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  📈 PER90 STATS (sample)');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');
    
    if (mins90 > 0) {
      for (const stat of ['goals', 'assists', 'progressive_passes', 'take_ons_won', 'touches']) {
        if (result.composite[stat] !== undefined) {
          const per90 = result.composite[stat] / mins90;
          console.log(`  ${stat}_per90: ${per90.toFixed(2)}`);
        }
      }
    }

    console.log('');

    // Validation
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  ✅ VALIDATION');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');

    const errors: string[] = [];

    if (result.competitionBreakdown.length < 2) {
      errors.push(`Expected at least 2 competitions, got ${result.competitionBreakdown.length}`);
    } else {
      console.log(`✅ Competitions: ${result.competitionBreakdown.length}`);
    }

    if (Object.keys(result.composite).length < 50) {
      errors.push(`Too few stats in composite: ${Object.keys(result.composite).length} (expected 100+)`);
    } else {
      console.log(`✅ Total stats extracted: ${Object.keys(result.composite).length}`);
    }

    if (result.composite.progressive_passes === 0) {
      errors.push('Progressive passes is 0');
    } else {
      console.log(`✅ Progressive passes: ${result.composite.progressive_passes.toFixed(2)}`);
    }

    if (result.composite.take_ons_won === 0) {
      errors.push('Dribbles (take_ons_won) is 0');
    } else {
      console.log(`✅ Dribbles: ${result.composite.take_ons_won.toFixed(2)}`);
    }

    // Check for advanced stats
    const advancedStats = [
      'xg_assist', 'passes_into_final_third', 'carries_progressive_distance',
      'tackles_won', 'sca_passes_live', 'average_shot_distance'
    ];
    
    let advancedFound = 0;
    for (const stat of advancedStats) {
      if (result.composite[stat] !== undefined) {
        advancedFound++;
      }
    }

    if (advancedFound < 3) {
      errors.push(`Only ${advancedFound}/6 advanced stats found - missing data!`);
    } else {
      console.log(`✅ Advanced stats found: ${advancedFound}/6`);
    }

    console.log('');

    if (errors.length > 0) {
      console.log('❌ VALIDATION FAILED:');
      errors.forEach(e => console.log(`   - ${e}`));
      console.log('');
      return false;
    }

    console.log('✅ ALL VALIDATIONS PASSED!');
    console.log('');

    const duration = (Date.now() - startTime) / 1000;
    console.log(`Runtime: ${Math.floor(duration)}s`);
    console.log('');

    return true;
  } catch (error) {
    console.error('');
    console.error('❌ ERROR:', error);
    console.error('');
    return false;
  }
}

testCompleteExtraction()
  .then((success) => {
    process.exit(success ? 0 : 1);
  })
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });

