/**
 * SCRIPT 3: Import Managers
 * 
 * Purpose: Import managers and assign to teams
 * Dependencies: Teams (script 2)
 * Output: 20 manager records + team assignments
 * Runtime: ~5 minutes (includes API calls)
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
import axios from 'axios';
import { config } from 'dotenv';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);
const FOOTBALL_DATA_API_KEY = process.env.FOOTBALL_DATA_API_KEY!;

// ============================================================================
// CONFIGURATION
// ============================================================================

const DRY_RUN = process.argv.includes('--dry-run');

// ============================================================================
// INTERFACES
// ============================================================================

interface ManagerData {
  name: string;
  nationality?: string;
  dob?: string;
  footballDataId?: number;
}

// ============================================================================
// MAIN FUNCTIONS
// ============================================================================

/**
 * Fetch manager info from football-data.org
 */
async function fetchManagerFromFootballData(
  footballDataTeamId: number
): Promise<ManagerData | null> {
  try {
    const response = await axios.get(
      `https://api.football-data.org/v4/teams/${footballDataTeamId}`,
      {
        headers: { 'X-Auth-Token': FOOTBALL_DATA_API_KEY },
      }
    );

    const data = response.data;
    
    if (!data.coach || !data.coach.name) {
      console.log(`   ⚠️  No manager info available`);
      return null;
    }

    return {
      name: data.coach.name,
      nationality: data.coach.nationality || undefined,
      dob: data.coach.dateOfBirth || undefined,
      footballDataId: data.coach.id || undefined,
    };
  } catch (error) {
    console.log(`   ⚠️  Failed to fetch manager: ${error}`);
    return null;
  }
}

/**
 * Create manager and assign to team
 */
async function importManagerForTeam(
  team: any,
  managerData: ManagerData
): Promise<string | null> {
  if (DRY_RUN) {
    console.log('[DRY RUN] Would create manager:');
    console.log(`  Name: ${managerData.name}`);
    console.log(`  Nationality: ${managerData.nationality || 'N/A'}`);
    console.log(`  DOB: ${managerData.dob || 'N/A'}`);
    return null;
  }

  // Check if manager already exists
  const managers: any[] = await client.query(api.managers.list);
  const existing = managers.find((m: any) => m.name === managerData.name);

  let managerId: string;

  if (existing) {
    logWithTime(`Manager already exists: ${existing._id}`);
    managerId = existing._id;
  } else {
    // Create manager
    const external = managerData.footballDataId
      ? [{ source: 'football-data', externalId: managerData.footballDataId.toString() }]
      : undefined;

    managerId = await client.mutation(api.managers.create, {
      name: managerData.name,
      nationality: managerData.nationality,
      dob: managerData.dob,
      external,
    });

    logWithTime(`✅ Manager created: ${managerId}`);
  }

  // Assign manager to team
  await client.mutation(api.teams.update, {
    id: team._id,
    managerId,
  });

  logWithTime(`✅ Manager assigned to ${team.name}`);

  return managerId;
}

/**
 * Main import function
 */
async function importManagers() {
  const startTime = Date.now();
  const results = {
    created: 0,
    existing: 0,
    assigned: 0,
    failed: 0,
    managers: [] as Array<{ name: string; team: string; id: string | null }>,
  };

  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  👔 SCRIPT 3: IMPORT MANAGERS');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');
  console.log(`Mode: ${DRY_RUN ? 'DRY RUN' : 'LIVE'}`);
  console.log('');

  try {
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
      console.log(`\n👔  ${team.name}`);
      console.log('─'.repeat(60));

      try {
        // Get football-data.org team ID
        const fdExternal = team.external?.find((e: any) => e.source === 'football-data');
        
        if (!fdExternal) {
          console.log('   ⚠️  No football-data ID, skipping');
          results.failed++;
          continue;
        }

        const footballDataTeamId = parseInt(fdExternal.externalId);

        // Fetch manager from football-data.org
        logWithTime('Fetching manager info...');
        const managerData = await fetchManagerFromFootballData(footballDataTeamId);
        await delay(RATE_LIMITS.footballData);

        if (!managerData) {
          console.log('   ⚠️  No manager data, skipping');
          results.failed++;
          continue;
        }

        logWithTime(`Manager: ${managerData.name}`);

        // Create/assign manager
        logWithTime('Creating/assigning manager...');
        const managerId = await importManagerForTeam(team, managerData);

        if (managerId) {
          results.created++;
          results.assigned++;
          results.managers.push({
            name: managerData.name,
            team: team.name,
            id: managerId,
          });
        } else if (DRY_RUN) {
          results.managers.push({
            name: managerData.name,
            team: team.name,
            id: null,
          });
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
    console.log(`   - Processed: ${teams.length} teams`);
    console.log(`   - Managers created: ${results.created}`);
    console.log(`   - Managers assigned: ${results.assigned}`);
    console.log(`   - Failed: ${results.failed}`);
    console.log(`   - Runtime: ${formatDuration(duration)}`);
    console.log('');

    if (!DRY_RUN && results.managers.length > 0) {
      console.log('Managers assigned:');
      results.managers.forEach(m => {
        console.log(`   ✅ ${m.name} → ${m.team}`);
      });
      console.log('');
    }

    // Write log
    const logDir = path.join(process.cwd(), 'logs');
    const logFile = path.join(logDir, 'import-3-managers.log');
    fs.writeFileSync(logFile, JSON.stringify({
      timestamp: new Date().toISOString(),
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
    const logFile = path.join(logDir, 'import-3-managers.log');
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

importManagers()
  .then((results) => {
    if (results && results.assigned > 0 && !DRY_RUN) {
      console.log('🎯 Next step: Run import-4-tactics.ts\n');
    }
    process.exit(0);
  })
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });

