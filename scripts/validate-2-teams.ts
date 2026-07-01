/**
 * VALIDATION SCRIPT 2: Validate Teams Import
 * 
 * Checks:
 * - All 20 teams exist
 * - Each has crest URL
 * - Each has external IDs (fbref + football-data)
 * - Team names are correct
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

const EXPECTED_TEAMS = [
  'Arsenal', 'Aston Villa', 'Bournemouth', 'Brentford', 'Brighton',
  'Burnley', 'Chelsea', 'Crystal Palace', 'Everton', 'Fulham',
  'Leeds United', 'Liverpool', 'Manchester City', 'Manchester Utd',
  'Newcastle Utd', "Nott'ham Forest", 'Sunderland', 'Tottenham',
  'West Ham', 'Wolves',
];

async function validate() {
  console.log('');
  console.log('🔍 Validating Teams Import...');
  console.log('');

  try {
    const teams: any[] = await client.query(api.teams.list);

    console.log(`Found ${teams.length} teams in database`);
    console.log('');

    const errors: string[] = [];
    const warnings: string[] = [];

    // Check count
    if (teams.length !== 20) {
      errors.push(`Expected 20 teams, found ${teams.length}`);
    }

    // Check each team
    for (const expectedName of EXPECTED_TEAMS) {
      const team = teams.find((t: any) => 
        t.name === expectedName || 
        t.name.toLowerCase().includes(expectedName.toLowerCase())
      );

      if (!team) {
        errors.push(`Team not found: ${expectedName}`);
        continue;
      }

      console.log(`✅ ${team.name}`);
      console.log(`   ID: ${team._id}`);
      
      // Check crest
      if (!team.logoUrl) {
        warnings.push(`${team.name}: Missing crest URL`);
        console.log(`   ⚠️  No crest URL`);
      } else {
        console.log(`   Crest: ${team.logoUrl.substring(0, 50)}...`);
      }

      // Check external IDs
      if (!team.external || team.external.length === 0) {
        errors.push(`${team.name}: Missing external IDs`);
        console.log(`   ❌ No external IDs`);
      } else {
        const hasFBRef = team.external.some((e: any) => e.source === 'fbref');
        const hasFootballData = team.external.some((e: any) => e.source === 'football-data');
        
        if (!hasFBRef) {
          errors.push(`${team.name}: Missing FBRef ID`);
        }
        if (!hasFootballData) {
          errors.push(`${team.name}: Missing football-data ID`);
        }

        console.log(`   External IDs: ${team.external.length}`);
      }

      console.log('');
    }

    // Report results
    if (errors.length > 0) {
      console.log('❌ VALIDATION FAILED:');
      console.log('');
      console.log('Errors:');
      errors.forEach(err => console.log(`   - ${err}`));
      console.log('');
    }

    if (warnings.length > 0) {
      console.log('⚠️  WARNINGS:');
      console.log('');
      warnings.forEach(warn => console.log(`   - ${warn}`));
      console.log('');
    }

    if (errors.length === 0) {
      console.log('✅ ALL VALIDATIONS PASSED');
      if (warnings.length > 0) {
        console.log(`   (${warnings.length} warnings)`);
      }
      console.log('');
      return true;
    }

    return false;

  } catch (error) {
    console.error('');
    console.error('❌ ERROR:', error);
    console.error('');
    return false;
  }
}

validate()
  .then((success) => {
    process.exit(success ? 0 : 1);
  })
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });

