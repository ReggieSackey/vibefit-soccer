/**
 * SCRIPT 6: Import Player Profiles (COMPLETE STATS)
 * 
 * Purpose: Scrape COMPLETE player statistics with per-competition breakdown
 * Dependencies: Players (script 5)
 * Output: ~500 player profile records
 * Runtime: ~45-60 minutes
 * 
 * ARCHITECTURE:
 * - Extracts ALL stats from ALL 7 stat tables
 * - Per-competition breakdown (Premier League, Champions Lg, cups)
 * - Weighted composite calculations
 * - Stores 129+ stats per player
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import {
  logWithTime,
  formatDuration,
  delay,
  RATE_LIMITS,
  progressBar,
} from './import-utils';
import * as fs from 'fs';
import * as path from 'path';
import * as cheerio from 'cheerio';
import axios from 'axios';
import { config } from 'dotenv';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

// ============================================================================
// CONFIGURATION
// ============================================================================

const SEASON_NAME = '2025/2026';
const DRY_RUN = process.argv.includes('--dry-run');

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

// ============================================================================
// INTERFACES
// ============================================================================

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

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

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

// ============================================================================
// MAIN SCRAPING FUNCTION
// ============================================================================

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

    // All tables to process
    const TABLES = [
      'stats_standard_expanded',
      'stats_shooting_expanded',
      'stats_passing_expanded',
      'stats_passing_types_expanded',
      'stats_defense_expanded',
      'stats_possession_expanded',
      'stats_gca_expanded',
    ];

    // Extract from every table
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

    // Calculate weighted composite
    const competitionBreakdown = Object.values(competitionMap);
    const composite: Record<string, number> = {};
    const weights: Record<string, number> = {};

    // Stats to exclude from composite (metadata, not actual stats)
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
    console.log(`         ⚠️  Failed to scrape: ${error.message}`);
    await delay(RATE_LIMITS.fbref);
    return null;
  }
}

// ============================================================================
// PROFILE CREATION
// ============================================================================

async function createProfile(
  player: any,
  statsData: CompletePlayerStats,
  teamId: string,
  seasonId: string
): Promise<string | null> {
  const { composite, competitionBreakdown, totalMinutes } = statsData;

  if (DRY_RUN) {
    console.log('[DRY RUN] Would create profile with:');
    console.log(`  Minutes: ${totalMinutes}`);
    console.log(`  Competitions: ${competitionBreakdown.length}`);
    console.log(`  Total stats: ${Object.keys(composite).length}`);
    return null;
  }

  try {
    const profiles: any[] = await client.query(api.profiles.getByPlayer, {
      playerId: player._id,
    });

    const existing = profiles.find((p: any) => p.seasonId === seasonId);
    if (existing) {
      logWithTime(`Profile exists: ${existing._id}`);
      return existing._id;
    }

    // Calculate per90 from composite
    const mins90 = totalMinutes / 90;
    const per90: Record<string, number> = {};
    
    const EXCLUDE_FROM_PER90 = [
      'minutes', 'games', 'games_starts',
      'age', 'country',
    ];
    
    if (mins90 > 0) {
      for (const [key, value] of Object.entries(composite)) {
        if (typeof value === 'number' && !EXCLUDE_FROM_PER90.includes(key)) {
          per90[key] = value / mins90;
        }
      }
    }

    // Map stats to profile structure
    const profileId = await client.mutation(api.profiles.create, {
      playerId: player._id,
      seasonId,
      teamId,
      metrics: {
        totals: {
          minutes: composite.minutes || 0,
          appearances: composite.games || 0,
          goals: composite.goals || 0,
          assists: composite.assists || 0,
          ...composite, // ALL 129+ stats directly in totals
          _meta: {
            competitionBreakdown,
            dataQuality: {
              totalCompetitions: competitionBreakdown.length,
              totalMinutes,
              primaryCompetition: competitionBreakdown.sort((a, b) => 
                (b.stats.minutes || 0) - (a.stats.minutes || 0)
              )[0]?.competition,
            },
          },
        },
        per90: per90, // Store ALL per90 stats directly
      },
    });

    return profileId;
  } catch (error: any) {
    console.log(`         ❌ Failed to create profile: ${error.message}`);
    return null;
  }
}

// ============================================================================
// TEAM PROCESSING
// ============================================================================

async function importProfilesForTeam(
  team: any,
  seasonId: string
): Promise<number> {
  try {
    // Get squad list for this specific team
    const fbrefExternal = team.external?.find((e: any) => e.source === 'fbref');
    if (!fbrefExternal) {
      console.log('   ⚠️  No FBRef ID for team');
      return 0;
    }

    const fbrefTeamId = fbrefExternal.externalId;
    
    // Get players list from team page
    const teamUrl = `https://fbref.com/en/squads/${fbrefTeamId}/2025-2026/`;
    const response = await axios.get(teamUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
      },
      timeout: 60000,
    });

    const $ = cheerio.load(response.data);
    const playerFbrefIds: string[] = [];

    $('table[id^="stats_standard_9"] tbody tr').each((_, row) => {
      const $row = $(row);
      const playerLink = $row.find('th[data-stat="player"] a');
      const href = playerLink.attr('href');
      const match = href?.match(/\/players\/([a-f0-9]+)\//);
      if (match) {
        playerFbrefIds.push(match[1]);
      }
    });

    await delay(RATE_LIMITS.fbref);

    logWithTime(`Found ${playerFbrefIds.length} players on team page`);

    let created = 0;
    let skipped = 0;

    for (let i = 0; i < playerFbrefIds.length; i++) {
      const fbrefId = playerFbrefIds[i];

      console.log(`      [${i + 1}/${playerFbrefIds.length}] Player ${fbrefId}...`);

      const statsData = await scrapeCompletePlayerStats(fbrefId);

      if (!statsData) {
        console.log(`         ⚠️  Skipping (scrape failed)`);
        skipped++;
        continue;
      }

      if (statsData.totalMinutes === 0) {
        console.log(`         ⚠️  0 minutes across all competitions`);
      }

      // Find player in database by FBRef ID
      const allPlayers: any[] = await client.query(api.players.list);
      const player = allPlayers.find((p: any) => 
        p.external?.some((e: any) => e.source === 'fbref' && e.externalId === fbrefId)
      );

      if (!player) {
        console.log(`         ⚠️  Player not found in database`);
        skipped++;
        continue;
      }

      const profileId = await createProfile(player, statsData, team._id, seasonId);

      if (profileId) {
        created++;
        logWithTime(
          `✅ ${statsData.totalMinutes}min | ${Math.round(statsData.composite.goals || 0)}g | ${statsData.competitionBreakdown.length} comps | ${Object.keys(statsData.composite).length} stats`
        );
      }
    }

    console.log(`   📊 Created: ${created}, Skipped: ${skipped}`);
    return created;
  } catch (error: any) {
    console.error(`   ❌ Failed: ${error.message}`);
    return 0;
  }
}

// ============================================================================
// MAIN IMPORT FUNCTION
// ============================================================================

async function importProfiles() {
  const startTime = Date.now();
  const results = {
    created: 0,
    skipped: 0,
    failed: 0,
    teams: [] as Array<{ name: string; count: number }>,
  };

  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  📊 SCRIPT 6: IMPORT PLAYER PROFILES (COMPLETE STATS)');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');
  console.log(`Season: ${SEASON_NAME}`);
  console.log(`Mode: ${DRY_RUN ? 'DRY RUN' : 'LIVE'}`);
  console.log('');
  console.log('✨ NEW: Per-competition extraction with weighted composites');
  console.log('📊 Extracts 129+ stats per player from ALL competitions');
  console.log('');
  console.log('⚠️  This script takes 45-60 minutes due to rate limiting');
  console.log('');

  try {
    const season = await client.query(api.seasons.getByYearComp, {
      year: SEASON_NAME,
      comp: 'Premier League',
    });

    if (!season) {
      throw new Error(`Season ${SEASON_NAME} not found!`);
    }

    logWithTime(`Found season: ${season._id}`);

    const teams: any[] = await client.query(api.teams.list);

    if (teams.length === 0) {
      throw new Error('No teams found!');
    }

    logWithTime(`Found ${teams.length} teams`);
    console.log('');

    let processed = 0;

    for (const team of teams) {
      processed++;

      console.log('');
      console.log(progressBar(processed, teams.length));
      console.log(`\n📊  ${team.name}`);
      console.log('─'.repeat(60));

      try {
        const count = await importProfilesForTeam(team, season._id);
        results.created += count;
        results.teams.push({ name: team.name, count });
      } catch (error: any) {
        console.error(`   ❌ Failed: ${error.message}`);
        results.failed++;
      }
    }

    const duration = (Date.now() - startTime) / 1000;
    console.log('');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  ✅ IMPORT COMPLETE!');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');
    console.log('📊 Summary:');
    console.log(`   - Teams processed: ${teams.length}`);
    console.log(`   - Profiles created: ${results.created}`);
    console.log(`   - Skipped: ${results.skipped}`);
    console.log(`   - Teams failed: ${results.failed}`);
    console.log(`   - Runtime: ${formatDuration(duration)}`);
    console.log('');

    if (!DRY_RUN && results.teams.length > 0) {
      console.log('Profiles per team:');
      results.teams.forEach((t) => {
        console.log(`   ✅ ${t.name}: ${t.count} profiles`);
      });
      console.log('');
    }

    const logDir = path.join(process.cwd(), 'logs');
    const logFile = path.join(logDir, 'import-6-profiles.log');
    fs.writeFileSync(
      logFile,
      JSON.stringify(
        {
          timestamp: new Date().toISOString(),
          results,
          duration,
          status: 'success',
        },
        null,
        2
      )
    );

    logWithTime(`Log written to: ${logFile}`);
    console.log('');

    return results;
  } catch (error: any) {
    console.error('');
    console.error('❌ ERROR:', error);
    console.error('');

    const logDir = path.join(process.cwd(), 'logs');
    const logFile = path.join(logDir, 'import-6-profiles.log');
    fs.writeFileSync(
      logFile,
      JSON.stringify(
        {
          timestamp: new Date().toISOString(),
          error: error instanceof Error ? error.message : String(error),
          duration: (Date.now() - startTime) / 1000,
          status: 'failed',
        },
        null,
        2
      )
    );

    throw error;
  }
}

// ============================================================================
// RUN
// ============================================================================

importProfiles()
  .then((results) => {
    if (results && results.created > 0 && !DRY_RUN) {
      console.log('🎉 ALL IMPORTS COMPLETE!\n');
    }
    process.exit(0);
  })
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });

