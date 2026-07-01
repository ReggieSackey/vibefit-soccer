/**
 * Examine Profile Structure
 * 
 * Look at one actual profile record to understand the data structure
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function examineProfileStructure() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🔍 EXAMINE: Profile Data Structure');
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

    // Get Tottenham team
    const teams = await client.query(api.teams.list, {});
    const team = teams.find((t: any) => t.name === 'Tottenham');
    
    if (!team) {
      console.error('❌ Tottenham not found!');
      return;
    }

    // Get squad players
    const squad = await client.query(api.teams.getSquad, {
      teamId: team._id,
      seasonId: currentSeason._id,
    });

    // Find a player with good minutes
    const playerWithData = squad.find((p: any) => 
      p.player?.name?.toLowerCase().includes('vicario') || // Goalkeeper with good minutes
      p.player?.name?.toLowerCase().includes('romero') ||   // Defender
      p.player?.name?.toLowerCase().includes('son')         // Forward
    );

    if (!playerWithData) {
      console.error('❌ No suitable player found!');
      return;
    }

    console.log(`🎯 Examining player: ${playerWithData.player.name}`);
    console.log(`🎯 Profile ID: ${playerWithData._id}`);
    console.log('');

    // Get the actual profile data
    const profile = await client.query(api.profiles.get, {
      id: playerWithData._id,
    });

    if (!profile) {
      console.error('❌ Profile not found!');
      return;
    }

    console.log('📊 PROFILE STRUCTURE:');
    console.log('====================');
    console.log(`ID: ${profile._id}`);
    console.log(`Player ID: ${profile.playerId}`);
    console.log(`Season ID: ${profile.seasonId}`);
    console.log(`Team ID: ${profile.teamId}`);
    console.log('');

    console.log('📊 METRICS STRUCTURE:');
    console.log('====================');
    console.log(`metrics exists: ${!!profile.metrics}`);
    
    if (profile.metrics) {
      console.log(`metrics.totals exists: ${!!profile.metrics.totals}`);
      console.log(`metrics.per90 exists: ${!!profile.metrics.per90}`);
      
      if (profile.metrics.totals) {
        console.log(`metrics.totals.minutes: ${profile.metrics.totals.minutes}`);
        console.log(`metrics.totals.goals: ${profile.metrics.totals.goals}`);
        console.log(`metrics.totals.additional exists: ${!!profile.metrics.totals.additional}`);
        
        if (profile.metrics.totals.additional) {
          const additionalKeys = Object.keys(profile.metrics.totals.additional);
          console.log(`metrics.totals.additional keys: ${additionalKeys.length}`);
          console.log(`Sample keys: ${additionalKeys.slice(0, 10).join(', ')}`);
        }
      }
      
      if (profile.metrics.per90) {
        console.log(`metrics.per90.goals: ${profile.metrics.per90.goals}`);
        console.log(`metrics.per90.additional exists: ${!!profile.metrics.per90.additional}`);
        
        if (profile.metrics.per90.additional) {
          const additionalKeys = Object.keys(profile.metrics.per90.additional);
          console.log(`metrics.per90.additional keys: ${additionalKeys.length}`);
          console.log(`Sample keys: ${additionalKeys.slice(0, 10).join(', ')}`);
          
          // Show some actual per90 values
          console.log('Sample per90 values:');
          const sampleKeys = additionalKeys.slice(0, 5);
          sampleKeys.forEach(key => {
            const value = profile.metrics.per90.additional[key];
            console.log(`  ${key}: ${value}`);
          });
        }
      }
    }

    console.log('');
    console.log('📊 RAW PROFILE OBJECT KEYS:');
    console.log('============================');
    const profileKeys = Object.keys(profile);
    console.log(`Top-level keys: ${profileKeys.join(', ')}`);

  } catch (error) {
    console.error('❌ Error:', error);
  }
}

// Run the examination
examineProfileStructure().catch(console.error);
