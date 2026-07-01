import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function showProfile() {
  const players: any[] = await client.query(api.players.list);
  const saka = players.find((p: any) => p.name === 'Bukayo Saka');
  
  const profiles: any[] = await client.query(api.profiles.getByPlayer, {
    playerId: saka._id,
  });

  const profile = profiles[0];

  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  📋 BUKAYO SAKA PROFILE - ACTUAL DATABASE RECORD');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');
  console.log(`Profile ID: ${profile._id}`);
  console.log(`Player ID: ${profile.playerId}`);
  console.log(`Season ID: ${profile.seasonId}`);
  console.log(`Team ID: ${profile.teamId}`);
  console.log('');
  
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  METRICS.TOTALS');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');
  console.log(`minutes: ${profile.metrics.totals.minutes}`);
  console.log(`appearances: ${profile.metrics.totals.appearances}`);
  console.log(`goals: ${profile.metrics.totals.goals}`);
  console.log(`assists: ${profile.metrics.totals.assists}`);
  console.log('');
  
  console.log('metrics.totals.additional (composite):');
  console.log(`  Total keys: ${Object.keys(profile.metrics.totals.additional).length}`);
  console.log('');
  
  // Show sample stats
  const sampleStats = [
    'xg', 'npxg', 'xg_assist',
    'shots', 'shots_on_target', 'average_shot_distance',
    'passes', 'progressive_passes', 'assisted_shots',
    'tackles', 'tackles_won', 'interceptions',
    'touches', 'take_ons_won', 'carries', 'progressive_carries',
    'sca', 'gca', 'sca_passes_live',
  ];
  
  console.log('Sample composite stats:');
  for (const stat of sampleStats) {
    if (profile.metrics.totals.additional[stat] !== undefined) {
      console.log(`  ${stat}: ${profile.metrics.totals.additional[stat].toFixed(2)}`);
    }
  }
  console.log('');
  
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  METRICS.PER90');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');
  console.log(`goals: ${profile.metrics.per90.goals}`);
  console.log(`assists: ${profile.metrics.per90.assists}`);
  console.log('');
  
  console.log('metrics.per90.additional:');
  console.log(`  Total keys: ${Object.keys(profile.metrics.per90.additional).length}`);
  console.log('');
  
  console.log('Sample per90 stats:');
  for (const stat of ['progressive_passes', 'take_ons_won', 'touches', 'xg', 'sca']) {
    if (profile.metrics.per90.additional[stat] !== undefined) {
      console.log(`  ${stat}: ${profile.metrics.per90.additional[stat].toFixed(2)}`);
    }
  }
  console.log('');
  
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  METRICS.TOTALS.ADDITIONAL._META');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');
  
  const meta = profile.metrics.totals.additional._meta;
  
  console.log('Competition Breakdown:');
  for (const comp of meta.competitionBreakdown) {
    console.log(`  ${comp.competition} (weight: ${comp.weight}):`);
    console.log(`    Minutes: ${comp.stats.minutes}`);
    console.log(`    Stats count: ${Object.keys(comp.stats).length}`);
    console.log(`    Sample: goals=${comp.stats.goals}, progressive_passes=${comp.stats.progressive_passes || 0}`);
  }
  console.log('');
  
  console.log('Data Quality:');
  console.log(`  Total Competitions: ${meta.dataQuality.totalCompetitions}`);
  console.log(`  Total Minutes: ${meta.dataQuality.totalMinutes}`);
  console.log(`  Primary Competition: ${meta.dataQuality.primaryCompetition}`);
  console.log('');
  
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  ✅ FOR FIT CALCULATIONS, ACCESS:');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');
  console.log('Totals:');
  console.log('  player.metrics.totals.minutes');
  console.log('  player.metrics.totals.goals');
  console.log('  player.metrics.totals.additional.progressive_passes');
  console.log('  player.metrics.totals.additional.take_ons_won');
  console.log('  player.metrics.totals.additional.{any_stat}');
  console.log('');
  console.log('Per90:');
  console.log('  player.metrics.per90.goals');
  console.log('  player.metrics.per90.additional.progressive_passes');
  console.log('  player.metrics.per90.additional.{any_stat}');
  console.log('');
}

showProfile().catch(console.error);

