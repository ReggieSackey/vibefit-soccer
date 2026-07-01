/**
 * Test Fixed Fit Calculation
 * 
 * Test the fit calculation with the corrected data structure
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function testFixedFitCalculation() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🧪 TEST: Fixed Fit Calculation');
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

    // Test with Romero (CB) for CB role
    const romero = squad.find((p: any) => 
      p.player?.name?.toLowerCase().includes('romero')
    );

    if (!romero) {
      console.error('❌ Romero not found!');
      return;
    }

    console.log(`🎯 Testing Romero (CB): ${romero.player.name}`);
    console.log(`🎯 Positions: ${romero.player.positions?.join(', ')}`);
    console.log('');

    // Test fit calculation for CB role
    const lineup = [{
      roleId: 'cb',
      playerId: romero.player._id,
    }];

    console.log('🧮 Calculating fit for CB role...');
    const result = await client.action(api.fitness.calculateLineupFit.calculateFit, {
      lineup,
      tacticId: team.tactic._id,
      seasonId: currentSeason._id,
    });

    console.log('📊 Fit Calculation Results:');
    console.log(`  Role Fits: ${result.roleFits.length}`);
    result.roleFits.forEach(rf => {
      console.log(`    ${rf.playerName} (${rf.roleId}): ${(rf.fit * 100).toFixed(1)}%`);
    });
    console.log(`  Synergy: ${(result.synergy * 100).toFixed(1)}%`);
    console.log(`  Team Score: ${(result.teamScore * 100).toFixed(1)}%`);
    console.log('');

    // Test with a striker for CF role
    const striker = squad.find((p: any) => 
      p.player?.positions?.includes('FW') || 
      p.player?.name?.toLowerCase().includes('richarlison') ||
      p.player?.name?.toLowerCase().includes('son')
    );

    if (striker) {
      console.log(`🎯 Testing striker: ${striker.player.name}`);
      console.log(`🎯 Positions: ${striker.player.positions?.join(', ')}`);
      
      const lineup2 = [{
        roleId: 'cf',
        playerId: striker.player._id,
      }];

      const result2 = await client.action(api.fitness.calculateLineupFit.calculateFit, {
        lineup: lineup2,
        tacticId: team.tactic._id,
        seasonId: currentSeason._id,
      });

      console.log(`📊 ${striker.player.name} CF fit: ${(result2.roleFits[0]?.fit * 100).toFixed(1)}%`);
    }

  } catch (error) {
    console.error('❌ Error:', error);
  }
}

// Run the test
testFixedFitCalculation().catch(console.error);
