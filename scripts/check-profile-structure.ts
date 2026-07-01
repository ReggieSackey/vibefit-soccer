/**
 * Check the actual structure of profile.metrics.per90
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function checkProfileStructure() {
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

    // Find a player with per90 stats
    const player = squad.find((p: any) => 
      p.metrics?.per90 && Object.keys(p.metrics.per90).length > 0
    );

    if (!player) {
      console.error('❌ No player with per90 stats found');
      return;
    }

    console.log(`✅ Found player: ${player.player?.name}`);
    console.log('');
    console.log('📊 Full profile.metrics structure:');
    console.log(JSON.stringify(player.metrics, null, 2));
    console.log('');
    
    console.log('📊 profile.metrics.per90 structure:');
    console.log(JSON.stringify(player.metrics?.per90, null, 2));
    console.log('');
    
    if (player.metrics?.per90?.additional) {
      console.log('📊 profile.metrics.per90.additional structure:');
      console.log(`   Type: ${typeof player.metrics.per90.additional}`);
      if (typeof player.metrics.per90.additional === 'object') {
        console.log(`   Keys: ${Object.keys(player.metrics.per90.additional).length}`);
        console.log(`   Sample keys: ${Object.keys(player.metrics.per90.additional).slice(0, 20).join(', ')}`);
        console.log('');
        console.log('   First 20 entries:');
        const entries = Object.entries(player.metrics.per90.additional).slice(0, 20);
        entries.forEach(([key, value]) => {
          console.log(`     ${key}: ${value}`);
        });
      }
    }

  } catch (error: any) {
    console.error('❌ ERROR:', error);
  }
}

checkProfileStructure()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });







