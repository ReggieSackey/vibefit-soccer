/**
 * Test action with detailed comparison to manual calculation
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function testDetailed() {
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

    console.log('\n🔍 Testing action call directly\n');

    // Call action multiple times to see if result is consistent
    for (let i = 0; i < 3; i++) {
      const result = await client.action(api.fitness.calculateLineupFit.calculateSinglePlayerFit, {
        playerId: profile.player._id,
        roleId: 'rcb',
        tacticId: tactic._id,
        seasonId: currentSeason._id
      });
      console.log(`Call ${i + 1}: fit=${result.fit.toFixed(3)} (${(result.fit * 100).toFixed(1)}%)`);
    }

  } catch (error: any) {
    console.error('❌ ERROR:', error);
    console.error(error.stack);
  }
}

testDetailed()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });







