/**
 * Test Penalties Function
 * 
 * Test the penalties function to see what's reducing the fit to 0
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

// Copy the penalties function from fitCalculatorPer90.ts
function penalties(player: any, role: any): number {
  let mult = 1;
  
  // Minutes penalty - low sample size
  // Based on FBRef data, 600 minutes is our threshold
  if (player.minutes < 600) {
    mult *= 0.6; // Heavy penalty for very low minutes
  } else if (player.minutes < 1200) {
    mult *= 0.85; // Moderate penalty
  }
  // 1200+ minutes = no penalty (full multiplier of 1)
  
  // Foot/side penalty for wide roles
  // e.g., right-footed player on left wing
  if (role.side && role.side !== 'any' && player.foot && role.side !== 'C') {
    const wantsLeft = role.side === 'L';
    const hasCorrectFoot = wantsLeft ? 
      (player.foot === 'L' || player.foot === 'B') : 
      (player.foot === 'R' || player.foot === 'B');
    
    if (!hasCorrectFoot) {
      mult *= 0.92; // Small penalty for wrong foot
    }
  }
  
  // Position penalty
  // Player's natural positions don't include this role's position
  if (role.position && player.positions && player.positions.length > 0) {
    if (!player.positions.includes(role.position)) {
      mult *= 0.9; // Playing out of position
    }
  }
  
  return mult;
}

async function testPenaltiesFunction() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🧪 TEST: Penalties Function');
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
    console.log(`🎯 Minutes: ${romero.player.minutes}`);
    console.log(`🎯 Positions: ${romero.player.positions?.join(', ')}`);
    console.log(`🎯 Foot: ${romero.player.foot}`);
    console.log('');

    // Get CB role weights
    const { getRoleWeights } = await import('../convex/fitness/roleWeightsPer90');
    const cbWeights = getRoleWeights('cb', '4-3-3');
    
    console.log('📊 CB ROLE:');
    console.log('===========');
    console.log(`ID: ${cbWeights.id}`);
    console.log(`Label: ${cbWeights.label}`);
    console.log(`Position: ${cbWeights.position}`);
    console.log(`Side: ${cbWeights.side || 'undefined'}`);
    console.log('');

    // Create player object in the format expected by penalties function
    const player = {
      id: romero.player._id,
      name: romero.player.name,
      team: romero.player.team,
      minutes: romero.player.minutes,
      per90: {},
      foot: romero.player.foot,
      positions: romero.player.positions,
    };

    // Test penalties function
    console.log('📊 PENALTIES CALCULATION:');
    console.log('=========================');
    
    const penaltyMult = penalties(player, cbWeights);
    console.log(`Penalty multiplier: ${penaltyMult}`);
    console.log(`Penalty %: ${(penaltyMult * 100).toFixed(1)}%`);
    
    // Debug each penalty step
    let mult = 1;
    console.log('Step-by-step penalties:');
    
    // Minutes penalty
    if (player.minutes < 600) {
      mult *= 0.6;
      console.log(`  Minutes penalty: ${player.minutes} < 600 → mult *= 0.6 → ${mult}`);
    } else if (player.minutes < 1200) {
      mult *= 0.85;
      console.log(`  Minutes penalty: ${player.minutes} < 1200 → mult *= 0.85 → ${mult}`);
    } else {
      console.log(`  Minutes penalty: ${player.minutes} >= 1200 → no penalty → ${mult}`);
    }
    
    // Foot/side penalty
    if (cbWeights.side && cbWeights.side !== 'any' && player.foot && cbWeights.side !== 'C') {
      const wantsLeft = cbWeights.side === 'L';
      const hasCorrectFoot = wantsLeft ? 
        (player.foot === 'L' || player.foot === 'B') : 
        (player.foot === 'R' || player.foot === 'B');
      
      if (!hasCorrectFoot) {
        mult *= 0.92;
        console.log(`  Foot penalty: wrong foot → mult *= 0.92 → ${mult}`);
      } else {
        console.log(`  Foot penalty: correct foot → no penalty → ${mult}`);
      }
    } else {
      console.log(`  Foot penalty: no side requirement → no penalty → ${mult}`);
    }
    
    // Position penalty
    if (cbWeights.position && player.positions && player.positions.length > 0) {
      if (!player.positions.includes(cbWeights.position)) {
        mult *= 0.9;
        console.log(`  Position penalty: ${cbWeights.position} not in [${player.positions.join(', ')}] → mult *= 0.9 → ${mult}`);
      } else {
        console.log(`  Position penalty: ${cbWeights.position} in [${player.positions.join(', ')}] → no penalty → ${mult}`);
      }
    } else {
      console.log(`  Position penalty: no position requirement → no penalty → ${mult}`);
    }

  } catch (error) {
    console.error('❌ Error:', error);
  }
}

// Run the test
testPenaltiesFunction().catch(console.error);
