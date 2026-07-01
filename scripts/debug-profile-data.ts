/**
 * Debug Profile Data Structure
 * 
 * Check the actual profile data in the database
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function debugProfileData() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🔍 DEBUG: Profile Data Structure');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');

  try {
    // Get current season first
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
    console.log(`📊 Total profiles in database: ${profiles.length}`);
    console.log('');

    // Check first few profiles
    for (let i = 0; i < Math.min(3, profiles.length); i++) {
      const profile = profiles[i];
      console.log(`🎯 Profile ${i + 1}: ${profile.player?.name || 'Unknown'}`);
      console.log(`   Profile ID: ${profile._id}`);
      console.log(`   Player ID: ${profile.playerId}`);
      console.log(`   Season ID: ${profile.seasonId}`);
      console.log(`   Minutes: ${profile.minutes}`);
      console.log(`   Total stats keys: ${Object.keys(profile.total || {}).length}`);
      console.log(`   Per90 stats keys: ${Object.keys(profile.per90 || {}).length}`);
      
      // Show some sample data
      if (profile.total && Object.keys(profile.total).length > 0) {
        console.log('   Sample total stats:');
        const sampleKeys = Object.keys(profile.total).slice(0, 5);
        sampleKeys.forEach(key => {
          console.log(`     ${key}: ${profile.total[key]}`);
        });
      }
      
      if (profile.per90 && Object.keys(profile.per90).length > 0) {
        console.log('   Sample per90 stats:');
        const sampleKeys = Object.keys(profile.per90).slice(0, 5);
        sampleKeys.forEach(key => {
          console.log(`     ${key}: ${profile.per90[key]}`);
        });
      }
      
      console.log('');
    }

    // Check if there are any profiles with data
    const profilesWithData = profiles.filter(p => 
      p.minutes && p.minutes > 0 && 
      p.total && Object.keys(p.total).length > 0
    );
    
    console.log(`📊 Profiles with actual data: ${profilesWithData.length}`);
    
    if (profilesWithData.length > 0) {
      const sampleProfile = profilesWithData[0];
      console.log(`🎯 Sample profile with data: ${sampleProfile.player?.name}`);
      console.log(`   Minutes: ${sampleProfile.minutes}`);
      console.log(`   Total stats: ${Object.keys(sampleProfile.total).length}`);
      console.log(`   Per90 stats: ${Object.keys(sampleProfile.per90).length}`);
    }

  } catch (error) {
    console.error('❌ Error:', error);
  }
}

// Run the debug
debugProfileData().catch(console.error);
