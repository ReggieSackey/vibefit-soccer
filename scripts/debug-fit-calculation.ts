/**
 * Debug Fit Calculation
 * 
 * Test the fit calculation algorithm to identify why scores are so low
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function debugFitCalculation() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🔍 DEBUG: Fit Calculation Algorithm');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');

  try {
    // Get a team with a tactic
    const teams = await client.query(api.teams.list, {});
    const team = teams.find((t: any) => t.name === 'Tottenham');
    
    if (!team) {
      console.error('❌ Tottenham not found!');
      return;
    }

    console.log(`📊 Testing with team: ${team.name}`);
    console.log(`📊 Tactic: ${team.tactic?.name || 'Unknown'}`);
    console.log(`📊 Formation: ${team.tactic?.formation || 'Unknown'}`);
    console.log('');

    // Get current season
    const seasons = await client.query(api.seasons.list, {});
    const currentSeason = seasons.find((s: any) => s.year === '2025/2026');
    
    if (!currentSeason) {
      console.error('❌ 2025/2026 season not found!');
      return;
    }

    console.log(`📊 Season: ${currentSeason.year}`);
    console.log('');

    // Get squad players
    const squad = await client.query(api.teams.getSquad, {
      teamId: team._id,
      seasonId: currentSeason._id,
    });

    console.log(`📊 Squad size: ${squad.length}`);
    console.log('');

    // Find a striker
    const striker = squad.find((p: any) => 
      p.player?.positions?.includes('CF') || 
      p.player?.positions?.includes('ST') ||
      p.player?.name?.toLowerCase().includes('richarlison')
    );

    if (!striker) {
      console.error('❌ No striker found in squad!');
      console.log('Available players:');
      squad.forEach((p: any) => {
        console.log(`  - ${p.player?.name} (${p.player?.positions?.join(', ')})`);
      });
      return;
    }

    console.log(`🎯 Testing striker: ${striker.player.name}`);
    console.log(`🎯 Positions: ${striker.player.positions?.join(', ')}`);
    console.log(`🎯 Minutes: ${striker.profile?.minutes || 'Unknown'}`);
    console.log('');

    // Get player's per90 stats
    const playerData = await client.query(api.fitness.getFitData.getPlayersForFit, {
      playerIds: [striker.player._id],
      seasonId: currentSeason._id,
    });

    if (playerData.length === 0) {
      console.error('❌ No player data found!');
      return;
    }

    const player = playerData[0];
    console.log(`📊 Player data found: ${player.name}`);
    console.log(`📊 Minutes: ${player.minutes}`);
    console.log(`📊 Per90 stats available: ${Object.keys(player.per90).length}`);
    console.log('');

    // Show key striker stats
    const keyStats = ['goals_per90', 'shots_per90', 'shots_on_target_per90', 'touches_att_pen_per90'];
    console.log('🎯 Key Striker Stats:');
    keyStats.forEach(stat => {
      const value = player.per90[stat] || 0;
      console.log(`  ${stat}: ${value.toFixed(2)}`);
    });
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

    // Test with a different striker
    const anotherStriker = squad.find((p: any) => 
      p.player?.positions?.includes('CF') && 
      p.player?._id !== striker.player._id
    );

    if (anotherStriker) {
      console.log(`🎯 Testing another striker: ${anotherStriker.player.name}`);
      
      const lineup2 = [{
        roleId: 'cf',
        playerId: anotherStriker.player._id,
      }];

      const result2 = await client.action(api.fitness.calculateLineupFit.calculateFit, {
        lineup: lineup2,
        tacticId: team.tactic._id,
        seasonId: currentSeason._id,
      });

      console.log(`📊 ${anotherStriker.player.name} CF fit: ${(result2.roleFits[0]?.fit * 100).toFixed(1)}%`);
    }

  } catch (error) {
    console.error('❌ Error:', error);
  }
}

// Run the debug
debugFitCalculation().catch(console.error);