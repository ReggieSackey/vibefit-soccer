/**
 * Test Šeško in full lineup calculation
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function testSeskoFullLineup() {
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

    // Find Šeško
    const seskoProfile = squad.find((p: any) => 
      p.player?.name?.toLowerCase().includes('šeško') ||
      p.player?.name?.toLowerCase().includes('sesko')
    );

    if (!seskoProfile || !seskoProfile.player) {
      console.log('❌ Šeško not found');
      return;
    }

    console.log(`\n🔍 Testing Šeško in full lineup calculation\n`);

    // Test 1: Single player fit
    console.log('1️⃣  Single player fit:');
    const singleFit = await client.action(api.fitness.calculateLineupFit.calculateSinglePlayerFit, {
      playerId: seskoProfile.player._id,
      roleId: 'st',
      tacticId: tactic._id,
      seasonId: currentSeason._id
    });
    console.log(`   Result: ${(singleFit.fit * 100).toFixed(1)}%`);

    // Test 2: Full lineup (like the UI does)
    console.log('\n2️⃣  Full lineup calculation:');
    const lineup = [
      { roleId: 'st', playerId: seskoProfile.player._id }
    ];
    
    const fullResult = await client.action(api.fitness.calculateLineupFit.calculateFit, {
      lineup,
      tacticId: tactic._id,
      seasonId: currentSeason._id
    });
    
    console.log(`   roleFits count: ${fullResult.roleFits.length}`);
    const seskoFit = fullResult.roleFits.find((rf: any) => rf.playerId === seskoProfile.player._id);
    if (seskoFit) {
      console.log(`   Šeško fit: ${(seskoFit.fit * 100).toFixed(1)}%`);
      console.log(`   roleId: ${seskoFit.roleId}`);
      console.log(`   playerId: ${seskoFit.playerId}`);
    } else {
      console.log(`   ❌ Šeško not found in roleFits!`);
      console.log(`   Available roleFits: ${JSON.stringify(fullResult.roleFits.map((rf: any) => ({ roleId: rf.roleId, playerId: rf.playerId, fit: rf.fit })))}`);
    }

  } catch (error: any) {
    console.error('❌ ERROR:', error);
    console.error(error.stack);
  }
}

testSeskoFullLineup()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });







