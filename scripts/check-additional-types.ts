/**
 * Check what types of values are in the additional object
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function checkTypes() {
  try {
    // Get Manchester United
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

    const squad = await client.query(api.teams.getSquad, {
      teamId: manUtd._id,
      seasonId: currentSeason._id
    });

    const profile = squad.find((p: any) => 
      p.player?.name?.toLowerCase().includes('ligt')
    );

    if (!profile) return;

    const additional = profile.metrics?.per90?.additional;
    if (!additional) {
      console.log('❌ No additional object');
      return;
    }

    console.log(`\n📊 Analyzing additional object:`);
    console.log(`   Total keys: ${Object.keys(additional).length}`);
    
    const entries = Object.entries(additional);
    const byType: Record<string, number> = {};
    const numericEntries: Array<[string, number]> = [];
    const nonNumeric: Array<[string, any]> = [];
    
    entries.forEach(([k, v]) => {
      const type = typeof v;
      byType[type] = (byType[type] || 0) + 1;
      
      if (typeof v === 'number' && Number.isFinite(v)) {
        numericEntries.push([k, v]);
      } else {
        nonNumeric.push([k, v]);
      }
    });
    
    console.log(`   Value types: ${JSON.stringify(byType)}`);
    console.log(`   Numeric entries: ${numericEntries.length}`);
    console.log(`   Non-numeric entries: ${nonNumeric.length}`);
    
    if (nonNumeric.length > 0) {
      console.log(`\n   Non-numeric samples (first 5):`);
      nonNumeric.slice(0, 5).forEach(([k, v]) => {
        console.log(`     ${k}: ${typeof v} = ${JSON.stringify(v).slice(0, 50)}`);
      });
    }
    
    console.log(`\n   Numeric samples (first 10):`);
    numericEntries.slice(0, 10).forEach(([k, v]) => {
      console.log(`     ${k}: ${v}`);
    });
    
    // Test the extraction logic
    console.log(`\n🧪 Testing extraction:`);
    const extracted = Object.fromEntries(
      numericEntries.filter(([_, v]) => typeof v === 'number' && Number.isFinite(v))
    );
    console.log(`   Extracted keys: ${Object.keys(extracted).length}`);
    console.log(`   Has tackles: ${'tackles' in extracted}`);
    console.log(`   Has interceptions: ${'interceptions' in extracted}`);

  } catch (error: any) {
    console.error('❌ ERROR:', error);
  }
}

checkTypes()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });







