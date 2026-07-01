/**
 * Check Teams and Tactics
 * 
 * See which teams have tactics assigned
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function checkTeamsAndTactics() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🔍 CHECK: Teams and Tactics');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');

  try {
    // Get all teams
    const teams = await client.query(api.teams.list, {});
    
    console.log(`📊 Total teams: ${teams.length}`);
    console.log('');

    // Check which teams have tactics
    const teamsWithTactics = teams.filter((t: any) => t.tactic);
    const teamsWithoutTactics = teams.filter((t: any) => !t.tactic);

    console.log(`📊 Teams with tactics: ${teamsWithTactics.length}`);
    console.log(`📊 Teams without tactics: ${teamsWithoutTactics.length}`);
    console.log('');

    if (teamsWithTactics.length > 0) {
      console.log('✅ Teams with tactics:');
      teamsWithTactics.forEach((team: any) => {
        console.log(`   ${team.name} - ${team.tactic?.formation || 'Unknown'} (${team.tactic?.name || 'No name'})`);
      });
      console.log('');
    }

    if (teamsWithoutTactics.length > 0) {
      console.log('❌ Teams without tactics:');
      teamsWithoutTactics.forEach((team: any) => {
        console.log(`   ${team.name}`);
      });
      console.log('');
    }

    // Get all tactics
    const tactics = await client.query(api.tactics.list, {});
    console.log(`📊 Total tactics: ${tactics.length}`);
    
    if (tactics.length > 0) {
      console.log('📊 Available tactics:');
      tactics.forEach((tactic: any) => {
        console.log(`   ${tactic.name} - ${tactic.formation} (${tactic._id})`);
      });
    }

  } catch (error) {
    console.error('❌ Error:', error);
  }
}

// Run the check
checkTeamsAndTactics().catch(console.error);
