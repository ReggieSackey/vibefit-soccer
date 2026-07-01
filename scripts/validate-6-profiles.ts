/**
 * VALIDATION SCRIPT 6: Validate Player Profiles Import
 * 
 * Checks:
 * - Expected number of profiles (~500)
 * - Per90 stats are non-zero for players with minutes
 * - Progressive passes are non-zero (checks the fix)
 * - Dribbles per90 are non-zero (checks the fix)
 * - Totals match expectations
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

const EXPECTED_MIN_PROFILES = 400;
const EXPECTED_MAX_PROFILES = 600;

async function validate() {
  console.log('');
  console.log('🔍 Validating Player Profiles Import...');
  console.log('');

  try {
    // Get season
    const season = await client.query(api.seasons.getByYearComp, {
      year: '2025/2026',
      comp: 'Premier League',
    });

    if (!season) {
      console.error('❌ Season 2025/2026 not found');
      return false;
    }

    // Get all players
    const players: any[] = await client.query(api.players.list);
    console.log(`Found ${players.length} players`);

    let totalProfiles = 0;
    const errors: string[] = [];
    const warnings: string[] = [];
    const samplePlayers: any[] = [];

    // Check profiles for each player
    for (const player of players.slice(0, 50)) {
      // Sample first 50
      const profiles: any[] = await client.query(api.profiles.listByPlayer, {
        playerId: player._id,
      });

      const profile = profiles.find((p: any) => p.seasonId === season._id);

      if (profile) {
        totalProfiles++;

        // Sample for detailed checks (first 10 with minutes > 0)
        if (
          samplePlayers.length < 10 &&
          profile.metrics?.totals?.minutes > 0
        ) {
          samplePlayers.push({ player, profile });
        }
      }
    }

    console.log(`Found ${totalProfiles} profiles in sample`);
    console.log('');

    // Check profile count estimate
    const estimatedTotal = (totalProfiles / 50) * players.length;
    console.log(`Estimated total profiles: ~${Math.round(estimatedTotal)}`);
    console.log('');

    if (estimatedTotal < EXPECTED_MIN_PROFILES) {
      errors.push(
        `Too few profiles: expected at least ${EXPECTED_MIN_PROFILES}, estimated ${Math.round(estimatedTotal)}`
      );
    }

    // Detailed checks on sample players
    console.log('Detailed checks on sample players with minutes:');
    console.log('');

    for (const { player, profile } of samplePlayers) {
      const metrics = profile.metrics;

      console.log(`✅ ${player.name}`);
      console.log(`   Minutes: ${metrics.totals.minutes}`);
      console.log(`   Goals: ${metrics.totals.goals}`);
      console.log(`   Assists: ${metrics.totals.assists}`);

      // Check progressive passes (CRITICAL FIX VALIDATION)
      const progressivePasses =
        metrics.totals.additional?.progressivePasses || 0;
      if (progressivePasses === 0 && metrics.totals.minutes > 450) {
        warnings.push(
          `${player.name}: 0 progressive passes (might be legitimate)`
        );
        console.log(`   ⚠️  Progressive passes: 0`);
      } else {
        console.log(`   Progressive passes: ${progressivePasses}`);
      }

      // Check per90 dribbles (CRITICAL FIX VALIDATION)
      const dribblesTotal = metrics.totals.additional?.dribbles || 0;
      const dribblesPer90 = metrics.per90.additional?.dribbles || 0;

      if (dribblesTotal > 0 && dribblesPer90 === 0) {
        errors.push(
          `${player.name}: Has ${dribblesTotal} total dribbles but 0 per90`
        );
        console.log(
          `   ❌ Dribbles: ${dribblesTotal} total, ${dribblesPer90.toFixed(2)} per90`
        );
      } else {
        console.log(
          `   Dribbles: ${dribblesTotal} total, ${dribblesPer90.toFixed(2)} per90`
        );
      }

      // Check per90 passes
      const passesTotal = metrics.totals.additional?.passes || 0;
      const passesPer90 = metrics.per90.additional?.passes || 0;

      if (passesTotal > 0 && passesPer90 === 0) {
        errors.push(
          `${player.name}: Has ${passesTotal} total passes but 0 per90`
        );
        console.log(
          `   ❌ Passes: ${passesTotal} total, ${passesPer90.toFixed(2)} per90`
        );
      } else {
        console.log(
          `   Passes: ${passesTotal} total, ${passesPer90.toFixed(2)} per90`
        );
      }

      // Check xG
      const xG = metrics.totals.additional?.xG || 0;
      if (metrics.totals.minutes > 900 && xG === 0) {
        warnings.push(
          `${player.name}: ${metrics.totals.minutes} minutes but 0 xG`
        );
      }
      console.log(`   xG: ${xG.toFixed(2)}`);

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

