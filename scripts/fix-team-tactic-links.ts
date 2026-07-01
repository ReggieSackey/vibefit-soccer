/**
 * Fix Team-Tactic Bi-directional Links
 * 
 * Updates teams with their tacticId to establish proper relationship
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function fixTeamTacticLinks() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🔗 FIXING TEAM-TACTIC LINKS');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');

  try {
    // Get all tactics
    const tactics = await client.query(api.tactics.list, {});
    console.log(`Found ${tactics.length} tactics`);
    console.log('');

    let updated = 0;
    let skipped = 0;

    // Update each team with its tacticId
    for (const tactic of tactics) {
      if (!tactic.teamId) {
        console.log(`⚠️  Skipping tactic "${tactic.name}" - no teamId`);
        skipped++;
        continue;
      }

      try {
        // Get the team
        const team = await client.query(api.teams.get, { id: tactic.teamId });
        
        if (!team) {
          console.log(`⚠️  Team not found for tactic "${tactic.name}"`);
          skipped++;
          continue;
        }

        // Update team with tacticId
        await client.mutation(api.teams.update, {
          id: tactic.teamId,
          tacticId: tactic._id,
        });

        console.log(`✅ ${team.name} → ${tactic.name}`);
        updated++;
      } catch (error) {
        console.error(`❌ Failed to update team for tactic "${tactic.name}":`, error);
        skipped++;
      }
    }

    console.log('');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  ✅ COMPLETE!');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');
    console.log(`Updated: ${updated} teams`);
    console.log(`Skipped: ${skipped} tactics`);
    console.log('');

  } catch (error) {
    console.error('');
    console.error('❌ ERROR:', error);
    console.error('');
    throw error;
  }
}

// Run
fixTeamTacticLinks()
  .then(() => {
    console.log('🎉 All team-tactic links fixed!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });

