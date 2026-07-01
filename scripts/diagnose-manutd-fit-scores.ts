/**
 * Comprehensive Fit Score Diagnosis for Manchester United
 * 
 * Traces through the exact calculation to understand why scores are so low
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

// Players from the screenshot with their expected roles
const LINEUP = [
  { name: 'Onana', role: 'gk', position: 'GK' },
  { name: 'Dorgu', role: 'lb', position: 'LB' },
  { name: 'Shaw', role: 'lcb', position: 'CB' },
  { name: 'Ligt', role: 'rcb', position: 'CB' },
  { name: 'Yoro', role: 'rb', position: 'RB' },
  { name: 'Casemiro', role: 'cdm', position: 'CDM' },
  { name: 'Fernandes', role: 'cm', position: 'CM' },
  { name: 'Diallo', role: 'cm', position: 'CM' },
  { name: 'Cunha', role: 'lw', position: 'LW' },
  { name: 'Šeško', role: 'cf', position: 'CF' },
  { name: 'Mbeumo', role: 'rw', position: 'RW' },
];

async function diagnoseFitScores() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🔬 FIT SCORE DIAGNOSIS: Manchester United');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');

  try {
    // 1. Get Manchester United
    const teams = await client.query(api.teams.list, {});
    const manUtd = teams.find((t: any) => 
      t.name === 'Manchester Utd' || 
      t.name === 'Manchester United' ||
      t.name === 'Manchester United FC'
    );
    
    if (!manUtd) {
      console.error('❌ Manchester United not found!');
      console.log('Available teams:');
      teams.slice(0, 10).forEach((t: any) => console.log(`  - ${t.name}`));
      return;
    }

    console.log(`✅ Found: ${manUtd.name} (${manUtd._id})`);

    // 2. Get current season
    const seasons = await client.query(api.seasons.list, {});
    const currentSeason = seasons[0];
    
    if (!currentSeason) {
      console.error('❌ No season found!');
      return;
    }

    console.log(`✅ Season: ${currentSeason.year} (${currentSeason._id})`);

    // 3. Get team with tactic
    const teamWithTactic = await client.query(api.teams.getWithTactic, { id: manUtd._id });
    
    if (!teamWithTactic?.tactic) {
      console.error('❌ No tactic found for Manchester United!');
      return;
    }

    const tactic = teamWithTactic.tactic;
    console.log(`✅ Tactic: ${tactic.name}`);
    console.log(`   Formation: ${tactic.formation}`);
    console.log('');

    // 4. Get squad
    const squad = await client.query(api.teams.getSquad, {
      teamId: manUtd._id,
      seasonId: currentSeason._id
    });

    console.log(`👥 Squad Size: ${squad.length}`);
    console.log('');

    // 5. For each player in the lineup, trace the calculation
    for (const lineupPlayer of LINEUP) {
      console.log('═══════════════════════════════════════════════════════════');
      console.log(`🔍 ${lineupPlayer.name} → ${lineupPlayer.role.toUpperCase()} (${lineupPlayer.position})`);
      console.log('═══════════════════════════════════════════════════════════');
      
      // Find player in squad (fuzzy match)
      const profile = squad.find((p: any) => {
        const playerName = p.player?.name?.toLowerCase() || '';
        const targetName = lineupPlayer.name.toLowerCase();
        return playerName.includes(targetName) || targetName.includes(playerName);
      });

      if (!profile || !profile.player) {
        console.log(`❌ Player ${lineupPlayer.name} not found in squad`);
        console.log('');
        continue;
      }

      const player = profile.player;
      console.log(`✅ Found: ${player.name}`);
      console.log(`   Positions: ${player.positions?.join(', ') || 'None'}`);
      console.log(`   Minutes: ${profile.metrics?.totals?.minutes || 0}`);
      console.log('');

      // Get player fit data (this is what the calculator uses)
      const playerData = await client.query(api.fitness.getFitData.getPlayersForFit, {
        playerIds: [player._id],
        seasonId: currentSeason._id,
      });

      if (playerData.length === 0) {
        console.log(`❌ No fit data found for ${player.name}`);
        console.log('   This means profile.metrics.per90.additional is empty or missing');
        console.log('');
        continue;
      }

      const fitData = playerData[0];
      console.log(`📊 Fit Data Retrieved:`);
      console.log(`   Per90 stats available: ${Object.keys(fitData.per90).length}`);
      console.log(`   Per90 stat keys: ${Object.keys(fitData.per90).slice(0, 10).join(', ')}...`);
      console.log('');

      // Show actual per90 stats structure
      console.log(`📈 Player's Actual Per90 Stats (first 15):`);
      const per90Entries = Object.entries(fitData.per90).slice(0, 15);
      per90Entries.forEach(([key, value]) => {
        if (typeof value === 'number') {
          console.log(`   ${key}: ${value.toFixed(3)}`);
        }
      });
      if (Object.keys(fitData.per90).length > 15) {
        console.log(`   ... and ${Object.keys(fitData.per90).length - 15} more`);
      }
      console.log('');

      // Get role weights to see what stats are expected
      const tacticData = await client.query(api.fitness.getFitData.getTacticRoles, {
        tacticId: tactic._id,
      });

      const { getFormationRoleWeights } = await import('../convex/fitness/roleWeightsPer90');
      const roleWeightsMap = getFormationRoleWeights(
        tacticData.roles,
        tacticData.formation
      );

      const role = roleWeightsMap.get(lineupPlayer.role);
      if (!role) {
        console.log(`❌ Role ${lineupPlayer.role} not found in formation ${tacticData.formation}`);
        console.log(`   Available roles: ${Array.from(roleWeightsMap.keys()).join(', ')}`);
        console.log('');
        continue;
      }

      console.log(`⚽ Role Weights for ${role.label}:`);
      const weightEntries = Object.entries(role.baseW);
      weightEntries.forEach(([key, weight]) => {
        const hasStat = key in fitData.per90;
        const statValue = fitData.per90[key] || 0;
        const marker = hasStat ? '✅' : '❌';
        console.log(`   ${marker} ${key}: weight=${weight.toFixed(3)}, value=${statValue.toFixed(3)}`);
      });
      console.log('');

      // Calculate overlap
      const expectedKeys = Object.keys(role.baseW);
      const presentKeys = expectedKeys.filter(k => {
        const value = fitData.per90[k];
        return value !== undefined && value !== null && Number.isFinite(value);
      });
      const overlap = expectedKeys.length > 0 ? presentKeys.length / expectedKeys.length : 0;

      console.log(`📊 STAT OVERLAP ANALYSIS:`);
      console.log(`   Expected stats: ${expectedKeys.length}`);
      console.log(`   Present stats: ${presentKeys.length}`);
      console.log(`   Overlap: ${(overlap * 100).toFixed(1)}%`);
      console.log('');
      
      if (overlap < 0.3) {
        console.log(`⚠️  CRITICAL: Overlap < 30% - score will be multiplied by ${overlap.toFixed(3)}!`);
        console.log(`   Missing stats: ${expectedKeys.filter(k => !(k in fitData.per90)).join(', ')}`);
        console.log('');
      }

      // Now calculate the actual fit
      try {
        const fitResult = await client.action(api.fitness.calculateLineupFit.calculateSinglePlayerFit, {
          playerId: player._id,
          roleId: lineupPlayer.role,
          tacticId: tactic._id,
          seasonId: currentSeason._id
        });

        console.log(`🎯 CALCULATED FIT SCORE: ${(fitResult.fit * 100).toFixed(1)}%`);
        console.log('');

        // Check penalties
        let penaltyInfo = '';
        if (fitData.minutes < 600) {
          penaltyInfo += `   ⚠️  Minutes penalty: ${fitData.minutes} < 600 → 0.6x multiplier\n`;
        } else if (fitData.minutes < 1200) {
          penaltyInfo += `   ⚠️  Minutes penalty: ${fitData.minutes} < 1200 → 0.85x multiplier\n`;
        }
        
        if (role.side && role.side !== 'any' && fitData.foot) {
          const wantsLeft = role.side === 'L';
          const hasCorrectFoot = wantsLeft ? 
            (fitData.foot === 'L' || fitData.foot === 'B') : 
            (fitData.foot === 'R' || fitData.foot === 'B');
          if (!hasCorrectFoot) {
            penaltyInfo += `   ⚠️  Foot mismatch: ${fitData.foot} footed on ${role.side} side → 0.92x multiplier\n`;
          }
        }

        if (role.position && fitData.positions && !fitData.positions.includes(role.position)) {
          penaltyInfo += `   ⚠️  Position mismatch: ${fitData.positions.join(', ')} doesn't include ${role.position} → 0.9x multiplier\n`;
        }

        if (penaltyInfo) {
          console.log(`⚠️  APPLIED PENALTIES:`);
          console.log(penaltyInfo);
        } else {
          console.log(`✅ No penalties applied`);
        }

      } catch (error: any) {
        console.log(`❌ Error calculating fit: ${error.message}`);
        console.log('');
      }

      console.log('');
    }

    console.log('');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  🎯 SUMMARY');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');
    console.log('Key findings:');
    console.log('1. Check if profile.metrics.per90.additional contains the expected stat keys');
    console.log('2. Check overlap percentage - if <30%, score gets crushed by overlap multiplier');
    console.log('3. Check if stat key names match between role weights and stored data');
    console.log('4. Verify minutes played (affects penalty multiplier)');
    console.log('');

  } catch (error: any) {
    console.error('');
    console.error('❌ ERROR:', error);
    console.error('');
    throw error;
  }
}

// Run
diagnoseFitScores()
  .then(() => {
    console.log('🎉 Diagnosis complete!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });







