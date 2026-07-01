/**
 * Test overlap calculation after fix
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function testOverlap() {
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

    // Test Ligt
    const profile = squad.find((p: any) => 
      p.player?.name?.toLowerCase().includes('ligt')
    );

    if (!profile || !profile.player) return;

    // Get player data
    const playerData = await client.query(api.fitness.getFitData.getPlayersForFit, {
      playerIds: [profile.player._id],
      seasonId: currentSeason._id,
    });

    if (playerData.length === 0) return;

    const fitData = playerData[0]!;
    
    // Get role weights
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

    // Test the smart lookup
    const { _internal } = await import('../convex/fitness/fitCalculatorPer90');
    
    console.log(`\n📊 Testing overlap for ${fitData.name} → RCB\n`);
    console.log(`Player per90 structure: ${Object.keys(fitData.per90).length} keys`);
    console.log(`Has 'additional': ${'additional' in fitData.per90}`);
    console.log(`Role expects: ${Object.keys(role.baseW).length} stats\n`);
    
    const weightKeys = Object.keys(role.baseW);
    let foundCount = 0;
    
    console.log('🔍 Stat lookup results:');
    for (const key of weightKeys.slice(0, 6)) {
      const value = _internal.getPlayerStat(fitData.per90, key);
      const found = value !== 0 || (value === 0 && Number.isFinite(value));
      const marker = found ? '✅' : '❌';
      console.log(`   ${marker} ${key}: ${value.toFixed(3)}`);
      if (found) foundCount++;
    }
    
    const overlap = weightKeys.length > 0 ? foundCount / weightKeys.length : 0;
    console.log(`\n📊 Overlap: ${foundCount}/${weightKeys.length} = ${(overlap * 100).toFixed(1)}%`);
    
    // Now test actual fit calculation
    const fitResult = await client.action(api.fitness.calculateLineupFit.calculateSinglePlayerFit, {
      playerId: profile.player._id,
      roleId: 'rcb',
      tacticId: tactic._id,
      seasonId: currentSeason._id
    });
    
    console.log(`\n🎯 Final Fit Score: ${(fitResult.fit * 100).toFixed(1)}%`);

  } catch (error: any) {
    console.error('❌ ERROR:', error);
  }
}

testOverlap()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });







