/**
 * Debug Manchester United Fit Scores
 * 
 * Investigates why the 3-4-3 formation has unrealistically low fit scores
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function debugManUtdFits() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🔍 DEBUG: Manchester United Fit Scores');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');

  try {
    // Get Manchester United team
    const teams = await client.query(api.teams.list, {});
    const manUtd = teams.find((t: any) => t.name === 'Manchester Utd' || t.name === 'Manchester United FC');
    
    if (!manUtd) {
      console.error('❌ Manchester United not found!');
      console.log('Available teams:');
      teams.forEach((t: any) => console.log(`  - ${t.name}`));
      return;
    }

    console.log(`✅ Found: ${manUtd.name} (${manUtd._id})`);

    // Get current season
    const seasons = await client.query(api.seasons.list, {});
    const currentSeason = seasons[0];
    
    if (!currentSeason) {
      console.error('❌ No season found!');
      return;
    }

    console.log(`✅ Season: ${currentSeason.year} (${currentSeason._id})`);

    // Get team with tactic
    const teamWithTactic = await client.query(api.teams.getWithTactic, { id: manUtd._id });
    
    if (!teamWithTactic?.tactic) {
      console.error('❌ No tactic found for Manchester United!');
      return;
    }

    const tactic = teamWithTactic.tactic;
    console.log(`✅ Tactic: ${tactic.name}`);
    console.log(`   Formation: ${tactic.formation}`);
    console.log(`   Roles: ${tactic.roles.length} defined`);
    
    // Display tactical sliders
    console.log('\n📊 Tactical Sliders:');
    if (tactic.sliders) {
      console.log(`   Press: ${tactic.sliders.press?.toFixed(3) || 'N/A'}`);
      console.log(`   Directness: ${tactic.sliders.directness?.toFixed(3) || 'N/A'}`);
      console.log(`   Width: ${tactic.sliders.width?.toFixed(3) || 'N/A'}`);
      console.log(`   Rest Defense Risk: ${tactic.sliders.restDefenseRisk?.toFixed(3) || 'N/A'}`);
    } else {
      console.log('   ❌ No sliders found!');
    }

    // Display role definitions
    console.log('\n⚽ Role Definitions:');
    tactic.roles.forEach((role: any) => {
      console.log(`   ${role.id}: ${role.label} (${role.position})`);
      console.log(`     Key Attributes: ${role.keyAttributes?.join(', ') || 'None'}`);
      console.log(`     Position: (${role.defaultX?.toFixed(2)}, ${role.defaultY?.toFixed(2)})`);
    });

    // Get squad
    const squad = await client.query(api.teams.getSquad, {
      teamId: manUtd._id,
      seasonId: currentSeason._id
    });

    console.log(`\n👥 Squad Size: ${squad.length}`);

    // Find specific players from the screenshot
    const targetPlayers = ['Lammens', 'Šeško', 'Cunha', 'Diallo', 'Dorgu', 'Shaw', 'Casemiro', 'Fernandes'];
    
    console.log('\n🔍 Target Player Analysis:');
    for (const targetName of targetPlayers) {
      const player = squad.find((p: any) => p.player?.name?.includes(targetName));
      
      if (player) {
        console.log(`\n   ${player.player.name} (${player.player.positions?.join(', ') || 'No positions'})`);
        console.log(`   Minutes: ${player.metrics?.totals?.minutes || 0}`);
        
        // Show per90 stats
        if (player.metrics?.per90) {
          const per90 = player.metrics.per90;
          console.log(`   Per90 Stats (sample):`);
          const sampleStats = Object.entries(per90).slice(0, 10);
          sampleStats.forEach(([key, value]) => {
            if (typeof value === 'number') {
              console.log(`     ${key}: ${value.toFixed(2)}`);
            }
          });
        } else {
          console.log(`   ❌ No per90 stats found!`);
        }
      } else {
        console.log(`   ❌ ${targetName}: Not found in squad`);
      }
    }

    // Test fit calculation for a few players
    console.log('\n🧪 Testing Fit Calculations:');
    
    // Get a few test players
    const testPlayers = squad.slice(0, 3);
    
    for (const profile of testPlayers) {
      if (!profile.player) continue;
      
      console.log(`\n   Testing ${profile.player.name}:`);
      
      // Find a suitable role for this player
      const suitableRole = tactic.roles.find((role: any) => 
        role.position === profile.player.positions?.[0] || 
        (role.position === 'GK' && profile.player.positions?.includes('GK')) ||
        (role.position !== 'GK' && !profile.player.positions?.includes('GK'))
      );
      
      if (suitableRole) {
        try {
          const fitResult = await client.action(api.fitness.calculateLineupFit.calculateSinglePlayerFit, {
            playerId: profile.player._id,
            roleId: suitableRole.id,
            tacticId: tactic._id,
            seasonId: currentSeason._id
          });
          
          console.log(`     Role: ${suitableRole.label} (${suitableRole.position})`);
          console.log(`     Fit: ${(fitResult.fit * 100).toFixed(1)}%`);
          console.log(`     Player Name: ${fitResult.playerName}`);
          console.log(`     Role Name: ${fitResult.roleName}`);
          
        } catch (error) {
          console.log(`     ❌ Error calculating fit: ${error}`);
        }
      } else {
        console.log(`     ⚠️  No suitable role found for ${profile.player.positions?.[0]}`);
      }
    }

  } catch (error) {
    console.error('');
    console.error('❌ ERROR:', error);
    console.error('');
    throw error;
  }
}

// Run
debugManUtdFits()
  .then(() => {
    console.log('\n🎉 Debug complete!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
