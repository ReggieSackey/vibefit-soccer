/**
 * Assign Tactic to Team
 * 
 * Assign Tottenham's tactic to Tottenham team for testing
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function assignTacticToTeam() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🔗 ASSIGN: Tactic to Team');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');

  try {
    // Get Tottenham team
    const teams = await client.query(api.teams.list, {});
    const team = teams.find((t: any) => t.name === 'Tottenham');
    
    if (!team) {
      console.error('❌ Tottenham not found!');
      return;
    }

    // Get Tottenham tactic
    const tactics = await client.query(api.tactics.list, {});
    const tactic = tactics.find((t: any) => t.name.includes('Tottenham'));
    
    if (!tactic) {
      console.error('❌ Tottenham tactic not found!');
      return;
    }

    console.log(`📊 Team: ${team.name} (${team._id})`);
    console.log(`📊 Tactic: ${tactic.name} - ${tactic.formation} (${tactic._id})`);
    console.log('');

    // Assign tactic to team
    await client.mutation(api.teams.update, {
      id: team._id,
      updates: {
        tacticId: tactic._id,
      },
    });

    console.log('✅ Tactic assigned successfully!');

  } catch (error) {
    console.error('❌ Error:', error);
  }
}

// Run the assignment
assignTacticToTeam().catch(console.error);
