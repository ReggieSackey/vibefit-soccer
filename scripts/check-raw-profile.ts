/**
 * Check raw profile structure directly from database
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function checkRawProfile() {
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

    // Get squad - this gives us profiles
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

    console.log('\n📊 Raw Profile Structure:');
    console.log(`   profile.metrics exists: ${!!profile.metrics}`);
    console.log(`   profile.metrics.per90 exists: ${!!profile.metrics?.per90}`);
    console.log(`   profile.metrics.per90 type: ${typeof profile.metrics?.per90}`);
    console.log(`   profile.metrics.per90 keys: ${Object.keys(profile.metrics?.per90 || {}).join(', ')}`);
    
    if (profile.metrics?.per90) {
      console.log(`\n   profile.metrics.per90.additional exists: ${!!profile.metrics.per90.additional}`);
      console.log(`   profile.metrics.per90.additional type: ${typeof profile.metrics.per90.additional}`);
      
      if (profile.metrics.per90.additional) {
        const additionalKeys = Object.keys(profile.metrics.per90.additional);
        console.log(`   profile.metrics.per90.additional keys count: ${additionalKeys.length}`);
        console.log(`   First 10 keys: ${additionalKeys.slice(0, 10).join(', ')}`);
        console.log(`   Has 'tackles': ${'tackles' in profile.metrics.per90.additional}`);
        console.log(`   tackles value: ${profile.metrics.per90.additional.tackles}`);
      }
    }

    // Now test getFitData
    console.log('\n📊 Testing getFitData query:');
    const playerData = await client.query(api.fitness.getFitData.getPlayersForFit, {
      playerIds: [profile.player._id],
      seasonId: currentSeason._id,
    });

    if (playerData.length > 0) {
      const fitData = playerData[0];
      console.log(`   fitData.per90 keys count: ${Object.keys(fitData.per90).length}`);
      console.log(`   fitData.per90 keys: ${Object.keys(fitData.per90).slice(0, 10).join(', ')}`);
      console.log(`   Has 'tackles': ${'tackles' in fitData.per90}`);
      if ('tackles' in fitData.per90) {
        console.log(`   tackles value: ${fitData.per90.tackles}`);
      }
    }

  } catch (error: any) {
    console.error('❌ ERROR:', error);
    console.error(error.stack);
  }
}

checkRawProfile()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });







