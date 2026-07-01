/**
 * SCRIPT 1: Import Seasons
 * 
 * Purpose: Create the 2025/2026 Premier League season
 * Dependencies: None
 * Output: 1 season record
 * Runtime: < 5 seconds
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { logWithTime, formatDuration } from './import-utils';
import * as fs from 'fs';
import * as path from 'path';
import { config } from 'dotenv';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

// ============================================================================
// CONFIGURATION
// ============================================================================

const SEASON_NAME = '2025/2026';
const LEAGUE_NAME = 'Premier League';
const DRY_RUN = process.argv.includes('--dry-run');

// ============================================================================
// MAIN FUNCTION
// ============================================================================

async function importSeasons() {
  const startTime = Date.now();
  
  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  📅 SCRIPT 1: IMPORT SEASONS');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');
  console.log(`Season: ${SEASON_NAME}`);
  console.log(`League: ${LEAGUE_NAME}`);
  console.log(`Mode: ${DRY_RUN ? 'DRY RUN' : 'LIVE'}`);
  console.log('');

  try {
    logWithTime('Checking if season already exists...');
    
    // Check if season exists
    const existingSeason = await client.query(api.seasons.getByYearComp, {
      year: SEASON_NAME,
      comp: LEAGUE_NAME,
    });

    if (existingSeason) {
      logWithTime(`⚠️  Season already exists (ID: ${existingSeason._id})`);
      
      if (!DRY_RUN) {
        console.log('');
        console.log('💡 To create fresh, delete existing season first or skip this script.');
        console.log('');
        console.log('✅ Import Complete (No changes)');
        console.log(`   - Existing season: ${existingSeason._id}`);
        console.log(`   - Runtime: ${formatDuration((Date.now() - startTime) / 1000)}`);
        console.log('');
        
        return existingSeason._id;
      } else {
        console.log('');
        console.log('[DRY RUN] Would skip creation (season exists)');
        console.log('');
        return existingSeason._id;
      }
    }

    logWithTime('Season does not exist, creating...');

    if (DRY_RUN) {
      console.log('');
      console.log('[DRY RUN] Would create:');
      console.log(`  - Season: ${SEASON_NAME}`);
      console.log(`  - League: ${LEAGUE_NAME}`);
      console.log(`  - Status: active`);
      console.log('');
      return null;
    }

    // Create season
    const seasonId = await client.mutation(api.seasons.create, {
      year: SEASON_NAME,
      comp: LEAGUE_NAME,
    });

    logWithTime(`✅ Created season: ${seasonId}`);

    // Summary
    const duration = (Date.now() - startTime) / 1000;
    console.log('');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  ✅ IMPORT COMPLETE!');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');
    console.log('📊 Summary:');
    console.log(`   - Season ID: ${seasonId}`);
    console.log(`   - Season: ${SEASON_NAME}`);
    console.log(`   - League: ${LEAGUE_NAME}`);
    console.log(`   - Runtime: ${formatDuration(duration)}`);
    console.log('');

    // Write to log file
    const logDir = path.join(process.cwd(), 'logs');
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }
    
    const logFile = path.join(logDir, 'import-1-seasons.log');
    fs.writeFileSync(logFile, JSON.stringify({
      timestamp: new Date().toISOString(),
      seasonId,
      seasonName: SEASON_NAME,
      leagueName: LEAGUE_NAME,
      duration,
      status: 'success',
    }, null, 2));

    logWithTime(`Log written to: ${logFile}`);
    console.log('');

    return seasonId;

  } catch (error) {
    console.error('');
    console.error('❌ ERROR:', error);
    console.error('');
    
    // Write error to log
    const logDir = path.join(process.cwd(), 'logs');
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }
    
    const logFile = path.join(logDir, 'import-1-seasons.log');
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

importSeasons()
  .then((seasonId) => {
    if (seasonId) {
      console.log(`\n🎯 Next step: Run import-2-teams.ts with season ID: ${seasonId}\n`);
    }
    process.exit(0);
  })
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });

