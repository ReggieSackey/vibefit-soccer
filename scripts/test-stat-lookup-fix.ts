/**
 * Test the stat lookup fix
 * Verifies that the smart lookup function correctly maps weight keys to player data keys
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function testStatLookupFix() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🧪 TEST: Stat Lookup Fix');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');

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

    // Get team with tactic
    const teamWithTactic = await client.query(api.teams.getWithTactic, { id: manUtd._id });
    
    if (!teamWithTactic?.tactic) {
      console.error('❌ No tactic found!');
      return;
    }

    const tactic = teamWithTactic.tactic;

    // Get squad
    const squad = await client.query(api.teams.getSquad, {
      teamId: manUtd._id,
      seasonId: currentSeason._id
    });

    // Test with a few players
    const testPlayers = [
      { name: 'Ligt', role: 'rcb' },
      { name: 'Shaw', role: 'lcb' },
      { name: 'Cunha', role: 'lw' },
      { name: 'Šeško', role: 'st' },
    ];

    for (const test of testPlayers) {
      console.log(`\n🔍 Testing ${test.name} → ${test.role.toUpperCase()}`);
      console.log('─'.repeat(60));
      
      // Find player
      const profile = squad.find((p: any) => {
        const playerName = p.player?.name?.toLowerCase() || '';
        const targetName = test.name.toLowerCase();
        return playerName.includes(targetName) || targetName.includes(playerName);
      });

      if (!profile || !profile.player) {
        console.log(`❌ Player ${test.name} not found`);
        continue;
      }

      // Get player fit data
      const playerData = await client.query(api.fitness.getFitData.getPlayersForFit, {
        playerIds: [profile.player._id],
        seasonId: currentSeason._id,
      });

      if (playerData.length === 0) {
        console.log(`❌ No fit data for ${profile.player.name}`);
        continue;
      }

      const fitData = playerData[0];
      
      // Calculate fit
      try {
        const fitResult = await client.action(api.fitness.calculateLineupFit.calculateSinglePlayerFit, {
          playerId: profile.player._id,
          roleId: test.role,
          tacticId: tactic._id,
          seasonId: currentSeason._id
        });

        console.log(`✅ Fit Score: ${(fitResult.fit * 100).toFixed(1)}%`);
        console.log(`   Role: ${fitResult.roleName}`);
        
        // Show some stat lookups
        const { getStatAliases, getPlayerStat } = await import('../convex/fitness/fitCalculatorPer90');
        const { _internal } = await import('../convex/fitness/fitCalculatorPer90');
        
        // Get role weights to see what stats are expected
        const tacticData = await client.query(api.fitness.getFitData.getTacticRoles, {
          tacticId: tactic._id,
        });

        const { getFormationRoleWeights } = await import('../convex/fitness/roleWeightsPer90');
        const roleWeightsMap = getFormationRoleWeights(
          tacticData.roles,
          tacticData.formation
        );

        const role = roleWeightsMap.get(test.role);
        if (role) {
          console.log(`\n   📊 Stat Lookup Test:`);
          const weightKeys = Object.keys(role.baseW).slice(0, 5); // Test first 5
          for (const key of weightKeys) {
            const aliases = _internal.getStatAliases(key);
            const value = _internal.getPlayerStat(fitData.per90, key);
            const found = value !== 0;
            console.log(`     ${key}:`);
            console.log(`       Aliases: ${aliases.join(', ') || 'none'}`);
            console.log(`       Value: ${value.toFixed(3)} ${found ? '✅' : '❌'}`);
          }
        }

      } catch (error: any) {
        console.log(`❌ Error: ${error.message}`);
      }
    }

    console.log('\n');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  ✅ Test Complete');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');

  } catch (error: any) {
    console.error('❌ ERROR:', error);
    throw error;
  }
}

testStatLookupFix()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });







