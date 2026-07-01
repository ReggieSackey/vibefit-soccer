/**
 * Check what stat keys actually exist in player data
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function checkActualStatKeys() {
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

    // Get player fit data
    const playerData = await client.query(api.fitness.getFitData.getPlayersForFit, {
      playerIds: [profile.player._id],
      seasonId: currentSeason._id,
    });

    if (playerData.length === 0) {
      console.error('❌ No fit data');
      return;
    }

    const fitData = playerData[0];
    
    console.log(`\n📊 Player: ${fitData.name}`);
    console.log(`📊 Total stat keys: ${Object.keys(fitData.per90).length}`);
    console.log('\n🔍 Looking for defensive stats:');
    
    // Check for tackles
    const tackleKeys = Object.keys(fitData.per90).filter(k => 
      k.toLowerCase().includes('tackl')
    );
    console.log(`   Tackle-related keys: ${tackleKeys.join(', ')}`);
    
    // Check for interceptions
    const interceptKeys = Object.keys(fitData.per90).filter(k => 
      k.toLowerCase().includes('intercept')
    );
    console.log(`   Interception-related keys: ${interceptKeys.join(', ')}`);
    
    // Check for clearances
    const clearanceKeys = Object.keys(fitData.per90).filter(k => 
      k.toLowerCase().includes('clear')
    );
    console.log(`   Clearance-related keys: ${clearanceKeys.join(', ')}`);
    
    // Check for blocks
    const blockKeys = Object.keys(fitData.per90).filter(k => 
      k.toLowerCase().includes('block')
    );
    console.log(`   Block-related keys: ${blockKeys.join(', ')}`);
    
    // Check for progressive passes
    const progPassKeys = Object.keys(fitData.per90).filter(k => 
      k.toLowerCase().includes('prog') || k.toLowerCase().includes('progressive')
    );
    console.log(`   Progressive pass-related keys: ${progPassKeys.join(', ')}`);
    
    // Show all keys that might be relevant
    console.log('\n📋 All stat keys (first 50):');
    const allKeys = Object.keys(fitData.per90).slice(0, 50);
    allKeys.forEach(key => {
      const value = fitData.per90[key];
      if (typeof value === 'number') {
        console.log(`   ${key}: ${value.toFixed(3)}`);
      }
    });
    
    // Test specific lookups
    console.log('\n🧪 Testing specific lookups:');
    const testKeys = ['tackles', 'tackles_per90', 'interceptions', 'interceptions_per90'];
    testKeys.forEach(key => {
      const value = fitData.per90[key];
      console.log(`   ${key}: ${value !== undefined ? value : 'undefined'}`);
    });

  } catch (error: any) {
    console.error('❌ ERROR:', error);
  }
}

checkActualStatKeys()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });







