/**
 * Test Cosine Function Directly
 * 
 * Test the actual cosine function from fitCalculatorPer90.ts
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

// Copy the cosine function from fitCalculatorPer90.ts
const EPS = 1e-8;

function cosine(player: any, weights: any): number {
  const keys = Object.keys(weights);
  let dot = 0, nw = 0, np = 0;
  
  for (const k of keys) {
    const w = weights[k] ?? 0;
    const p = player[k] ?? 0;
    dot += w * p;
    nw += w * w;
    np += p * p;
  }
  
  // Prevent division by zero
  const cos = dot / (Math.sqrt(nw) + EPS) / (Math.sqrt(np) + EPS);
  
  // Normalize to 0-1 range (cosine similarity is -1 to 1)
  return (cos + 1) / 2;
}

async function testCosineFunction() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🧪 TEST: Cosine Function Directly');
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

    console.log(`🎯 Player: ${romero.player.name}`);
    console.log('');

    // Get Romero's profile data
    const profile = await client.query(api.profiles.get, {
      id: romero._id,
    });

    // Get per90 stats
    const per90Stats = profile.metrics?.per90?.additional;
    
    console.log('📊 ROMERO PER90 STATS:');
    console.log('======================');
    const cbStats = ['tackles', 'interceptions', 'clearances', 'blocks', 'progressive_passes', 'errors'];
    cbStats.forEach(stat => {
      const value = per90Stats?.[stat] || 0;
      console.log(`  ${stat}: ${value}`);
    });
    console.log('');

    // Get CB role weights
    const { getRoleWeights } = await import('../convex/fitness/roleWeightsPer90');
    const cbWeights = getRoleWeights('cb', '4-3-3');
    
    console.log('📊 CB ROLE WEIGHTS:');
    console.log('===================');
    Object.entries(cbWeights.baseW).forEach(([key, value]) => {
      console.log(`  ${key}: ${value}`);
    });
    console.log('');

    // Test the cosine function
    console.log('📊 COSINE FUNCTION TEST:');
    console.log('========================');
    
    const cosineResult = cosine(per90Stats, cbWeights.baseW);
    console.log(`Cosine similarity: ${cosineResult}`);
    console.log(`Cosine similarity %: ${(cosineResult * 100).toFixed(1)}%`);
    
    // Debug the calculation step by step
    const keys = Object.keys(cbWeights.baseW);
    let dot = 0, nw = 0, np = 0;
    
    console.log('Step-by-step calculation:');
    for (const k of keys) {
      const w = cbWeights.baseW[k] ?? 0;
      const p = per90Stats[k] ?? 0;
      dot += w * p;
      nw += w * w;
      np += p * p;
      console.log(`  ${k}: w=${w}, p=${p}, w*p=${w * p}, w²=${w * w}, p²=${p * p}`);
    }
    
    console.log(`Dot product: ${dot}`);
    console.log(`Weight magnitude²: ${nw}`);
    console.log(`Player magnitude²: ${np}`);
    console.log(`Weight magnitude: ${Math.sqrt(nw)}`);
    console.log(`Player magnitude: ${Math.sqrt(np)}`);
    
    const cos = dot / (Math.sqrt(nw) + EPS) / (Math.sqrt(np) + EPS);
    console.log(`Raw cosine: ${cos}`);
    console.log(`Normalized cosine: ${(cos + 1) / 2}`);

  } catch (error) {
    console.error('❌ Error:', error);
  }
}

// Run the test
testCosineFunction().catch(console.error);
