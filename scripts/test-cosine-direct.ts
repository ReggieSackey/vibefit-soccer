/**
 * Test cosine function directly
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function testCosineDirect() {
  try {
    const teams = await client.query(api.teams.list, {});
    const manUtd = teams.find((t: any) => 
      t.name === 'Manchester Utd' || 
      t.name === 'Manchester United' ||
      t.name === 'Manchester United FC'
    );
    
    if (!manUtd) return;

    const seasons = await client.query(api.seasons.list, {});
    const currentSeason = seasons[0];
    if (!currentSeason) return;

    const teamWithTactic = await client.query(api.teams.getWithTactic, { id: manUtd._id });
    if (!teamWithTactic?.tactic) return;

    const tactic = teamWithTactic.tactic;
    const squad = await client.query(api.teams.getSquad, {
      teamId: manUtd._id,
      seasonId: currentSeason._id
    });

    const profile = squad.find((p: any) => 
      p.player?.name?.toLowerCase().includes('ligt')
    );

    if (!profile || !profile.player) return;

    const playerData = await client.query(api.fitness.getFitData.getPlayersForFit, {
      playerIds: [profile.player._id],
      seasonId: currentSeason._id,
    });

    if (playerData.length === 0) return;

    const fitData = playerData[0]!;
    
    const tacticData = await client.query(api.fitness.getFitData.getTacticRoles, {
      tacticId: tactic._id,
    });

    const { getFormationRoleWeights } = await import('../convex/fitness/roleWeightsPer90');
    const roleWeightsMap = getFormationRoleWeights(
      tacticData.roles,
      tacticData.formation
    );

    const role = roleWeightsMap.get('rcb');
    if (!role) return;

    // Import the calculator
    const { lineupFit } = await import('../convex/fitness/fitCalculatorPer90');
    const { _internal } = await import('../convex/fitness/fitCalculatorPer90');
    
    // Build player object
    const player = {
      id: fitData.id,
      name: fitData.name,
      team: fitData.team,
      minutes: fitData.minutes,
      per90: fitData.per90,
      foot: fitData.foot,
      positions: fitData.positions,
    };
    
    // Adjust weights using internal function
    const adjustedWeights = _internal.adjustWeights(role.baseW, tactic.sliders, 'rcb');
    
    // Test cosine directly
    console.log(`\n🧮 Testing cosine function directly\n`);
    console.log(`Player per90 keys: ${Object.keys(fitData.per90).length}`);
    console.log(`Has 'additional': ${'additional' in fitData.per90}`);
    console.log(`Role weight keys: ${Object.keys(adjustedWeights).length}\n`);
    
    const cosineResult = _internal.cosine(fitData.per90, adjustedWeights);
    console.log(`Cosine result: ${cosineResult.toFixed(3)} (${(cosineResult * 100).toFixed(1)}%)\n`);
    
    // Test full lineupFit
    const result = lineupFit(
      [{ roleId: 'rcb', player }],
      [role],
      {
        formation: tactic.formation,
        sliders: tactic.sliders,
      }
    );
    
    console.log(`LineupFit result: ${(result.roleFits[0]?.fit ?? 0).toFixed(3)} (${((result.roleFits[0]?.fit ?? 0) * 100).toFixed(1)}%)`);

  } catch (error: any) {
    console.error('❌ ERROR:', error);
    console.error(error.stack);
  }
}

testCosineDirect()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });







