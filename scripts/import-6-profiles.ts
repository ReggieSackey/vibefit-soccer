/**
 * SCRIPT 6: Import Player Profiles (Stats)
 * 
 * Purpose: Scrape and calculate detailed player statistics
 * Dependencies: Players (script 5)
 * Output: ~500 player profile records
 * Runtime: ~45-60 minutes
 * 
 * CRITICAL FIXES INCLUDED:
 * 1. progressive_passes field name (was passes_progressive) ✅
 * 2. Calculate missing per90 stats from totals ✅
 * 3. Team variant matching for multi-team players ✅
 * 4. Allow 0-minute players ✅
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import {
  logWithTime,
  formatDuration,
  delay,
  RATE_LIMITS,
  getTeamVariants,
  progressBar,
  parseFloatSafe,
  parseIntSafe,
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

// ============================================================================
// INTERFACES
// ============================================================================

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

interface CompletePlayerStats {
  competitionBreakdown: CompetitionPlayerStats[];
  composite: Record<string, number>;
  totalMinutes: number;
  totalGames: number;
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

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
// MAIN FUNCTIONS
// ============================================================================

/**
 * Scrape COMPLETE player stats with per-competition breakdown
 * Extracts ALL available stats from ALL tables
 */
async function scrapeCompletePlayerStats(
  fbrefId: string
): Promise<CompletePlayerStats | null> {
  const url = `https://fbref.com/en/players/${fbrefId}/all_comps/`;

  try {
    const response = await axios.get(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
      },
      timeout: 60000,
    });

    const html = response.data;
    const $ = cheerio.load(html);

    // Store per-competition stats
    const competitionMap: Record<string, CompetitionPlayerStats> = {};

    // List of ALL stat tables to process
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
    // EXTRACT ALL STATS FROM EVERY TABLE
    // ========================================================================

    for (const tableId of TABLES) {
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

          // Merge into competition stats (later tables can override)
          Object.assign(competitionMap[compId].stats, rowStats);
        }
      });
    }

    await delay(RATE_LIMITS.fbref);

    // ========================================================================
    // CALCULATE WEIGHTED COMPOSITE
    // ========================================================================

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
          if (statName !== 'minutes' && statName !== 'games' && statName !== 'games_starts') {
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

    // Total minutes and games are simple sums
    composite.minutes = competitionBreakdown.reduce((sum, c) => sum + (c.stats.minutes || 0), 0);
    composite.games = competitionBreakdown.reduce((sum, c) => sum + (c.stats.games || 0), 0);
    composite.games_starts = competitionBreakdown.reduce((sum, c) => sum + (c.stats.games_starts || 0), 0);

    return {
      competitionBreakdown,
      composite,
      totalMinutes: composite.minutes,
      totalGames: composite.games,
    };
  } catch (error) {
    console.log(`         ⚠️  Failed to scrape stats: ${error}`);
    await delay(RATE_LIMITS.fbref);
    return null;
  }
}

/**
 * Create profile for a player with complete stats
 */
async function createProfile(
      totals: {
        minutes: 0,
        appearances: 0,
        goals: 0,
        assists: 0,
        yellowCards: 0,
        redCards: 0,
        shots: 0,
        shotsOnTarget: 0,
        xG: 0,
        npxG: 0,
        passes: 0,
        passesCompleted: 0,
        progressivePasses: 0,
        keyPasses: 0,
        tackles: 0,
        interceptions: 0,
        blocks: 0,
        clearances: 0,
        touches: 0,
        dribbles: 0,
        progressiveCarries: 0,
        sca: 0,
        gca: 0,
      },
      per90: {
        goals: 0,
        assists: 0,
        shots: 0,
        shotsOnTarget: 0,
        xG: 0,
        passes: 0,
        passCompletion: 0,
        progressivePasses: 0,
        tackles: 0,
        interceptions: 0,
        touches: 0,
        dribbles: 0,
        sca: 0,
        gca: 0,
      },
    };

    // Get team variants for matching
    const teamVariants = getTeamVariants(canonicalTeamName);

    // ========================================================================
    // STANDARD STATS
    // ========================================================================
    $('table[id^="stats_standard_expanded"] tbody tr').each((_, row) => {
      const $row = $(row);
      const yearId = $row.find('[data-stat="year_id"]').text().trim();

      if (yearId.includes('2025-2026')) {
        const team = $row.find('[data-stat="team"] a').text().trim();

        // Match using team variants
        if (teamVariants.some((variant) => team.includes(variant))) {
          const minutesText = $row
            .find('[data-stat="minutes"]')
            .text()
            .trim()
            .replace(/,/g, '');
          stats.totals.minutes = parseIntSafe(minutesText);
          stats.totals.appearances =
            parseIntSafe($row.find('[data-stat="games"]').text()) || 0;
          stats.totals.goals =
            parseIntSafe($row.find('[data-stat="goals"]').text()) || 0;
          stats.totals.assists =
            parseIntSafe($row.find('[data-stat="assists"]').text()) || 0;
          stats.totals.yellowCards =
            parseIntSafe($row.find('[data-stat="cards_yellow"]').text()) || 0;
          stats.totals.redCards =
            parseIntSafe($row.find('[data-stat="cards_red"]').text()) || 0;
          stats.totals.xG =
            parseFloatSafe($row.find('[data-stat="xg"]').text()) || 0;
          stats.totals.npxG =
            parseFloatSafe($row.find('[data-stat="npxg"]').text()) || 0;

          // Per90 stats that ARE provided by FBRef
          stats.per90.goals =
            parseFloatSafe($row.find('[data-stat="goals_per90"]').text()) || 0;
          stats.per90.assists =
            parseFloatSafe($row.find('[data-stat="assists_per90"]').text()) ||
            0;
          stats.per90.xG =
            parseFloatSafe($row.find('[data-stat="xg_per90"]').text()) || 0;
        }
      }
    });

    // ========================================================================
    // SHOOTING STATS
    // ========================================================================
    $('table[id^="stats_shooting_expanded"] tbody tr').each((_, row) => {
      const $row = $(row);
      const yearId = $row.find('[data-stat="year_id"]').text().trim();

      if (yearId.includes('2025-2026')) {
        const team = $row.find('[data-stat="team"] a').text().trim();
        if (teamVariants.some((variant) => team.includes(variant))) {
          stats.totals.shots =
            parseIntSafe($row.find('[data-stat="shots"]').text()) || 0;
          stats.totals.shotsOnTarget =
            parseIntSafe($row.find('[data-stat="shots_on_target"]').text()) ||
            0;

          // Per90 stats that ARE provided by FBRef
          stats.per90.shots =
            parseFloatSafe($row.find('[data-stat="shots_per90"]').text()) || 0;
          stats.per90.shotsOnTarget =
            parseFloatSafe(
              $row.find('[data-stat="shots_on_target_per90"]').text()
            ) || 0;
        }
      }
    });

    // ========================================================================
    // PASSING STATS
    // ========================================================================
    $('table[id^="stats_passing_expanded"] tbody tr').each((_, row) => {
      const $row = $(row);
      const yearId = $row.find('[data-stat="year_id"]').text().trim();

      if (yearId.includes('2025-2026')) {
        const team = $row.find('[data-stat="team"] a').text().trim();
        if (teamVariants.some((variant) => team.includes(variant))) {
          stats.totals.passes =
            parseIntSafe($row.find('[data-stat="passes"]').text()) || 0;
          stats.totals.passesCompleted =
            parseIntSafe($row.find('[data-stat="passes_completed"]').text()) ||
            0;

          // CRITICAL FIX: Use progressive_passes (NOT passes_progressive)
          stats.totals.progressivePasses =
            parseIntSafe(
              $row.find('[data-stat="progressive_passes"]').text()
            ) || 0;

          stats.totals.keyPasses =
            parseIntSafe($row.find('[data-stat="assisted_shots"]').text()) || 0;

          // Pass completion percentage
          const passPct =
            parseFloatSafe($row.find('[data-stat="passes_pct"]').text()) || 0;
          stats.per90.passCompletion = passPct / 100;

          // Note: passes_per90 and passes_progressive_per90 don't exist in HTML
          // We'll calculate these later from totals
        }
      }
    });

    // ========================================================================
    // DEFENSE STATS
    // ========================================================================
    $('table[id^="stats_defense_expanded"] tbody tr').each((_, row) => {
      const $row = $(row);
      const yearId = $row.find('[data-stat="year_id"]').text().trim();

      if (yearId.includes('2025-2026')) {
        const team = $row.find('[data-stat="team"] a').text().trim();
        if (teamVariants.some((variant) => team.includes(variant))) {
          stats.totals.tackles =
            parseIntSafe($row.find('[data-stat="tackles"]').text()) || 0;
          stats.totals.interceptions =
            parseIntSafe($row.find('[data-stat="interceptions"]').text()) || 0;
          stats.totals.blocks =
            parseIntSafe($row.find('[data-stat="blocks"]').text()) || 0;
          stats.totals.clearances =
            parseIntSafe($row.find('[data-stat="clearances"]').text()) || 0;

          // Note: tackles_per90 and interceptions_per90 don't exist in HTML
          // We'll calculate these later from totals
        }
      }
    });

    // ========================================================================
    // POSSESSION STATS
    // ========================================================================
    $('table[id^="stats_possession_expanded"] tbody tr').each((_, row) => {
      const $row = $(row);
      const yearId = $row.find('[data-stat="year_id"]').text().trim();

      if (yearId.includes('2025-2026')) {
        const team = $row.find('[data-stat="team"] a').text().trim();
        if (teamVariants.some((variant) => team.includes(variant))) {
          stats.totals.touches =
            parseIntSafe($row.find('[data-stat="touches"]').text()) || 0;

          // Dribbles: use take_ons_won (this IS correct)
          stats.totals.dribbles =
            parseIntSafe($row.find('[data-stat="take_ons_won"]').text()) || 0;

          stats.totals.progressiveCarries =
            parseIntSafe(
              $row.find('[data-stat="progressive_carries"]').text()
            ) || 0;

          // Note: touches_per90 and take_ons_won_per90 don't exist in HTML
          // We'll calculate these later from totals
        }
      }
    });

    // ========================================================================
    // GCA STATS
    // ========================================================================
    $('table[id^="stats_gca_expanded"] tbody tr').each((_, row) => {
      const $row = $(row);
      const yearId = $row.find('[data-stat="year_id"]').text().trim();

      if (yearId.includes('2025-2026')) {
        const team = $row.find('[data-stat="team"] a').text().trim();
        if (teamVariants.some((variant) => team.includes(variant))) {
          stats.totals.sca =
            parseIntSafe($row.find('[data-stat="sca"]').text()) || 0;
          stats.totals.gca =
            parseIntSafe($row.find('[data-stat="gca"]').text()) || 0;

          // Per90 stats that ARE provided by FBRef
          stats.per90.sca =
            parseFloatSafe($row.find('[data-stat="sca_per90"]').text()) || 0;
          stats.per90.gca =
            parseFloatSafe($row.find('[data-stat="gca_per90"]').text()) || 0;
        }
      }
    });

    await delay(RATE_LIMITS.fbref);

    // ========================================================================
    // CALCULATE MISSING PER90 STATS
    // ========================================================================
    const mins90 = stats.totals.minutes / 90;

    if (mins90 > 0) {
      // Only calculate per90 if NOT already provided by FBRef
      // (goals_per90, assists_per90, xg_per90, shots_per90, sca_per90, gca_per90 are provided)

      // Calculate per90 for stats FBRef doesn't provide:
      if (stats.per90.passes === 0) {
        stats.per90.passes = stats.totals.passes / mins90;
      }

      if (stats.per90.progressivePasses === 0) {
        stats.per90.progressivePasses = stats.totals.progressivePasses / mins90;
      }

      if (stats.per90.tackles === 0) {
        stats.per90.tackles = stats.totals.tackles / mins90;
      }

      if (stats.per90.interceptions === 0) {
        stats.per90.interceptions = stats.totals.interceptions / mins90;
      }

      if (stats.per90.touches === 0) {
        stats.per90.touches = stats.totals.touches / mins90;
      }

      if (stats.per90.dribbles === 0) {
        stats.per90.dribbles = stats.totals.dribbles / mins90;
      }
    }

    return stats;
  } catch (error) {
    console.log(`         ⚠️  Failed to scrape stats: ${error}`);
    await delay(RATE_LIMITS.fbref);
    return null;
  }
}

/**
 * Create profile for a player
 */
async function createProfile(
  player: any,
  stats: PlayerStats,
  teamId: string,
  seasonId: string
): Promise<string | null> {
  if (DRY_RUN) {
    console.log('[DRY RUN] Would create profile with:');
    console.log(`  Minutes: ${stats.totals.minutes}`);
    console.log(`  Goals: ${stats.totals.goals}`);
    console.log(`  Assists: ${stats.totals.assists}`);
    console.log(`  xG: ${stats.totals.xG.toFixed(2)}`);
    console.log(`  Dribbles per90: ${stats.per90.dribbles.toFixed(2)}`);
    return null;
  }

  try {
    // Check if profile already exists
    const profiles: any[] = await client.query(api.profiles.listByPlayer, {
      playerId: player._id,
    });

    const existing = profiles.find((p: any) => p.seasonId === seasonId);

    if (existing) {
      logWithTime(`Profile already exists: ${existing._id}`);
      return existing._id;
    }

    // Create profile
    const profileId = await client.mutation(api.profiles.create, {
      playerId: player._id,
      seasonId,
      teamId,
      metrics: {
        totals: {
          minutes: stats.totals.minutes,
          appearances: stats.totals.appearances,
          goals: stats.totals.goals,
          assists: stats.totals.assists,
          additional: {
            yellowCards: stats.totals.yellowCards,
            redCards: stats.totals.redCards,
            shots: stats.totals.shots,
            shotsOnTarget: stats.totals.shotsOnTarget,
            xG: stats.totals.xG,
            npxG: stats.totals.npxG,
            passes: stats.totals.passes,
            passesCompleted: stats.totals.passesCompleted,
            progressivePasses: stats.totals.progressivePasses,
            keyPasses: stats.totals.keyPasses,
            tackles: stats.totals.tackles,
            interceptions: stats.totals.interceptions,
            blocks: stats.totals.blocks,
            clearances: stats.totals.clearances,
            touches: stats.totals.touches,
            dribbles: stats.totals.dribbles,
            progressiveCarries: stats.totals.progressiveCarries,
            sca: stats.totals.sca,
            gca: stats.totals.gca,
          },
        },
        per90: {
          goals: stats.per90.goals,
          assists: stats.per90.assists,
          additional: {
            shots: stats.per90.shots,
            shotsOnTarget: stats.per90.shotsOnTarget,
            xG: stats.per90.xG,
            passes: stats.per90.passes,
            passCompletion: stats.per90.passCompletion,
            progressivePasses: stats.per90.progressivePasses,
            tackles: stats.per90.tackles,
            interceptions: stats.per90.interceptions,
            touches: stats.per90.touches,
            dribbles: stats.per90.dribbles,
            sca: stats.per90.sca,
            gca: stats.per90.gca,
          },
        },
      },
    });

    return profileId;
  } catch (error) {
    console.log(`         ❌ Failed to create profile: ${error}`);
    return null;
  }
}

/**
 * Import profiles for all players on a team
 */
async function importProfilesForTeam(
  team: any,
  seasonId: string
): Promise<number> {
  try {
    // Get all players for this team
    const allPlayers: any[] = await client.query(api.players.list);

    // Filter to players with FBRef IDs
    const playersWithFBRef = allPlayers.filter((p: any) =>
      p.external?.some((e: any) => e.source === 'fbref')
    );

    logWithTime(`Found ${playersWithFBRef.length} players to process`);

    let created = 0;
    let skipped = 0;

    for (let i = 0; i < playersWithFBRef.length; i++) {
      const player = playersWithFBRef[i];
      const fbrefExternal = player.external.find(
        (e: any) => e.source === 'fbref'
      );
      const fbrefId = fbrefExternal.externalId;

      console.log(`      [${i + 1}/${playersWithFBRef.length}] ${player.name}...`);

      // Scrape stats
      const stats = await scrapeAdvancedPlayerStats(fbrefId, team.name);

      if (!stats) {
        console.log(`         ⚠️  Skipping (stats scrape failed)`);
        skipped++;
        continue;
      }

      // Allow 0-minute players
      if (stats.totals.minutes === 0) {
        console.log(`         ⚠️  0 minutes played`);
      }

      // Create profile
      const profileId = await createProfile(player, stats, team._id, seasonId);

      if (profileId) {
        created++;
        logWithTime(
          `✅ ${stats.totals.minutes}min | ${stats.totals.goals}g/${stats.totals.assists}a | xG:${stats.totals.xG.toFixed(2)}`
        );
      }
    }

    console.log(`   📊 Created: ${created}, Skipped: ${skipped}`);
    return created;
  } catch (error) {
    console.error(`   ❌ Failed: ${error}`);
    return 0;
  }
}

/**
 * Main import function
 */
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
  console.log('  📊 SCRIPT 6: IMPORT PLAYER PROFILES (STATS)');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');
  console.log(`Season: ${SEASON_NAME}`);
  console.log(`Mode: ${DRY_RUN ? 'DRY RUN' : 'LIVE'}`);
  console.log('');
  console.log('⚠️  This script takes 45-60 minutes due to rate limiting');
  console.log('');

  try {
    // Get season
    logWithTime('Fetching season...');
    const season = await client.query(api.seasons.getByYearComp, {
      year: SEASON_NAME,
      comp: 'Premier League',
    });

    if (!season) {
      throw new Error(
        `Season ${SEASON_NAME} not found! Run import-1-seasons.ts first.`
      );
    }

    logWithTime(`Found season: ${season._id}`);

    // Get all teams
    logWithTime('Fetching teams...');
    const teams: any[] = await client.query(api.teams.list);

    if (teams.length === 0) {
      throw new Error('No teams found! Run import-2-teams.ts first.');
    }

    logWithTime(`Found ${teams.length} teams`);
    console.log('');

    // Process each team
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
      } catch (error) {
        console.error(`   ❌ Failed: ${error}`);
        results.failed++;
      }
    }

    // Summary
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

    // Write log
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
  } catch (error) {
    console.error('');
    console.error('❌ ERROR:', error);
    console.error('');

    // Write error log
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
      console.log('Next steps:');
      console.log('  1. Validate data with validation scripts');
      console.log('  2. Test fit calculations');
      console.log('  3. Verify UI displays correctly\n');
    }
    process.exit(0);
  })
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });

