/**
 * Debug Per90 Stats
 * 
 * Check why per90 stats are empty for players
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function debugPer90Stats() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🔍 DEBUG: Per90 Stats Issue');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');

  try {
    // Get Tottenham team
    const teams = await client.query(api.teams.list, {});
    const team = teams.find((t: any) => t.name === 'Tottenham');
    
    if (!team) {
      console.error('❌ Tottenham not found!');
      return;
    }

    // Get current season
    const seasons = await client.query(api.seasons.list, {});
    const currentSeason = seasons.find((s: any) => s.year === '2025/2026');
    
    if (!currentSeason) {
      console.error('❌ 2025/2026 season not found!');
      return;
    }

    // Get squad players
    const squad = await client.query(api.teams.getSquad, {
      teamId: team._id,
      seasonId: currentSeason._id,
    });

    console.log(`📊 Squad size: ${squad.length}`);
    console.log('');

    // Check first few players
    for (let i = 0; i < Math.min(5, squad.length); i++) {
      const playerProfile = squad[i];
      const player = playerProfile.player;
      
      console.log(`🎯 Player ${i + 1}: ${player.name}`);
      console.log(`   Positions: ${player.positions?.join(', ')}`);
      console.log(`   Profile ID: ${playerProfile._id}`);
      console.log(`   Minutes: ${playerProfile.profile?.minutes || 'Unknown'}`);
      
      // Get the actual profile data
      const profile = await client.query(api.profiles.get, {
        id: playerProfile._id,
      });
      
      if (profile) {
        console.log(`   Profile minutes: ${profile.minutes}`);
        console.log(`   Profile per90 keys: ${Object.keys(profile.per90 || {}).length}`);
        
        // Show some key stats
        const keyStats = ['goals_per90', 'shots_per90', 'assists_per90', 'touches_per90'];
        keyStats.forEach(stat => {
          const value = profile.per90?.[stat] || 0;
          console.log(`   ${stat}: ${value}`);
        });
      } else {
        console.log(`   ❌ No profile found!`);
      }
      
      console.log('');
    }

    // Check if there's a specific issue with Richarlison
    const richarlison = squad.find((p: any) => 
      p.player?.name?.toLowerCase().includes('richarlison')
    );

    if (richarlison) {
      console.log('🎯 Detailed Richarlison Analysis:');
      console.log(`   Player ID: ${richarlison.player._id}`);
      console.log(`   Profile ID: ${richarlison._id}`);
      
      const profile = await client.query(api.profiles.get, {
        id: richarlison._id,
      });
      
      if (profile) {
        console.log(`   Minutes: ${profile.minutes}`);
        console.log(`   Total stats: ${Object.keys(profile.total || {}).length}`);
        console.log(`   Per90 stats: ${Object.keys(profile.per90 || {}).length}`);
        
        // Show raw totals
        console.log('   Raw totals:');
        const totalStats = ['goals', 'shots', 'assists', 'touches'];
        totalStats.forEach(stat => {
          const value = profile.total?.[stat] || 0;
          console.log(`     ${stat}: ${value}`);
        });
        
        // Show per90 calculations
        console.log('   Per90 calculations:');
        const mins90 = profile.minutes / 90;
        console.log(`     Minutes/90: ${mins90.toFixed(2)}`);
        
        totalStats.forEach(stat => {
          const total = profile.total?.[stat] || 0;
          const per90 = mins90 > 0 ? total / mins90 : 0;
          console.log(`     ${stat}_per90: ${per90.toFixed(2)}`);
        });
      }
    }

  } catch (error) {
    console.error('❌ Error:', error);
  }
}

// Run the debug
debugPer90Stats().catch(console.error);
