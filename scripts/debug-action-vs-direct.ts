/**
 * Debug why action returns different result than direct calculation
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function debugAction() {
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

    console.log('\n🔍 DEBUGGING ACTION VS DIRECT CALCULATION\n');
    console.log('=' .repeat(60));

    // Test 1: What does getFitData actually return?
    console.log('\n1️⃣  Testing getFitData query:');
    const playerData = await client.query(api.fitness.getFitData.getPlayersForFit, {
      playerIds: [profile.player._id],
      seasonId: currentSeason._id,
    });

    if (playerData.length === 0) {
      console.log('❌ No player data returned');
      return;
    }

    const fitData = playerData[0]!;
    console.log(`   Player: ${fitData.name}`);
    console.log(`   per90 keys: ${Object.keys(fitData.per90).length}`);
    console.log(`   per90 structure: ${JSON.stringify(Object.keys(fitData.per90).slice(0, 5))}`);
    console.log(`   Has 'additional': ${'additional' in fitData.per90}`);
    
    if ('additional' in fitData.per90 && typeof fitData.per90.additional === 'object') {
      const additional = fitData.per90.additional as any;
      console.log(`   additional keys: ${Object.keys(additional).length}`);
      console.log(`   Has 'tackles' in additional: ${'tackles' in additional}`);
      if ('tackles' in additional) {
        console.log(`   tackles value: ${additional.tackles}`);
      }
    }

    // Test 2: What does getTacticRoles return?
    console.log('\n2️⃣  Testing getTacticRoles query:');
    const tacticData = await client.query(api.fitness.getFitData.getTacticRoles, {
      tacticId: tactic._id,
    });
    console.log(`   Formation: ${tacticData.formation}`);
    console.log(`   Roles count: ${tacticData.roles.length}`);
    const rcbRole = tacticData.roles.find((r: any) => r.position === 'rcb');
    if (rcbRole) {
      console.log(`   RCB role found: ${rcbRole.label}`);
    }

    // Test 3: What does direct calculation give us?
    console.log('\n3️⃣  Testing direct calculation:');
    const { getFormationRoleWeights } = await import('../convex/fitness/roleWeightsPer90');
    const roleWeightsMap = getFormationRoleWeights(
      tacticData.roles,
      tacticData.formation
    );
    const role = roleWeightsMap.get('rcb');
    if (role) {
      console.log(`   Role baseW keys: ${Object.keys(role.baseW).length}`);
      console.log(`   Role baseW: ${JSON.stringify(Object.keys(role.baseW))}`);
    }

    const { lineupFit } = await import('../convex/fitness/fitCalculatorPer90');
    const player = {
      id: fitData.id,
      name: fitData.name,
      team: fitData.team,
      minutes: fitData.minutes,
      per90: fitData.per90,
      foot: fitData.foot,
      positions: fitData.positions,
    };

    if (role) {
      const directResult = lineupFit(
        [{ roleId: 'rcb', player }],
        [role],
        {
          formation: tacticData.formation,
          sliders: tacticData.sliders,
        }
      );
      console.log(`   Direct result: ${(directResult.roleFits[0]?.fit ?? 0).toFixed(3)} (${((directResult.roleFits[0]?.fit ?? 0) * 100).toFixed(1)}%)`);
    }

    // Test 4: What does the action return?
    console.log('\n4️⃣  Testing calculateSinglePlayerFit action:');
    const actionResult = await client.action(api.fitness.calculateLineupFit.calculateSinglePlayerFit, {
      playerId: profile.player._id,
      roleId: 'rcb',
      tacticId: tactic._id,
      seasonId: currentSeason._id
    });
    console.log(`   Action result: ${actionResult.fit.toFixed(3)} (${(actionResult.fit * 100).toFixed(1)}%)`);
    console.log(`   Player: ${actionResult.playerName}, Role: ${actionResult.roleName}`);

    // Compare
    console.log('\n' + '='.repeat(60));
    if (role) {
      const directResult = lineupFit(
        [{ roleId: 'rcb', player }],
        [role],
        {
          formation: tacticData.formation,
          sliders: tacticData.sliders,
        }
      );
      const directScore = (directResult.roleFits[0]?.fit ?? 0);
      const actionScore = actionResult.fit;
      const diff = Math.abs(directScore - actionScore);
      console.log(`\n📊 COMPARISON:`);
      console.log(`   Direct: ${(directScore * 100).toFixed(1)}%`);
      console.log(`   Action: ${(actionScore * 100).toFixed(1)}%`);
      console.log(`   Difference: ${(diff * 100).toFixed(1)}%`);
      
      if (diff > 0.01) {
        console.log(`\n⚠️  MISMATCH DETECTED!`);
        console.log(`   This suggests the action is using different data or a different code path.`);
      } else {
        console.log(`\n✅ Results match!`);
      }
    }

  } catch (error: any) {
    console.error('❌ ERROR:', error);
    console.error(error.stack);
  }
}

debugAction()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });







