/**
 * Debug what getFitData is actually returning
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function debugGetFitData() {
  try {
    // Get Manchester United
    const teams = await client.query(api.teams.list, {});
    const manUtd = teams.find((t: any) => 
      t.name === 'Manchester Utd' || 
      t.name === 'Manchester United' ||
      t.name === 'Manchester United FC'
    );
    
    if (!manUtd) {
      console.error('❌ Manchester United not found!');
      return;
    }

    // Get current season
    const seasons = await client.query(api.seasons.list, {});
    const currentSeason = seasons[0];
    
    if (!currentSeason) {
      console.error('❌ No season found!');
      return;
    }

    // Get squad
    const squad = await client.query(api.teams.getSquad, {
      teamId: manUtd._id,
      seasonId: currentSeason._id
    });

    // Find Ligt
    const profile = squad.find((p: any) => 
      p.player?.name?.toLowerCase().includes('ligt')
    );

    if (!profile) {
      console.error('❌ Ligt not found');
      return;
    }

    console.log('\n📊 Direct profile access:');
    console.log(`   profile.metrics?.per90 keys: ${Object.keys(profile.metrics?.per90 || {}).length}`);
    console.log(`   profile.metrics?.per90?.additional keys: ${Object.keys(profile.metrics?.per90?.additional || {}).length}`);
    
    if (profile.metrics?.per90?.additional) {
      const additionalKeys = Object.keys(profile.metrics.per90.additional);
      console.log(`   Sample additional keys: ${additionalKeys.slice(0, 10).join(', ')}`);
      console.log(`   Has tackles: ${'tackles' in profile.metrics.per90.additional}`);
      console.log(`   Has interceptions: ${'interceptions' in profile.metrics.per90.additional}`);
    }

    // Now check what getFitData returns
    console.log('\n📊 Via getFitData:');
    const playerData = await client.query(api.fitness.getFitData.getPlayersForFit, {
      playerIds: [profile.player._id],
      seasonId: currentSeason._id,
    });

    if (playerData.length === 0) {
      console.error('❌ No fit data');
      return;
    }

    const fitData = playerData[0];
    console.log(`   fitData.per90 keys: ${Object.keys(fitData.per90).length}`);
    console.log(`   fitData.per90 sample keys: ${Object.keys(fitData.per90).slice(0, 10).join(', ')}`);
    console.log(`   Has tackles: ${'tackles' in fitData.per90}`);
    console.log(`   Has interceptions: ${'interceptions' in fitData.per90}`);
    
    // Show structure
    console.log('\n📊 Structure comparison:');
    console.log(`   Direct: ${JSON.stringify(Object.keys(profile.metrics?.per90 || {})).slice(0, 100)}`);
    console.log(`   getFitData: ${JSON.stringify(Object.keys(fitData.per90)).slice(0, 100)}`);

  } catch (error: any) {
    console.error('❌ ERROR:', error);
    console.error(error.stack);
  }
}

debugGetFitData()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });







