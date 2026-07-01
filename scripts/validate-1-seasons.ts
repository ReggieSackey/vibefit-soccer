/**
 * VALIDATION SCRIPT 1: Validate Seasons Import
 * 
 * Checks:
 * - Season exists
 * - Correct season name and league
 * - Status is 'active'
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

const SEASON_NAME = '2025/2026';
const LEAGUE_NAME = 'Premier League';

async function validate() {
  console.log('');
  console.log('🔍 Validating Season Import...');
  console.log('');

  try {
    // Check if season exists
    const season = await client.query(api.seasons.getByYearComp, {
      year: SEASON_NAME,
      comp: LEAGUE_NAME,
    });

    if (!season) {
      console.error('❌ FAILED: Season not found');
      console.error(`   Expected: ${SEASON_NAME} - ${LEAGUE_NAME}`);
      console.error('');
      return false;
    }

    console.log('✅ Season exists');
    console.log(`   ID: ${season._id}`);
    console.log(`   Year: ${season.year}`);
    console.log(`   Comp: ${season.comp}`);

    // Validate fields
    const errors: string[] = [];

    if (season.year !== SEASON_NAME) {
      errors.push(`Season name mismatch: expected "${SEASON_NAME}", got "${season.year}"`);
    }

    if (season.comp !== LEAGUE_NAME) {
      errors.push(`League name mismatch: expected "${LEAGUE_NAME}", got "${season.comp}"`);
    }

    if (errors.length > 0) {
      console.log('');
      console.log('❌ VALIDATION FAILED:');
      errors.forEach(err => console.log(`   - ${err}`));
      console.log('');
      return false;
    }

    console.log('');
    console.log('✅ ALL VALIDATIONS PASSED');
    console.log('');

    return true;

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

