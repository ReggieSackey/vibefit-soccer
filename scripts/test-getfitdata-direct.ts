/**
 * Test getFitData directly with verbose logging
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function testDirect() {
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

    // Get squad to find Ligt's player ID
    const squad = await client.query(api.teams.getSquad, {
      teamId: manUtd._id,
      seasonId: currentSeason._id
    });

    const profile = squad.find((p: any) => 
      p.player?.name?.toLowerCase().includes('ligt')
    );

    if (!profile || !profile.player) {
      console.error('❌ Ligt not found');
      return;
    }

    console.log(`\n🔍 Testing getFitData for ${profile.player.name}`);
    console.log(`   Player ID: ${profile.player._id}`);
    console.log(`   Season ID: ${currentSeason._id}\n`);

    // Call getFitData directly
    const result = await client.query(api.fitness.getFitData.getPlayersForFit, {
      playerIds: [profile.player._id],
      seasonId: currentSeason._id,
    });

    if (result.length === 0) {
      console.error('❌ No result returned');
      return;
    }

    const fitData = result[0]!;
    console.log(`✅ Result received:`);
    console.log(`   Name: ${fitData.name}`);
    console.log(`   per90 keys count: ${Object.keys(fitData.per90).length}`);
    console.log(`   per90 keys: ${Object.keys(fitData.per90).slice(0, 10).join(', ')}`);
    console.log(`   Has 'tackles': ${'tackles' in fitData.per90}`);
    console.log(`   Has 'interceptions': ${'interceptions' in fitData.per90}`);
    console.log(`   Has 'progressive_passes': ${'progressive_passes' in fitData.per90}`);
    
    if ('tackles' in fitData.per90) {
      console.log(`   tackles value: ${fitData.per90.tackles}`);
    }
    if ('interceptions' in fitData.per90) {
      console.log(`   interceptions value: ${fitData.per90.interceptions}`);
    }
    if ('progressive_passes' in fitData.per90) {
      console.log(`   progressive_passes value: ${fitData.per90.progressive_passes}`);
    }

  } catch (error: any) {
    console.error('❌ ERROR:', error);
    console.error(error.stack);
  }
}

testDirect()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });







