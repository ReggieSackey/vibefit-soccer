/**
 * Debug Cosine Similarity
 * 
 * Debug the actual cosine similarity calculation to see why it's returning 0
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function debugCosineSimilarity() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🔍 DEBUG: Cosine Similarity Calculation');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');

  try {
    // Get Tottenham team
    const teams = await client.query(api.teams.list, {});
    const team = teams.find((t: any) => t.name === 'Tottenham');
    
    // Get current season
    const seasons = await client.query(api.seasons.list, {});
    const currentSeason = seasons.find((s: any) => s.year === '2025/2026');
    
    // Get team with tactic
    const teamWithTactic = await client.query(api.teams.getWithTactic, {
      id: team._id,
    });

    // Get squad players
    const squad = await client.query(api.teams.getSquad, {
      teamId: team._id,
      seasonId: currentSeason._id,
    });

    // Get Romero
    const romero = squad.find((p: any) => 
      p.player?.name?.toLowerCase().includes('romero')
    );

    console.log(`🎯 Player: ${romero.player.name}`);
    console.log(`🎯 Positions: ${romero.player.positions?.join(', ')}`);
    console.log('');

    // Get Romero's profile data
    const profile = await client.query(api.profiles.get, {
      id: romero._id,
    });

    console.log('📊 PLAYER PER90 STATS:');
    console.log('=====================');
    const per90Stats = profile.metrics?.per90?.additional;
    console.log(`Total per90 stats: ${Object.keys(per90Stats || {}).length}`);
    
    // Show key CB stats
    const cbStats = [
      'tackles_per90', 'interceptions_per90', 'clearances_per90', 
      'blocks_per90', 'aerial_duels_won_per90', 'passes_per90',
      'prog_passes_per90', 'long_passes_per90'
    ];
    
    console.log('Key CB stats:');
    cbStats.forEach(stat => {
      const value = per90Stats?.[stat] || 0;
      console.log(`  ${stat}: ${value}`);
    });
    console.log('');

    // Get CB role weights
    const tactics = await client.query(api.tactics.list, {});
    const tactic = tactics.find((t: any) => t._id === teamWithTactic.tactic._id);
    
    console.log('📊 CB ROLE WEIGHTS:');
    console.log('===================');
    
    // Find CB role in tactic
    const cbRole = tactic.roles.find((r: any) => r.id === 'cb');
    console.log(`CB role found: ${!!cbRole}`);
    console.log(`CB role ID: ${cbRole?.id}`);
    console.log(`CB role position: ${cbRole?.position}`);
    console.log('');

    // Get role weights for CB
    const { getRoleWeights } = await import('../convex/fitness/roleWeightsPer90');
    const cbWeights = getRoleWeights('cb', '4-3-3');
    
    console.log('📊 CB ROLE WEIGHTS DETAILS:');
    console.log('============================');
    console.log(`CB weights found: ${!!cbWeights}`);
    if (cbWeights) {
      console.log(`CB weight keys: ${Object.keys(cbWeights.baseW).length}`);
      console.log('CB weight values:');
      Object.entries(cbWeights.baseW).forEach(([key, value]) => {
        console.log(`  ${key}: ${value}`);
      });
    }
    console.log('');

    // Check overlap between player stats and role weights
    console.log('📊 STAT OVERLAP ANALYSIS:');
    console.log('=========================');
    if (cbWeights && per90Stats) {
      const playerKeys = Object.keys(per90Stats);
      const weightKeys = Object.keys(cbWeights.baseW);
      const overlap = weightKeys.filter(key => playerKeys.includes(key));
      
      console.log(`Player stats: ${playerKeys.length}`);
      console.log(`Role weights: ${weightKeys.length}`);
      console.log(`Overlap: ${overlap.length}`);
      console.log(`Overlap keys: ${overlap.join(', ')}`);
      
      if (overlap.length > 0) {
        console.log('Overlap values:');
        overlap.forEach(key => {
          const playerValue = per90Stats[key] || 0;
          const weightValue = cbWeights.baseW[key] || 0;
          console.log(`  ${key}: player=${playerValue}, weight=${weightValue}`);
        });
      }
    }

  } catch (error) {
    console.error('❌ Error:', error);
  }
}

// Run the debug
debugCosineSimilarity().catch(console.error);
