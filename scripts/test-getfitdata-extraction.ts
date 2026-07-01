/**
 * Test the extraction logic with actual data structure
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function testExtraction() {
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

    // Get squad
    const squad = await client.query(api.teams.getSquad, {
      teamId: manUtd._id,
      seasonId: currentSeason._id
    });

    // Find Ligt
    const profile = squad.find((p: any) => 
      p.player?.name?.toLowerCase().includes('ligt')
    );

    if (!profile) {
      console.error('❌ Ligt not found');
      return;
    }

    console.log('\n🧪 Testing extraction logic:');
    
    // Simulate what getFitData should do
    const per90Obj = profile.metrics?.per90;
    console.log(`   per90Obj exists: ${!!per90Obj}`);
    console.log(`   per90Obj type: ${typeof per90Obj}`);
    console.log(`   per90Obj keys: ${Object.keys(per90Obj || {}).join(', ')}`);
    
    let per90Stats: Record<string, number> | undefined;
    
    if (per90Obj && typeof per90Obj === 'object') {
      const additional = (per90Obj as any).additional;
      console.log(`   additional exists: ${!!additional}`);
      console.log(`   additional type: ${typeof additional}`);
      console.log(`   additional isArray: ${Array.isArray(additional)}`);
      
      if (additional && typeof additional === 'object' && !Array.isArray(additional)) {
        const additionalKeys = Object.keys(additional);
        console.log(`   additional keys count: ${additionalKeys.length}`);
        if (additionalKeys.length > 0) {
          per90Stats = additional as Record<string, number>;
          console.log(`   ✅ Extracted ${additionalKeys.length} stats`);
          console.log(`   Sample keys: ${additionalKeys.slice(0, 5).join(', ')}`);
          console.log(`   Has tackles: ${'tackles' in per90Stats}`);
          console.log(`   tackles value: ${per90Stats.tackles}`);
        }
      }
    }
    
    if (!per90Stats) {
      console.log('   ❌ Failed to extract stats');
    }

  } catch (error: any) {
    console.error('❌ ERROR:', error);
    console.error(error.stack);
  }
}

testExtraction()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });







