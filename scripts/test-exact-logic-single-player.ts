/**
 * TEST: Exact Script 6 Logic on Single Player
 * Uses IDENTICAL code from import-6-profiles-complete.ts
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import {
  logWithTime,
  formatDuration,
  delay,
  RATE_LIMITS,
} from './import-utils';
import * as cheerio from 'cheerio';
import axios from 'axios';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

// EXACT SAME constants as import-6-profiles-complete.ts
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
  stats: Record<string, number>;
}

interface CompletePlayerStats {
  competitionBreakdown: CompetitionPlayerStats[];
  composite: Record<string, number>;
  totalMinutes: number;
  totalGames: number;
}

// EXACT SAME helper functions
function extractCompetitionId($: cheerio.CheerioAPI, $row: cheerio.Cheerio<any>): string | null {
  const compLink = $row.find('td[data-stat="comp_level"] a, th[data-stat="comp_level"] a');
  const href = compLink.attr('href');
  const match = href?.match(/\/comps\/(\d+)\//);
  return match ? match[1] : null;
}

function extractAllStatsFromRow($: cheerio.CheerioAPI, $row: cheerio.Cheerio<any>): Record<string, number> {
  const stats: Record<string, number> = {};

  $row.find('[data-stat]').each((_, cell) => {
    const $cell = $(cell);
    const statName = $cell.attr('data-stat');
    const value = $cell.text().trim();

    if (statName && value && value !== '') {
      const cleaned = value.replace(/,/g, '');
      const num = parseFloat(cleaned);
      
      if (!isNaN(num)) {
        stats[statName] = num;
      }
    }
  });

  return stats;
}

// EXACT SAME scraping function
async function scrapeCompletePlayerStats(
  fbrefId: string
): Promise<CompletePlayerStats | null> {
  const url = `https://fbref.com/en/players/${fbrefId}/all_comps/`;

  try {
    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
      },
      timeout: 60000,
    });

    const html = response.data;
    const $ = cheerio.load(html);

    const competitionMap: Record<string, CompetitionPlayerStats> = {};

    const TABLES = [
      'stats_standard_expanded',
      'stats_shooting_expanded',
      'stats_passing_expanded',
      'stats_passing_types_expanded',
      'stats_defense_expanded',
      'stats_possession_expanded',
      'stats_gca_expanded',
    ];

    for (const tableId of TABLES) {
      $(`table[id^="${tableId}"] tbody tr`).each((_, row) => {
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
              stats: {},
            };
          }

          const rowStats = extractAllStatsFromRow($, $row);
          Object.assign(competitionMap[compId].stats, rowStats);
        }
      });
    }

    await delay(RATE_LIMITS.fbref);

    const competitionBreakdown = Object.values(competitionMap);
    const composite: Record<string, number> = {};
    const weights: Record<string, number> = {};

    // Exclude metadata from composite
    const EXCLUDE_FROM_COMPOSITE = [
      'minutes', 'games', 'games_starts',
      'age', 'country',
    ];

    for (const comp of competitionBreakdown) {
      const minutes = comp.stats.minutes || 0;
      const minuteWeight = minutes * comp.weight;

      for (const [statName, statValue] of Object.entries(comp.stats)) {
        if (typeof statValue === 'number' && !EXCLUDE_FROM_COMPOSITE.includes(statName)) {
          composite[statName] = (composite[statName] || 0) + (statValue * minuteWeight);
          weights[statName] = (weights[statName] || 0) + minuteWeight;
        }
      }
    }

    for (const statName in composite) {
      if (weights[statName] > 0) {
        composite[statName] = composite[statName] / weights[statName];
      }
    }

    composite.minutes = competitionBreakdown.reduce((sum, c) => sum + (c.stats.minutes || 0), 0);
    composite.games = competitionBreakdown.reduce((sum, c) => sum + (c.stats.games || 0), 0);
    composite.games_starts = competitionBreakdown.reduce((sum, c) => sum + (c.stats.games_starts || 0), 0);

    return {
      competitionBreakdown,
      composite,
      totalMinutes: composite.minutes,
      totalGames: composite.games,
    };
  } catch (error: any) {
    console.log(`⚠️  Failed to scrape: ${error.message}`);
    await delay(RATE_LIMITS.fbref);
    return null;
  }
}

// Test on Saka
async function test() {
  const startTime = Date.now();

  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🧪 TEST: Exact Script 6 Logic on Bukayo Saka');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');

  const season = await client.query(api.seasons.getByYearComp, {
    year: '2025/2026',
    comp: 'Premier League',
  });

  const teams: any[] = await client.query(api.teams.list);
  const arsenal = teams.find((t: any) => t.name === 'Arsenal');

  const players: any[] = await client.query(api.players.list);
  const saka = players.find((p: any) => p.name === 'Bukayo Saka');

  console.log(`✅ Player: ${saka.name}`);
  const fbrefId = saka.external?.find((e: any) => e.source === 'fbref')?.externalId;
  console.log(`✅ FBRef ID: ${fbrefId}`);
  console.log('');

  // Scrape using EXACT logic
  const result = await scrapeCompletePlayerStats(fbrefId);

  if (!result) {
    console.error('❌ Scraping failed!');
    process.exit(1);
  }

  console.log('📊 RESULTS:');
  console.log(`   Competitions: ${result.competitionBreakdown.length}`);
  console.log(`   Total Minutes: ${result.totalMinutes}`);
  console.log(`   Total stats in composite: ${Object.keys(result.composite).length}`);
  console.log('');

  console.log('Per-Competition:');
  for (const comp of result.competitionBreakdown) {
    console.log(`   ${comp.competition}: ${comp.stats.minutes}min, ${Object.keys(comp.stats).length} stats`);
  }
  console.log('');

  console.log('Key Composite Stats:');
  console.log(`   goals: ${result.composite.goals?.toFixed(2)}`);
  console.log(`   progressive_passes: ${result.composite.progressive_passes?.toFixed(2)}`);
  console.log(`   take_ons_won: ${result.composite.take_ons_won?.toFixed(2)}`);
  console.log(`   touches: ${result.composite.touches?.toFixed(2)}`);
  console.log(`   xg: ${result.composite.xg?.toFixed(2)}`);
  console.log('');

  // Create profile
  const mins90 = result.totalMinutes / 90;
  const per90: Record<string, number> = {};
  
  const EXCLUDE_FROM_PER90 = [
    'minutes', 'games', 'games_starts',
    'age', 'country',
  ];
  
  if (mins90 > 0) {
    for (const [key, value] of Object.entries(result.composite)) {
      if (typeof value === 'number' && !EXCLUDE_FROM_PER90.includes(key)) {
        per90[key] = value / mins90;
      }
    }
  }

  const profileId = await client.mutation(api.profiles.create, {
    playerId: saka._id,
    seasonId: season._id,
    teamId: arsenal._id,
    metrics: {
      totals: {
        minutes: result.composite.minutes || 0,
        appearances: result.composite.games || 0,
        goals: result.composite.goals || 0,
        assists: result.composite.assists || 0,
        additional: {
          ...result.composite,
          _meta: {
            competitionBreakdown: result.competitionBreakdown,
            dataQuality: {
              totalCompetitions: result.competitionBreakdown.length,
              totalMinutes: result.totalMinutes,
              primaryCompetition: result.competitionBreakdown.sort((a, b) => 
                (b.stats.minutes || 0) - (a.stats.minutes || 0)
              )[0]?.competition,
            },
          },
        },
      },
      per90: {
        goals: per90.goals || 0,
        assists: per90.assists || 0,
        additional: per90,
      },
    },
  });

  console.log(`✅ Profile created: ${profileId}`);
  console.log('');

  const duration = (Date.now() - startTime) / 1000;
  console.log(`Runtime: ${Math.floor(duration)}s`);
  console.log('');
  console.log('✅ TEST COMPLETE - Ready for full import!');
  console.log('');
}

test().catch(console.error);
