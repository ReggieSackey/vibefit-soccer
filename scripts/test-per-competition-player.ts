/**
 * TEST: Per-Competition Player Stats Architecture
 * 
 * Mirrors the team tactics per-competition approach for player stats
 * Tests on Bukayo Saka to validate complete data extraction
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

// Competition weights (same as team tactics)
const COMPETITION_WEIGHTS: Record<string, number> = {
  'Premier League': 1.0,
  'Champions Lg': 0.9,
  'Europa Lg': 0.8,
  'FA Cup': 0.6,
  'EFL Cup': 0.5,
  'Community Shield': 0.3,
};

// Map comp IDs to names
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
  totals: {
    minutes: number;
    games: number;
    goals: number;
    assists: number;
    yellowCards: number;
    redCards: number;
    xG: number;
    npxG: number;
    shots: number;
    shotsOnTarget: number;
    passes: number;
    passesCompleted: number;
    progressivePasses: number;
    keyPasses: number;
    tackles: number;
    interceptions: number;
    blocks: number;
    clearances: number;
    touches: number;
    dribbles: number;
    progressiveCarries: number;
    sca: number;
    gca: number;
  };
}

/**
 * Extract competition ID from row HTML
 */
function extractCompetitionId($: cheerio.CheerioAPI, $row: cheerio.Cheerio<any>): string | null {
  const compLink = $row.find('td[data-stat="comp_level"] a, th[data-stat="comp_level"] a');
  const href = compLink.attr('href');
  const match = href?.match(/\/comps\/(\d+)\//);
  return match ? match[1] : null;
}

/**
 * Scrape player stats with per-competition breakdown
 */
async function scrapePlayerStatsPerCompetition(fbrefId: string): Promise<{
  competitionBreakdown: CompetitionPlayerStats[];
  composite: any;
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

  // ========================================================================
  // TABLE 1: STANDARD STATS
  // ========================================================================
  console.log('   📊 Extracting standard stats...');

  $('table[id^="stats_standard_expanded"] tbody tr').each((_, row) => {
    const $row = $(row);
    const yearId = $row.find('[data-stat="year_id"]').text().trim();

    if (yearId.includes('2025-2026')) {
      const compId = extractCompetitionId($, $row);
      if (!compId) return;

      const compName = COMP_ID_MAP[compId] || `Competition ${compId}`;
      const weight = COMPETITION_WEIGHTS[compName] || 0.5;

      if (!competitionMap[compId]) {
        competitionMap[compId] = {
          competition: compName,
          competitionId: compId,
          weight,
          totals: {
            minutes: 0, games: 0, goals: 0, assists: 0,
            yellowCards: 0, redCards: 0, xG: 0, npxG: 0,
            shots: 0, shotsOnTarget: 0, passes: 0, passesCompleted: 0,
            progressivePasses: 0, keyPasses: 0, tackles: 0,
            interceptions: 0, blocks: 0, clearances: 0,
            touches: 0, dribbles: 0, progressiveCarries: 0,
            sca: 0, gca: 0,
          },
        };
      }

      const comp = competitionMap[compId];
      comp.totals.minutes = parseIntSafe($row.find('[data-stat="minutes"]').text().replace(/,/g, ''));
      comp.totals.games = parseIntSafe($row.find('[data-stat="games"]').text());
      comp.totals.goals = parseIntSafe($row.find('[data-stat="goals"]').text());
      comp.totals.assists = parseIntSafe($row.find('[data-stat="assists"]').text());
      comp.totals.yellowCards = parseIntSafe($row.find('[data-stat="cards_yellow"]').text());
      comp.totals.redCards = parseIntSafe($row.find('[data-stat="cards_red"]').text());
      comp.totals.xG = parseFloatSafe($row.find('[data-stat="xg"]').text());
      comp.totals.npxG = parseFloatSafe($row.find('[data-stat="npxg"]').text());
      comp.totals.progressiveCarries = parseIntSafe($row.find('[data-stat="progressive_carries"]').text());
      comp.totals.progressivePasses = parseIntSafe($row.find('[data-stat="progressive_passes"]').text());
    }
  });

  // ========================================================================
  // TABLE 2: SHOOTING STATS
  // ========================================================================
  console.log('   📊 Extracting shooting stats...');

  $('table[id^="stats_shooting_expanded"] tbody tr').each((_, row) => {
    const $row = $(row);
    const yearId = $row.find('[data-stat="year_id"]').text().trim();

    if (yearId.includes('2025-2026')) {
      const compId = extractCompetitionId($, $row);
      if (!compId || !competitionMap[compId]) return;

      const comp = competitionMap[compId];
      comp.totals.shots = parseIntSafe($row.find('[data-stat="shots"]').text());
      comp.totals.shotsOnTarget = parseIntSafe($row.find('[data-stat="shots_on_target"]').text());
    }
  });

  // ========================================================================
  // TABLE 3: PASSING STATS
  // ========================================================================
  console.log('   📊 Extracting passing stats...');

  $('table[id^="stats_passing_expanded"] tbody tr').each((_, row) => {
    const $row = $(row);
    const yearId = $row.find('[data-stat="year_id"]').text().trim();

    if (yearId.includes('2025-2026')) {
      const compId = extractCompetitionId($, $row);
      if (!compId || !competitionMap[compId]) return;

      const comp = competitionMap[compId];
      comp.totals.passes = parseIntSafe($row.find('[data-stat="passes"]').text());
      comp.totals.passesCompleted = parseIntSafe($row.find('[data-stat="passes_completed"]').text());
      comp.totals.progressivePasses = parseIntSafe($row.find('[data-stat="progressive_passes"]').text());
      comp.totals.keyPasses = parseIntSafe($row.find('[data-stat="assisted_shots"]').text());
    }
  });

  // ========================================================================
  // TABLE 4: DEFENSE STATS
  // ========================================================================
  console.log('   📊 Extracting defense stats...');

  $('table[id^="stats_defense_expanded"] tbody tr').each((_, row) => {
    const $row = $(row);
    const yearId = $row.find('[data-stat="year_id"]').text().trim();

    if (yearId.includes('2025-2026')) {
      const compId = extractCompetitionId($, $row);
      if (!compId || !competitionMap[compId]) return;

      const comp = competitionMap[compId];
      comp.totals.tackles = parseIntSafe($row.find('[data-stat="tackles"]').text());
      comp.totals.interceptions = parseIntSafe($row.find('[data-stat="interceptions"]').text());
      comp.totals.blocks = parseIntSafe($row.find('[data-stat="blocks"]').text());
      comp.totals.clearances = parseIntSafe($row.find('[data-stat="clearances"]').text());
    }
  });

  // ========================================================================
  // TABLE 5: POSSESSION STATS
  // ========================================================================
  console.log('   📊 Extracting possession stats...');

  $('table[id^="stats_possession_expanded"] tbody tr').each((_, row) => {
    const $row = $(row);
    const yearId = $row.find('[data-stat="year_id"]').text().trim();

    if (yearId.includes('2025-2026')) {
      const compId = extractCompetitionId($, $row);
      if (!compId || !competitionMap[compId]) return;

      const comp = competitionMap[compId];
      comp.totals.touches = parseIntSafe($row.find('[data-stat="touches"]').text());
      comp.totals.dribbles = parseIntSafe($row.find('[data-stat="take_ons_won"]').text());
    }
  });

  // ========================================================================
  // TABLE 6: GCA STATS
  // ========================================================================
  console.log('   📊 Extracting GCA stats...');

  $('table[id^="stats_gca_expanded"] tbody tr').each((_, row) => {
    const $row = $(row);
    const yearId = $row.find('[data-stat="year_id"]').text().trim();

    if (yearId.includes('2025-2026')) {
      const compId = extractCompetitionId($, $row);
      if (!compId || !competitionMap[compId]) return;

      const comp = competitionMap[compId];
      comp.totals.sca = parseIntSafe($row.find('[data-stat="sca"]').text());
      comp.totals.gca = parseIntSafe($row.find('[data-stat="gca"]').text());
    }
  });

  await delay(RATE_LIMITS.fbref);

  // ========================================================================
  // CALCULATE WEIGHTED COMPOSITE
  // ========================================================================
  console.log('   🧮 Calculating weighted composite...');

  const competitionBreakdown = Object.values(competitionMap);
  const composite: any = {};
  let totalWeightedMinutes = 0;

  // Calculate weighted sums
  for (const comp of competitionBreakdown) {
    const minuteWeight = comp.totals.minutes * comp.weight;
    totalWeightedMinutes += minuteWeight;

    for (const [key, value] of Object.entries(comp.totals)) {
      if (typeof value === 'number') {
        composite[key] = (composite[key] || 0) + (value * minuteWeight);
      }
    }
  }

  // Normalize by total weighted minutes
  for (const key in composite) {
    if (key !== 'minutes' && key !== 'games') {
      composite[key] = composite[key] / totalWeightedMinutes;
    }
  }

  // Total minutes is the actual sum (not weighted)
  composite.minutes = competitionBreakdown.reduce((sum, c) => sum + c.totals.minutes, 0);
  composite.games = competitionBreakdown.reduce((sum, c) => sum + c.totals.games, 0);

  return {
    competitionBreakdown,
    composite,
    totalMinutes: composite.minutes,
  };
}

/**
 * Calculate per90 stats from composite
 */
function calculatePer90FromComposite(composite: any, totalMinutes: number) {
  const mins90 = totalMinutes / 90;
  if (mins90 === 0) return {};

  const per90: any = {};
  
  for (const [key, value] of Object.entries(composite)) {
    if (typeof value === 'number' && key !== 'minutes' && key !== 'games') {
      per90[key] = (value as number) / mins90;
    }
  }

  return per90;
}

/**
 * Main test function
 */
async function testSakaPerCompetition() {
  const startTime = Date.now();

  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🧪 TEST: Per-Competition Player Stats (Bukayo Saka)');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');

  try {
    // Get Saka
    const players: any[] = await client.query(api.players.list);
    const saka = players.find((p: any) => p.name === 'Bukayo Saka');

    if (!saka) {
      throw new Error('Bukayo Saka not found!');
    }

    console.log(`✅ Player: ${saka.name} (${saka._id})`);

    const fbrefExternal = saka.external?.find((e: any) => e.source === 'fbref');
    const fbrefId = fbrefExternal.externalId;
    console.log(`✅ FBRef ID: ${fbrefId}`);
    console.log('');

    // Scrape per-competition stats
    const result = await scrapePlayerStatsPerCompetition(fbrefId);

    console.log('');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  📊 PER-COMPETITION BREAKDOWN');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');

    for (const comp of result.competitionBreakdown) {
      console.log(`🏆 ${comp.competition} (Weight: ${comp.weight})`);
      console.log(`   Minutes: ${comp.totals.minutes}`);
      console.log(`   Games: ${comp.totals.games}`);
      console.log(`   Goals: ${comp.totals.goals}`);
      console.log(`   Assists: ${comp.totals.assists}`);
      console.log(`   xG: ${comp.totals.xG.toFixed(2)}`);
      console.log(`   Passes: ${comp.totals.passes}`);
      console.log(`   Progressive Passes: ${comp.totals.progressivePasses}`);
      console.log(`   Dribbles: ${comp.totals.dribbles}`);
      console.log(`   Touches: ${comp.totals.touches}`);
      console.log(`   SCA: ${comp.totals.sca}`);
      console.log('');
    }

    console.log('═══════════════════════════════════════════════════════════');
    console.log('  🎯 WEIGHTED COMPOSITE');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');
    console.log(`Total Minutes: ${result.composite.minutes} (sum of all comps)`);
    console.log(`Total Games: ${result.composite.games}`);
    console.log(`Goals (composite): ${result.composite.goals.toFixed(2)}`);
    console.log(`Assists (composite): ${result.composite.assists.toFixed(2)}`);
    console.log(`xG (composite): ${result.composite.xG.toFixed(2)}`);
    console.log(`Passes (composite): ${result.composite.passes.toFixed(2)}`);
    console.log(`Progressive Passes (composite): ${result.composite.progressivePasses.toFixed(2)}`);
    console.log(`Dribbles (composite): ${result.composite.dribbles.toFixed(2)}`);
    console.log(`Touches (composite): ${result.composite.touches.toFixed(2)}`);
    console.log(`SCA (composite): ${result.composite.sca.toFixed(2)}`);
    console.log('');

    // Calculate per90
    const per90 = calculatePer90FromComposite(result.composite, result.totalMinutes);

    console.log('═══════════════════════════════════════════════════════════');
    console.log('  📈 PER90 STATS (from composite)');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');
    console.log(`Goals per90: ${per90.goals.toFixed(2)}`);
    console.log(`Assists per90: ${per90.assists.toFixed(2)}`);
    console.log(`xG per90: ${per90.xG.toFixed(2)}`);
    console.log(`Passes per90: ${per90.passes.toFixed(2)}`);
    console.log(`Progressive Passes per90: ${per90.progressivePasses.toFixed(2)}`);
    console.log(`Dribbles per90: ${per90.dribbles.toFixed(2)}`);
    console.log(`Touches per90: ${per90.touches.toFixed(2)}`);
    console.log(`SCA per90: ${per90.sca.toFixed(2)}`);
    console.log('');

    // Validate
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  ✅ VALIDATION');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');

    const errors: string[] = [];

    if (result.competitionBreakdown.length === 0) {
      errors.push('No competitions found!');
    } else {
      console.log(`✅ Competitions extracted: ${result.competitionBreakdown.length}`);
    }

    if (result.totalMinutes === 0) {
      errors.push('Total minutes is 0!');
    } else {
      console.log(`✅ Total minutes: ${result.totalMinutes}`);
    }

    if (result.composite.progressivePasses === 0) {
      errors.push('Progressive passes is 0 (should be non-zero for Saka)');
    } else {
      console.log(`✅ Progressive passes (composite): ${result.composite.progressivePasses.toFixed(2)}`);
    }

    if (result.composite.dribbles === 0) {
      errors.push('Dribbles is 0 (should be non-zero for Saka)');
    } else {
      console.log(`✅ Dribbles (composite): ${result.composite.dribbles.toFixed(2)}`);
    }

    if (per90.passes === 0) {
      errors.push('Passes per90 is 0!');
    } else {
      console.log(`✅ Passes per90: ${per90.passes.toFixed(2)}`);
    }

    if (per90.dribbles === 0) {
      errors.push('Dribbles per90 is 0!');
    } else {
      console.log(`✅ Dribbles per90: ${per90.dribbles.toFixed(2)}`);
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

testSakaPerCompetition()
  .then((success) => {
    process.exit(success ? 0 : 1);
  })
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });

