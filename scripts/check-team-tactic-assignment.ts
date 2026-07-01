/**
 * Check Team Tactic Assignment
 * 
 * Look at the actual team data in Convex to see tactic assignments
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function checkTeamTacticAssignment() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🔍 CHECK: Team Tactic Assignment in Convex DB');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');

  try {
    // Get Tottenham team directly
    const teams = await client.query(api.teams.list, {});
    const team = teams.find((t: any) => t.name === 'Tottenham');
    
    if (!team) {
      console.error('❌ Tottenham not found!');
      return;
    }

    console.log('📊 TOTTENHAM TEAM DATA:');
    console.log('======================');
    console.log(`ID: ${team._id}`);
    console.log(`Name: ${team.name}`);
    console.log(`League: ${team.league}`);
    console.log(`Tactic ID: ${team.tacticId || 'undefined'}`);
    console.log(`Tactic object: ${JSON.stringify(team.tactic, null, 2)}`);
    console.log('');

    // Get team with tactic using the enriched query
    const teamWithTactic = await client.query(api.teams.getWithTactic, {
      id: team._id,
    });

    console.log('📊 TEAM WITH TACTIC:');
    console.log('====================');
    console.log(`Tactic exists: ${!!teamWithTactic.tactic}`);
    if (teamWithTactic.tactic) {
      console.log(`Tactic ID: ${teamWithTactic.tactic._id}`);
      console.log(`Tactic name: ${teamWithTactic.tactic.name}`);
      console.log(`Formation: ${teamWithTactic.tactic.formation}`);
      console.log(`Roles count: ${teamWithTactic.tactic.roles?.length || 0}`);
    }
    console.log('');

    // Test fit calculation with the correct tactic ID
    if (teamWithTactic.tactic) {
      console.log('🧮 Testing fit calculation...');
      
      // Get current season
      const seasons = await client.query(api.seasons.list, {});
      const currentSeason = seasons.find((s: any) => s.year === '2025/2026');
      
      if (currentSeason) {
        // Get squad players
        const squad = await client.query(api.teams.getSquad, {
          teamId: team._id,
          seasonId: currentSeason._id,
        });

        // Test with Romero
        const romero = squad.find((p: any) => 
          p.player?.name?.toLowerCase().includes('romero')
        );

        if (romero) {
          const lineup = [{
            roleId: 'cb',
            playerId: romero.player._id,
          }];

          const result = await client.action(api.fitness.calculateLineupFit.calculateFit, {
            lineup,
            tacticId: teamWithTactic.tactic._id,
            seasonId: currentSeason._id,
          });

          console.log('📊 FIT CALCULATION RESULT:');
          console.log(`  Romero CB fit: ${(result.roleFits[0]?.fit * 100).toFixed(1)}%`);
          console.log(`  Team score: ${(result.teamScore * 100).toFixed(1)}%`);
        }
      }
    }

  } catch (error) {
    console.error('❌ Error:', error);
  }
}

// Run the check
checkTeamTacticAssignment().catch(console.error);
