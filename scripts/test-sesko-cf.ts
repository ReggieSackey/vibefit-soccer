/**
 * Test Šeško as CF (not ST) in 3-4-3
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function testSeskoCF() {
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

    const seskoProfile = squad.find((p: any) => 
      p.player?.name?.toLowerCase().includes('šeško') ||
      p.player?.name?.toLowerCase().includes('sesko')
    );

    if (!seskoProfile || !seskoProfile.player) {
      console.log('❌ Šeško not found');
      return;
    }

    console.log(`\n🔍 Testing Šeško as CF (not ST) in 3-4-3\n`);

    // Test 1: As CF
    console.log('1️⃣  Testing as CF:');
    try {
      const cfResult = await client.action(api.fitness.calculateLineupFit.calculateSinglePlayerFit, {
        playerId: seskoProfile.player._id,
        roleId: 'cf',
        tacticId: tactic._id,
        seasonId: currentSeason._id
      });
      console.log(`   CF Result: ${(cfResult.fit * 100).toFixed(1)}%`);
    } catch (error: any) {
      console.log(`   ❌ Error: ${error.message}`);
    }

    // Test 2: As ST
    console.log('\n2️⃣  Testing as ST:');
    try {
      const stResult = await client.action(api.fitness.calculateLineupFit.calculateSinglePlayerFit, {
        playerId: seskoProfile.player._id,
        roleId: 'st',
        tacticId: tactic._id,
        seasonId: currentSeason._id
      });
      console.log(`   ST Result: ${(stResult.fit * 100).toFixed(1)}%`);
    } catch (error: any) {
      console.log(`   ❌ Error: ${error.message}`);
    }

    // Test 3: Check what roles exist in the tactic
    console.log('\n3️⃣  Available roles in 3-4-3:');
    const tacticData = await client.query(api.fitness.getFitData.getTacticRoles, {
      tacticId: tactic._id,
    });
    console.log(`   Formation: ${tacticData.formation}`);
    console.log(`   Roles: ${tacticData.roles.map((r: any) => r.id).join(', ')}`);
    
    // Test 4: Full lineup as CF
    console.log('\n4️⃣  Full lineup calculation as CF:');
    const lineup = [
      { roleId: 'cf', playerId: seskoProfile.player._id }
    ];
    
    try {
      const fullResult = await client.action(api.fitness.calculateLineupFit.calculateFit, {
        lineup,
        tacticId: tactic._id,
        seasonId: currentSeason._id
      });
      
      const seskoFit = fullResult.roleFits.find((rf: any) => rf.playerId === seskoProfile.player._id);
      if (seskoFit) {
        console.log(`   Šeško fit as CF: ${(seskoFit.fit * 100).toFixed(1)}%`);
        console.log(`   roleId: ${seskoFit.roleId}`);
      } else {
        console.log(`   ❌ Šeško not found in roleFits`);
        console.log(`   Available: ${fullResult.roleFits.map((rf: any) => rf.roleId).join(', ')}`);
      }
    } catch (error: any) {
      console.log(`   ❌ Error: ${error.message}`);
    }

  } catch (error: any) {
    console.error('❌ ERROR:', error);
    console.error(error.stack);
  }
}

testSeskoCF()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });







