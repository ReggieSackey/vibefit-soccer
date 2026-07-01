/**
 * VALIDATION SCRIPT 3: Validate Managers Import
 * 
 * Checks:
 * - All teams have managers assigned
 * - Manager records exist
 * - Managers have names
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function validate() {
  console.log('');
  console.log('🔍 Validating Managers Import...');
  console.log('');

  try {
    const teams: any[] = await client.query(api.teams.list);
    const managers: any[] = await client.query(api.managers.list);

    console.log(`Found ${teams.length} teams`);
    console.log(`Found ${managers.length} managers`);
    console.log('');

    const errors: string[] = [];
    const warnings: string[] = [];

    // Check each team has a manager
    for (const team of teams) {
      if (!team.managerId) {
        errors.push(`${team.name}: No manager assigned`);
        console.log(`❌ ${team.name}: No manager`);
        continue;
      }

      const manager = managers.find((m: any) => m._id === team.managerId);
      
      if (!manager) {
        errors.push(`${team.name}: Manager ID ${team.managerId} not found`);
        console.log(`❌ ${team.name}: Manager not found`);
        continue;
      }

      console.log(`✅ ${team.name}`);
      console.log(`   Manager: ${manager.name}`);
      
      if (manager.nationality) {
        console.log(`   Nationality: ${manager.nationality}`);
      } else {
        warnings.push(`${manager.name}: Missing nationality`);
      }

      console.log('');
    }

    // Check all managers have names
    for (const manager of managers) {
      if (!manager.name || manager.name.trim() === '') {
        errors.push(`Manager ${manager._id}: Missing name`);
      }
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

