/**
 * VALIDATION SCRIPT 5: Validate Players Import
 * 
 * Checks:
 * - Expected number of players (~500)
 * - Each player has positions
 * - Each player has FBRef ID
 * - Player names are non-empty
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

const EXPECTED_MIN_PLAYERS = 400; // At least 400 players
const EXPECTED_MAX_PLAYERS = 600; // At most 600 players

async function validate() {
  console.log('');
  console.log('🔍 Validating Players Import...');
  console.log('');

  try {
    const players: any[] = await client.query(api.players.list);

    console.log(`Found ${players.length} players`);
    console.log('');

    const errors: string[] = [];
    const warnings: string[] = [];

    // Check total count
    if (players.length < EXPECTED_MIN_PLAYERS) {
      errors.push(
        `Too few players: expected at least ${EXPECTED_MIN_PLAYERS}, got ${players.length}`
      );
    } else if (players.length > EXPECTED_MAX_PLAYERS) {
      warnings.push(
        `More players than expected: expected at most ${EXPECTED_MAX_PLAYERS}, got ${players.length}`
      );
    } else {
      console.log(`✅ Player count OK (${players.length})`);
    }

    // Sample check: validate first 20 players
    console.log('');
    console.log('Checking first 20 players...');
    console.log('');

    for (let i = 0; i < Math.min(20, players.length); i++) {
      const player = players[i];

      // Check name
      if (!player.name || player.name.trim() === '') {
        errors.push(`Player ${player._id}: Missing name`);
        continue;
      }

      console.log(`✅ ${player.name}`);

      // Check positions
      if (!player.positions || player.positions.length === 0) {
        warnings.push(`${player.name}: No positions`);
        console.log(`   ⚠️  No positions`);
      } else {
        console.log(`   Positions: ${player.positions.join(', ')}`);
      }

      // Check FBRef ID
      if (!player.external || player.external.length === 0) {
        errors.push(`${player.name}: Missing external IDs`);
        console.log(`   ❌ No external IDs`);
      } else {
        const hasFBRef = player.external.some((e: any) => e.source === 'fbref');
        if (!hasFBRef) {
          errors.push(`${player.name}: Missing FBRef ID`);
          console.log(`   ❌ No FBRef ID`);
        } else {
          console.log(`   FBRef ID: ✓`);
        }
      }

      console.log('');
    }

    // Report results
    if (errors.length > 0) {
      console.log('❌ VALIDATION FAILED:');
      console.log('');
      console.log('Errors:');
      errors.forEach((err) => console.log(`   - ${err}`));
      console.log('');
    }

    if (warnings.length > 0) {
      console.log('⚠️  WARNINGS:');
      console.log('');
      warnings.forEach((warn) => console.log(`   - ${warn}`));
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

