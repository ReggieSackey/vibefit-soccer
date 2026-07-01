/**
 * Check Romero's Actual Stats
 * 
 * See what stats Romero actually has in his profile
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function checkRomerosStats() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🔍 CHECK: Romero\'s Actual Stats');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');

  try {
    // Get Tottenham team
    const teams = await client.query(api.teams.list, {});
    const team = teams.find((t: any) => t.name === 'Tottenham');
    
    // Get current season
    const seasons = await client.query(api.seasons.list, {});
    const currentSeason = seasons.find((s: any) => s.year === '2025/2026');
    
    // Get squad players
    const squad = await client.query(api.teams.getSquad, {
      teamId: team._id,
      seasonId: currentSeason._id,
    });

    // Get Romero
    const romero = squad.find((p: any) => 
      p.player?.name?.toLowerCase().includes('romero')
    );

    // Get Romero's profile data
    const profile = await client.query(api.profiles.get, {
      id: romero._id,
    });

    console.log(`🎯 Player: ${romero.player.name}`);
    console.log(`🎯 Minutes: ${profile.metrics?.totals?.minutes}`);
    console.log('');

    // Check totals
    console.log('📊 TOTAL STATS:');
    console.log('===============');
    const totalStats = profile.metrics?.totals?.additional;
    if (totalStats) {
      const totalKeys = Object.keys(totalStats);
      console.log(`Total stats available: ${totalKeys.length}`);
      
      // Show defensive stats
      const defensiveStats = [
        'tackles', 'interceptions', 'clearances', 'blocks', 
        'aerial_duels_won', 'passes', 'prog_passes', 'long_passes'
      ];
      
      console.log('Defensive totals:');
      defensiveStats.forEach(stat => {
        const value = totalStats[stat] || 0;
        console.log(`  ${stat}: ${value}`);
      });
    }
    console.log('');

    // Check per90 stats
    console.log('📊 PER90 STATS:');
    console.log('==============');
    const per90Stats = profile.metrics?.per90?.additional;
    if (per90Stats) {
      const per90Keys = Object.keys(per90Stats);
      console.log(`Per90 stats available: ${per90Keys.length}`);
      
      // Show defensive per90 stats
      const defensivePer90Stats = [
        'tackles_per90', 'interceptions_per90', 'clearances_per90', 'blocks_per90', 
        'aerial_duels_won_per90', 'passes_per90', 'prog_passes_per90', 'long_passes_per90'
      ];
      
      console.log('Defensive per90:');
      defensivePer90Stats.forEach(stat => {
        const value = per90Stats[stat] || 0;
        console.log(`  ${stat}: ${value}`);
      });
      
      // Show first 20 per90 stats to see what's actually there
      console.log('First 20 per90 stats:');
      per90Keys.slice(0, 20).forEach(key => {
        const value = per90Stats[key];
        console.log(`  ${key}: ${value}`);
      });
    }

  } catch (error) {
    console.error('❌ Error:', error);
  }
}

// Run the check
checkRomerosStats().catch(console.error);
