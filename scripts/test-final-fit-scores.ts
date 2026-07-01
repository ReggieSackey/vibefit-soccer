/**
 * Test final fit scores after the fix
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function testFinalScores() {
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

    const seasons = await client.query(api.seasons.list, {});
    const currentSeason = seasons[0];
    if (!currentSeason) {
      console.error('❌ No season found!');
      return;
    }

    const teamWithTactic = await client.query(api.teams.getWithTactic, { id: manUtd._id });
    if (!teamWithTactic?.tactic) {
      console.error('❌ No tactic found!');
      return;
    }

    const tactic = teamWithTactic.tactic;
    const squad = await client.query(api.teams.getSquad, {
      teamId: manUtd._id,
      seasonId: currentSeason._id
    });

    // Test players from the lineup
    const testPlayers = [
      { name: 'Ligt', role: 'rcb' },
      { name: 'Shaw', role: 'lcb' },
      { name: 'Cunha', role: 'lw' },
      { name: 'Šeško', role: 'st' },
      { name: 'Mbeumo', role: 'rw' },
    ];

    console.log('\n🎯 Testing Fit Scores After Fix:\n');

    for (const test of testPlayers) {
      const profile = squad.find((p: any) => {
        const playerName = p.player?.name?.toLowerCase() || '';
        const targetName = test.name.toLowerCase();
        return playerName.includes(targetName) || targetName.includes(playerName);
      });

      if (!profile || !profile.player) {
        console.log(`❌ ${test.name}: Not found`);
        continue;
      }

      try {
        const fitResult = await client.action(api.fitness.calculateLineupFit.calculateSinglePlayerFit, {
          playerId: profile.player._id,
          roleId: test.role,
          tacticId: tactic._id,
          seasonId: currentSeason._id
        });

        const score = (fitResult.fit * 100).toFixed(1);
        const color = fitResult.fit >= 0.8 ? '🟢' : fitResult.fit >= 0.65 ? '🔵' : fitResult.fit >= 0.5 ? '🟡' : fitResult.fit >= 0.35 ? '🟠' : '🔴';
        console.log(`${color} ${test.name.padEnd(10)} → ${test.role.toUpperCase().padEnd(4)}: ${score.padStart(5)}%`);

      } catch (error: any) {
        console.log(`❌ ${test.name}: Error - ${error.message}`);
      }
    }

    console.log('');

  } catch (error: any) {
    console.error('❌ ERROR:', error);
  }
}

testFinalScores()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });







