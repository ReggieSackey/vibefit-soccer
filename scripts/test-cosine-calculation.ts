/**
 * Test cosine calculation in detail
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function testCosine() {
  try {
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

    const teamWithTactic = await client.query(api.teams.getWithTactic, { id: manUtd._id });
    if (!teamWithTactic?.tactic) return;

    const tactic = teamWithTactic.tactic;
    const squad = await client.query(api.teams.getSquad, {
      teamId: manUtd._id,
      seasonId: currentSeason._id
    });

    const profile = squad.find((p: any) => 
      p.player?.name?.toLowerCase().includes('ligt')
    );

    if (!profile || !profile.player) return;

    const playerData = await client.query(api.fitness.getFitData.getPlayersForFit, {
      playerIds: [profile.player._id],
      seasonId: currentSeason._id,
    });

    if (playerData.length === 0) return;

    const fitData = playerData[0]!;
    
    const tacticData = await client.query(api.fitness.getFitData.getTacticRoles, {
      tacticId: tactic._id,
    });

    const { getFormationRoleWeights } = await import('../convex/fitness/roleWeightsPer90');
    const roleWeightsMap = getFormationRoleWeights(
      tacticData.roles,
      tacticData.formation
    );

    const role = roleWeightsMap.get('rcb');
    if (!role) return;

    // Test cosine manually
    const { _internal } = await import('../convex/fitness/fitCalculatorPer90');
    const { adjustWeights } = _internal;
    
    const adjustedWeights = adjustWeights(role.baseW, tactic.sliders, 'rcb');
    
    console.log(`\n🧮 Cosine Calculation for ${fitData.name} → RCB\n`);
    console.log(`Role weights (adjusted):`);
    Object.entries(adjustedWeights).forEach(([k, v]) => {
      const playerValue = _internal.getPlayerStat(fitData.per90, k);
      console.log(`   ${k}: weight=${v.toFixed(3)}, player=${playerValue.toFixed(3)}`);
    });
    
    // Calculate manually
    const keys = Object.keys(adjustedWeights);
    let dot = 0, nw = 0, np = 0;
    
    for (const k of keys) {
      const w = adjustedWeights[k] ?? 0;
      const p = _internal.getPlayerStat(fitData.per90, k);
      dot += w * p;
      nw += w * w;
      np += p * p;
    }
    
    const EPS = 1e-6;
    const cos = dot / (Math.sqrt(nw) + EPS) / (Math.sqrt(np) + EPS);
    const normalized = (cos + 1) / 2;
    
    console.log(`\n📊 Calculation:`);
    console.log(`   Dot product: ${dot.toFixed(3)}`);
    console.log(`   ||weights||: ${Math.sqrt(nw).toFixed(3)}`);
    console.log(`   ||player||: ${Math.sqrt(np).toFixed(3)}`);
    console.log(`   Cosine: ${cos.toFixed(3)}`);
    console.log(`   Normalized: ${normalized.toFixed(3)}`);
    
    // Check penalties
    const { penalties: penaltiesFn } = _internal;
    const player = {
      id: fitData.id,
      name: fitData.name,
      team: fitData.team,
      minutes: fitData.minutes,
      per90: fitData.per90,
      foot: fitData.foot,
      positions: fitData.positions,
    };
    
    const penaltyMult = penaltiesFn(player, role);
    console.log(`\n⚠️  Penalties:`);
    console.log(`   Minutes: ${fitData.minutes} (${fitData.minutes < 600 ? '0.6x' : fitData.minutes < 1200 ? '0.85x' : '1.0x'})`);
    console.log(`   Position match: ${role.position && fitData.positions?.includes(role.position) ? '✅' : '❌'}`);
    console.log(`   Total penalty multiplier: ${penaltyMult.toFixed(3)}`);
    
    const finalFit = Math.max(0, Math.min(1, normalized * penaltyMult));
    console.log(`\n🎯 Final Fit: ${normalized.toFixed(3)} × ${penaltyMult.toFixed(3)} = ${finalFit.toFixed(3)} (${(finalFit * 100).toFixed(1)}%)`);

  } catch (error: any) {
    console.error('❌ ERROR:', error);
  }
}

testCosine()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });







