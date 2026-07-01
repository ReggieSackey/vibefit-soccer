/**
 * Simple Fit Test
 * 
 * Test the fit calculation with debug logging
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function testFitWithDebug() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🧪 TEST: Fit Calculation with Debug Logging');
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

    console.log(`🎯 Testing: ${romero.player.name} as CB`);
    console.log('');

    const lineup = [{
      roleId: 'cb',
      playerId: romero.player._id,
    }];

    const result = await client.action(api.fitness.calculateLineupFit.calculateFit, {
      lineup,
      tacticId: teamWithTactic.tactic._id,
      seasonId: currentSeason._id,
    });

    console.log('');
    console.log('📊 RESULT:');
    console.log(`  Romero CB fit: ${(result.roleFits[0]?.fit * 100).toFixed(1)}%`);
    console.log(`  Team score: ${(result.teamScore * 100).toFixed(1)}%`);

  } catch (error) {
    console.error('❌ Error:', error);
  }
}

// Run the test
testFitWithDebug().catch(console.error);
