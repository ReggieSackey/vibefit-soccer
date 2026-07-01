/**
 * Test Fit Calculation Fix
 * 
 * Test if the fit calculation now works with the existing profiles
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function testFitCalculation() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🧪 TEST: Fit Calculation Fix');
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

    // Find a striker
    const striker = squad.find((p: any) => 
      p.player?.positions?.includes('CF') || 
      p.player?.positions?.includes('ST') ||
      p.player?.name?.toLowerCase().includes('richarlison')
    );

    if (!striker) {
      console.error('❌ No striker found in squad!');
      return;
    }

    console.log(`🎯 Testing striker: ${striker.player.name}`);
    console.log(`🎯 Positions: ${striker.player.positions?.join(', ')}`);
    console.log('');

    // Test fit calculation for CF role
    const lineup = [{
      roleId: 'cf',
      playerId: striker.player._id,
    }];

    console.log('🧮 Calculating fit for CF role...');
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

    // Test with a few more players
    const testPlayers = squad.slice(0, 3);
    console.log('🧮 Testing multiple players...');
    
    const lineup2 = testPlayers.map(p => ({
      roleId: 'cf', // All as CF for testing
      playerId: p.player._id,
    }));

    const result2 = await client.action(api.fitness.calculateLineupFit.calculateFit, {
      lineup: lineup2,
      tacticId: team.tactic._id,
      seasonId: currentSeason._id,
    });

    console.log('📊 Multiple Players Results:');
    result2.roleFits.forEach(rf => {
      console.log(`    ${rf.playerName}: ${(rf.fit * 100).toFixed(1)}%`);
    });

  } catch (error) {
    console.error('❌ Error:', error);
  }
}

// Run the test
testFitCalculation().catch(console.error);
