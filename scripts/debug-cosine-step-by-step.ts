/**
 * Debug Cosine Similarity Step by Step
 * 
 * Debug the exact cosine similarity calculation to see why it's returning 0
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function debugCosineStepByStep() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🔍 DEBUG: Cosine Similarity Step by Step');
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

    // Manual cosine similarity calculation
    console.log('📊 MANUAL COSINE SIMILARITY:');
    console.log('============================');
    
    const playerVector: number[] = [];
    const weightVector: number[] = [];
    
    // Build vectors
    Object.entries(cbWeights.baseW).forEach(([statName, weight]) => {
      const playerValue = per90Stats?.[statName] || 0;
      playerVector.push(playerValue);
      weightVector.push(weight);
      
      console.log(`  ${statName}: player=${playerValue}, weight=${weight}`);
    });
    
    console.log('');
    console.log(`Player vector: [${playerVector.join(', ')}]`);
    console.log(`Weight vector: [${weightVector.join(', ')}]`);
    
    // Calculate dot product
    const dotProduct = playerVector.reduce((sum, val, i) => sum + (val * weightVector[i]), 0);
    console.log(`Dot product: ${dotProduct}`);
    
    // Calculate magnitudes
    const playerMagnitude = Math.sqrt(playerVector.reduce((sum, val) => sum + (val * val), 0));
    const weightMagnitude = Math.sqrt(weightVector.reduce((sum, val) => sum + (val * val), 0));
    
    console.log(`Player magnitude: ${playerMagnitude}`);
    console.log(`Weight magnitude: ${weightMagnitude}`);
    
    // Calculate cosine similarity
    const cosineSimilarity = dotProduct / (playerMagnitude * weightMagnitude);
    console.log(`Cosine similarity: ${cosineSimilarity}`);
    
    // Check for NaN or Infinity
    if (isNaN(cosineSimilarity) || !isFinite(cosineSimilarity)) {
      console.log('❌ Cosine similarity is NaN or Infinity!');
      if (playerMagnitude === 0) console.log('  - Player magnitude is 0');
      if (weightMagnitude === 0) console.log('  - Weight magnitude is 0');
    } else {
      console.log(`✅ Cosine similarity: ${cosineSimilarity}`);
    }

  } catch (error) {
    console.error('❌ Error:', error);
  }
}

// Run the debug
debugCosineStepByStep().catch(console.error);
