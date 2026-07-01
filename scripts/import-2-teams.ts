/**
 * SCRIPT 2: Import Teams
 * 
 * Purpose: Import all 20 Premier League teams with metadata
 * Dependencies: Seasons (script 1)
 * Output: 20 team records
 * Runtime: ~5-10 minutes (rate limited)
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { 
  logWithTime, 
  formatDuration, 
  delay, 
  RATE_LIMITS,
  normalizeTeamName,
  progressBar,
} from './import-utils';
import * as fs from 'fs';
import * as path from 'path';
import axios from 'axios';
import { config } from 'dotenv';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);
const FOOTBALL_DATA_API_KEY = process.env.FOOTBALL_DATA_API_KEY!;

// ============================================================================
// CONFIGURATION
// ============================================================================

const SEASON_NAME = '2025/2026';
const LEAGUE_NAME = 'Premier League';
const DRY_RUN = process.argv.includes('--dry-run');

/**
 * Premier League team mappings for 2025/26
 * Maps canonical name → external IDs
 */
const TEAM_MAPPINGS: Record<string, { fbrefId: string; footballDataId: number }> = {
  'Arsenal': { fbrefId: '18bb7c10', footballDataId: 57 },
  'Aston Villa': { fbrefId: '8602292d', footballDataId: 58 },
  'Bournemouth': { fbrefId: '4ba7cbea', footballDataId: 1044 },
  'Brentford': { fbrefId: 'cd051869', footballDataId: 402 },
  'Brighton': { fbrefId: 'd07537b9', footballDataId: 397 },
  'Burnley': { fbrefId: '943e8050', footballDataId: 328 },
  'Chelsea': { fbrefId: 'cff3d9bb', footballDataId: 61 },
  'Crystal Palace': { fbrefId: '47c64c55', footballDataId: 354 },
  'Everton': { fbrefId: 'd3fd31cc', footballDataId: 62 },
  'Fulham': { fbrefId: 'fd962109', footballDataId: 63 },
  'Leeds United': { fbrefId: '5bfb9659', footballDataId: 341 },
  'Liverpool': { fbrefId: '822bd0ba', footballDataId: 64 },
  'Manchester City': { fbrefId: 'b8fd03ef', footballDataId: 65 },
  'Manchester Utd': { fbrefId: '19538871', footballDataId: 66 },
  'Newcastle Utd': { fbrefId: 'b2b47a98', footballDataId: 67 },
  "Nott'ham Forest": { fbrefId: 'e4a775cb', footballDataId: 351 },
  'Sunderland': { fbrefId: '8ef52968', footballDataId: 71 },
  'Tottenham': { fbrefId: '361ca564', footballDataId: 73 },
  'West Ham': { fbrefId: '7c21e445', footballDataId: 563 },
  'Wolves': { fbrefId: '8cec06e1', footballDataId: 76 },
};

// ============================================================================
// INTERFACES
// ============================================================================

interface TeamData {
  canonicalName: string;
  shortName?: string;
  fbrefId: string;
  footballDataId: number;
  crestUrl?: string;
}

// ============================================================================
// MAIN FUNCTIONS
// ============================================================================

/**
 * Enrich team with football-data.org metadata
 */
async function enrichWithFootballData(
  canonicalName: string,
  footballDataId: number
): Promise<{ shortName?: string; crestUrl?: string }> {
  try {
    const response = await axios.get(
      `https://api.football-data.org/v4/teams/${footballDataId}`,
      {
        headers: { 'X-Auth-Token': FOOTBALL_DATA_API_KEY },
      }
    );

    const data = response.data;
    return {
      shortName: data.shortName || undefined,
      crestUrl: data.crest || undefined,
    };
  } catch (error) {
    console.log(`   ⚠️  Failed to fetch football-data for ${canonicalName}: ${error}`);
    return {};
  }
}

/**
 * Create or update a team
 */
async function importTeam(
  teamData: TeamData,
  seasonId: string
): Promise<string | null> {
  const { canonicalName, shortName, fbrefId, footballDataId, crestUrl } = teamData;

  if (DRY_RUN) {
    console.log('[DRY RUN] Would create/update team:');
    console.log(`  Name: ${canonicalName}`);
    console.log(`  Short: ${shortName || 'N/A'}`);
    console.log(`  Crest: ${crestUrl ? 'Yes' : 'No'}`);
    console.log(`  FBRef ID: ${fbrefId}`);
    console.log(`  Football-data ID: ${footballDataId}`);
    return null;
  }

  // Check if team already exists
  const existingTeams = await client.query(api.teams.list);
  const existing = existingTeams.find((t: any) => {
    const normalized = normalizeTeamName(t.name);
    return normalized === canonicalName;
  });

  if (existing) {
    logWithTime(`Team already exists: ${existing._id}`);
    return existing._id;
  }

  // Create team
  const teamId = await client.mutation(api.teams.create, {
    name: canonicalName,
    shortName: shortName || undefined,
    league: LEAGUE_NAME,
    country: 'England',
    logoUrl: crestUrl || undefined,
    managerId: undefined, // Will be set by Script 3
    external: [
      { source: 'football-data', externalId: footballDataId.toString() },
      { source: 'fbref', externalId: fbrefId },
    ],
  });

  return teamId;
}

/**
 * Main import function
 */
async function importTeams() {
  const startTime = Date.now();
  const results = {
    created: 0,
    existing: 0,
    failed: 0,
    teams: [] as Array<{ name: string; id: string | null }>,
  };

  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🏴 SCRIPT 2: IMPORT TEAMS');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');
  console.log(`Season: ${SEASON_NAME}`);
  console.log(`League: ${LEAGUE_NAME}`);
  console.log(`Teams: ${Object.keys(TEAM_MAPPINGS).length}`);
  console.log(`Mode: ${DRY_RUN ? 'DRY RUN' : 'LIVE'}`);
  console.log('');

  try {
    // Get season ID
    logWithTime('Fetching season...');
    const season = await client.query(api.seasons.getByYearComp, {
      year: SEASON_NAME,
      comp: LEAGUE_NAME,
    });

    if (!season) {
      throw new Error(`Season ${SEASON_NAME} not found! Run import-1-seasons.ts first.`);
    }

    logWithTime(`Found season: ${season._id}`);
    console.log('');

    // Process each team
    const teamEntries = Object.entries(TEAM_MAPPINGS);
    let processed = 0;

    for (const [canonicalName, mapping] of teamEntries) {
      processed++;
      
      console.log('');
      console.log(progressBar(processed, teamEntries.length));
      console.log(`\n🏴  ${canonicalName}`);
      console.log('─'.repeat(60));

      try {
        // Enrich with football-data.org
        logWithTime('Fetching football-data.org...');
        const enriched = await enrichWithFootballData(canonicalName, mapping.footballDataId);
        await delay(RATE_LIMITS.footballData);

        if (enriched.crestUrl) {
          logWithTime(`✅ Got crest URL`);
        }

        // Create/update team
        logWithTime('Creating team...');
        const teamId = await importTeam(
          {
            canonicalName,
            shortName: enriched.shortName,
            fbrefId: mapping.fbrefId,
            footballDataId: mapping.footballDataId,
            crestUrl: enriched.crestUrl,
          },
          season._id
        );

        if (teamId) {
          logWithTime(`✅ Team created: ${teamId}`);
          results.created++;
          results.teams.push({ name: canonicalName, id: teamId });
        } else if (DRY_RUN) {
          results.teams.push({ name: canonicalName, id: null });
        } else {
          results.existing++;
        }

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
    console.log(`   - Processed: ${Object.keys(TEAM_MAPPINGS).length} teams`);
    console.log(`   - Created: ${results.created}`);
    console.log(`   - Existing: ${results.existing}`);
    console.log(`   - Failed: ${results.failed}`);
    console.log(`   - Runtime: ${formatDuration(duration)}`);
    console.log('');

    if (!DRY_RUN) {
      console.log('Teams created:');
      results.teams.forEach(t => {
        console.log(`   ✅ ${t.name} (${t.id})`);
      });
      console.log('');
    }

    // Write log
    const logDir = path.join(process.cwd(), 'logs');
    const logFile = path.join(logDir, 'import-2-teams.log');
    fs.writeFileSync(logFile, JSON.stringify({
      timestamp: new Date().toISOString(),
      season: SEASON_NAME,
      results,
      duration,
      status: 'success',
    }, null, 2));

    logWithTime(`Log written to: ${logFile}`);
    console.log('');

    return results;

  } catch (error) {
    console.error('');
    console.error('❌ ERROR:', error);
    console.error('');

    // Write error log
    const logDir = path.join(process.cwd(), 'logs');
    const logFile = path.join(logDir, 'import-2-teams.log');
    fs.writeFileSync(logFile, JSON.stringify({
      timestamp: new Date().toISOString(),
      error: error instanceof Error ? error.message : String(error),
      duration: (Date.now() - startTime) / 1000,
      status: 'failed',
    }, null, 2));

    throw error;
  }
}

// ============================================================================
// RUN
// ============================================================================

importTeams()
  .then((results) => {
    if (results && results.created > 0 && !DRY_RUN) {
      console.log('🎯 Next step: Run import-3-managers.ts\n');
    }
    process.exit(0);
  })
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });

