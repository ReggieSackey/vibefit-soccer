/**
 * Clean Empty Profiles
 * 
 * Delete all profiles that have no data (minutes: undefined, empty stats)
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function cleanEmptyProfiles() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🧹 CLEANING: Empty Profiles');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');

  try {
    // Get current season
    const seasons = await client.query(api.seasons.list, {});
    const currentSeason = seasons.find((s: any) => s.year === '2025/2026');
    
    if (!currentSeason) {
      console.error('❌ 2025/2026 season not found!');
      return;
    }

    // Get all profiles for this season
    const profiles = await client.query(api.profiles.listBySeason, {
      seasonId: currentSeason._id,
    });

    console.log(`📊 Total profiles: ${profiles.length}`);

    // Find empty profiles
    const emptyProfiles = profiles.filter(p => 
      !p.metrics?.totals?.minutes || 
      p.metrics?.totals?.minutes === 0 ||
      !p.metrics?.per90 ||
      Object.keys(p.metrics?.per90 || {}).length === 0
    );

    console.log(`📊 Empty profiles: ${emptyProfiles.length}`);

    if (emptyProfiles.length === 0) {
      console.log('✅ No empty profiles found!');
      return;
    }

    // Delete empty profiles
    console.log('🗑️  Deleting empty profiles...');
    
    for (let i = 0; i < emptyProfiles.length; i++) {
      const profile = emptyProfiles[i];
      try {
        await client.mutation(api.profiles.remove, {
          id: profile._id,
        });
        
        if ((i + 1) % 50 === 0) {
          console.log(`   Deleted ${i + 1}/${emptyProfiles.length} profiles...`);
        }
      } catch (error) {
        console.error(`   ❌ Failed to delete profile ${profile._id}: ${error}`);
      }
    }

    console.log(`✅ Deleted ${emptyProfiles.length} empty profiles!`);

  } catch (error) {
    console.error('❌ Error:', error);
  }
}

// Run the cleanup
cleanEmptyProfiles().catch(console.error);
