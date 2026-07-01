/**
 * Fix Fake Player Stats
 * 
 * Updates fake/test player stats to be more realistic for their positions
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

// Realistic per90 stats by position
const POSITION_STATS = {
  // Generic positions (fallbacks)
  DF: {
    // Generic defender (mix of CB/LB/RB)
    tackles_per90: 2.5,
    interceptions_per90: 2.0,
    clearances_per90: 3.8,
    blocks_per90: 1.0,
    passes_per90: 60.0,
    passes_completed_per90: 53.0,
    prog_passes_per90: 3.8,
    touches_def_3rd_per90: 30.0,
    touches_mid_3rd_per90: 12.0,
    touches_att_3rd_per90: 4.0,
    aerial_won_per90: 3.2,
    aerial_lost_per90: 1.0,
    goals_per90: 0.15,
    shots_per90: 0.6,
    shots_on_target_per90: 0.2,
    npxg_per90: 0.1,
    xg_per90: 0.1,
    assists_per90: 0.3,
    gca_per90: 1.0,
    sca_per90: 1.8,
    successful_dribbles_per90: 1.2,
  },
  
  MF: {
    // Generic midfielder (mix of CM/DM/CAM)
    tackles_per90: 2.5,
    interceptions_per90: 2.2,
    passes_per90: 68.0,
    passes_completed_per90: 60.0,
    prog_passes_per90: 6.5,
    key_passes_per90: 2.2,
    touches_mid_3rd_per90: 25.0,
    touches_att_3rd_per90: 12.0,
    touches_def_3rd_per90: 8.0,
    successful_dribbles_per90: 2.5,
    goals_per90: 0.4,
    shots_per90: 1.9,
    shots_on_target_per90: 0.8,
    npxg_per90: 0.35,
    xg_per90: 0.35,
    assists_per90: 0.5,
    gca_per90: 1.9,
    sca_per90: 3.8,
  },
  
  FW: {
    // Generic forward (mix of ST/CF/LW/RW)
    tackles_per90: 0.7,
    interceptions_per90: 0.6,
    passes_per90: 40.0,
    passes_completed_per90: 33.0,
    prog_passes_per90: 2.5,
    key_passes_per90: 1.8,
    touches_att_3rd_per90: 25.0,
    touches_mid_3rd_per90: 10.0,
    touches_def_3rd_per90: 2.5,
    successful_dribbles_per90: 3.5,
    goals_per90: 1.0,
    shots_per90: 4.0,
    shots_on_target_per90: 1.8,
    npxg_per90: 0.7,
    xg_per90: 0.7,
    assists_per90: 0.5,
    gca_per90: 2.0,
    sca_per90: 4.0,
  },
  
  GK: {
    // Goalkeeper stats (distribution, sweeping, errors)
    prog_passes_per90: 2.5,
    passes_final_third_per90: 8.0,
    touches_def_3rd_per90: 45.0,
    touches_mid_3rd_per90: 5.0,
    touches_att_3rd_per90: 0.5,
    clearances_per90: 3.2,
    pressures_per90: 1.8,
    switches_per90: 4.5,
    errors_per90: 0.3,
    carries_per90: 2.1,
    // Remove outfield stats
    goals_per90: 0,
    shots_per90: 0,
    shots_on_target_per90: 0,
    npxg_per90: 0,
    xg_per90: 0,
    assists_per90: 0,
    gca_per90: 0,
    sca_per90: 0,
    successful_dribbles_per90: 0,
  },
  
  CB: {
    // Center back stats (defensive, aerial, passing)
    tackles_per90: 2.8,
    interceptions_per90: 2.1,
    clearances_per90: 4.5,
    blocks_per90: 1.2,
    passes_per90: 65.0,
    passes_completed_per90: 58.0,
    prog_passes_per90: 3.2,
    touches_def_3rd_per90: 35.0,
    touches_mid_3rd_per90: 8.0,
    touches_att_3rd_per90: 1.0,
    aerial_won_per90: 3.8,
    aerial_lost_per90: 1.2,
    // Remove attacking stats
    goals_per90: 0.1,
    shots_per90: 0.3,
    shots_on_target_per90: 0.1,
    npxg_per90: 0.05,
    xg_per90: 0.05,
    assists_per90: 0.2,
    gca_per90: 0.8,
    sca_per90: 1.2,
    successful_dribbles_per90: 0.4,
  },
  
  LB: {
    // Left back stats (defensive + attacking)
    tackles_per90: 2.1,
    interceptions_per90: 1.8,
    clearances_per90: 2.8,
    passes_per90: 55.0,
    passes_completed_per90: 48.0,
    prog_passes_per90: 4.2,
    crosses_per90: 2.8,
    touches_def_3rd_per90: 25.0,
    touches_mid_3rd_per90: 15.0,
    touches_att_3rd_per90: 8.0,
    successful_dribbles_per90: 1.8,
    // Moderate attacking stats
    goals_per90: 0.2,
    shots_per90: 0.8,
    shots_on_target_per90: 0.3,
    npxg_per90: 0.15,
    xg_per90: 0.15,
    assists_per90: 0.4,
    gca_per90: 1.2,
    sca_per90: 2.1,
  },
  
  RB: {
    // Right back stats (same as LB)
    tackles_per90: 2.1,
    interceptions_per90: 1.8,
    clearances_per90: 2.8,
    passes_per90: 55.0,
    passes_completed_per90: 48.0,
    prog_passes_per90: 4.2,
    crosses_per90: 2.8,
    touches_def_3rd_per90: 25.0,
    touches_mid_3rd_per90: 15.0,
    touches_att_3rd_per90: 8.0,
    successful_dribbles_per90: 1.8,
    goals_per90: 0.2,
    shots_per90: 0.8,
    shots_on_target_per90: 0.3,
    npxg_per90: 0.15,
    xg_per90: 0.15,
    assists_per90: 0.4,
    gca_per90: 1.2,
    sca_per90: 2.1,
  },
  
  LWB: {
    // Left wing back (more attacking than LB)
    tackles_per90: 1.8,
    interceptions_per90: 1.5,
    clearances_per90: 2.2,
    passes_per90: 50.0,
    passes_completed_per90: 42.0,
    prog_passes_per90: 5.8,
    crosses_per90: 4.2,
    touches_def_3rd_per90: 20.0,
    touches_mid_3rd_per90: 18.0,
    touches_att_3rd_per90: 12.0,
    successful_dribbles_per90: 2.8,
    goals_per90: 0.3,
    shots_per90: 1.2,
    shots_on_target_per90: 0.5,
    npxg_per90: 0.25,
    xg_per90: 0.25,
    assists_per90: 0.6,
    gca_per90: 1.8,
    sca_per90: 3.2,
  },
  
  RWB: {
    // Right wing back (same as LWB)
    tackles_per90: 1.8,
    interceptions_per90: 1.5,
    clearances_per90: 2.2,
    passes_per90: 50.0,
    passes_completed_per90: 42.0,
    prog_passes_per90: 5.8,
    crosses_per90: 4.2,
    touches_def_3rd_per90: 20.0,
    touches_mid_3rd_per90: 18.0,
    touches_att_3rd_per90: 12.0,
    successful_dribbles_per90: 2.8,
    goals_per90: 0.3,
    shots_per90: 1.2,
    shots_on_target_per90: 0.5,
    npxg_per90: 0.25,
    xg_per90: 0.25,
    assists_per90: 0.6,
    gca_per90: 1.8,
    sca_per90: 3.2,
  },
  
  CM: {
    // Central midfielder (balanced)
    tackles_per90: 2.2,
    interceptions_per90: 1.9,
    passes_per90: 70.0,
    passes_completed_per90: 62.0,
    prog_passes_per90: 6.8,
    key_passes_per90: 1.8,
    touches_mid_3rd_per90: 25.0,
    touches_att_3rd_per90: 12.0,
    touches_def_3rd_per90: 8.0,
    successful_dribbles_per90: 2.2,
    goals_per90: 0.4,
    shots_per90: 1.8,
    shots_on_target_per90: 0.7,
    npxg_per90: 0.35,
    xg_per90: 0.35,
    assists_per90: 0.5,
    gca_per90: 1.8,
    sca_per90: 3.5,
  },
  
  DM: {
    // Defensive midfielder (more defensive)
    tackles_per90: 3.2,
    interceptions_per90: 2.8,
    clearances_per90: 2.1,
    passes_per90: 75.0,
    passes_completed_per90: 68.0,
    prog_passes_per90: 8.2,
    key_passes_per90: 1.2,
    touches_mid_3rd_per90: 30.0,
    touches_att_3rd_per90: 8.0,
    touches_def_3rd_per90: 12.0,
    successful_dribbles_per90: 1.5,
    goals_per90: 0.2,
    shots_per90: 1.2,
    shots_on_target_per90: 0.4,
    npxg_per90: 0.15,
    xg_per90: 0.15,
    assists_per90: 0.3,
    gca_per90: 1.2,
    sca_per90: 2.8,
  },
  
  CAM: {
    // Attacking midfielder (creative)
    tackles_per90: 1.2,
    interceptions_per90: 1.0,
    passes_per90: 60.0,
    passes_completed_per90: 52.0,
    prog_passes_per90: 4.8,
    key_passes_per90: 3.2,
    touches_mid_3rd_per90: 20.0,
    touches_att_3rd_per90: 18.0,
    touches_def_3rd_per90: 5.0,
    successful_dribbles_per90: 3.8,
    goals_per90: 0.6,
    shots_per90: 2.8,
    shots_on_target_per90: 1.2,
    npxg_per90: 0.45,
    xg_per90: 0.45,
    assists_per90: 0.8,
    gca_per90: 2.8,
    sca_per90: 5.2,
  },
  
  LW: {
    // Left winger (attacking)
    tackles_per90: 0.8,
    interceptions_per90: 0.6,
    passes_per90: 45.0,
    passes_completed_per90: 38.0,
    prog_passes_per90: 3.2,
    key_passes_per90: 2.2,
    crosses_per90: 3.8,
    touches_att_3rd_per90: 22.0,
    touches_mid_3rd_per90: 15.0,
    touches_def_3rd_per90: 3.0,
    successful_dribbles_per90: 4.8,
    goals_per90: 0.8,
    shots_per90: 3.2,
    shots_on_target_per90: 1.4,
    npxg_per90: 0.55,
    xg_per90: 0.55,
    assists_per90: 0.6,
    gca_per90: 2.2,
    sca_per90: 4.8,
  },
  
  RW: {
    // Right winger (same as LW)
    tackles_per90: 0.8,
    interceptions_per90: 0.6,
    passes_per90: 45.0,
    passes_completed_per90: 38.0,
    prog_passes_per90: 3.2,
    key_passes_per90: 2.2,
    crosses_per90: 3.8,
    touches_att_3rd_per90: 22.0,
    touches_mid_3rd_per90: 15.0,
    touches_def_3rd_per90: 3.0,
    successful_dribbles_per90: 4.8,
    goals_per90: 0.8,
    shots_per90: 3.2,
    shots_on_target_per90: 1.4,
    npxg_per90: 0.55,
    xg_per90: 0.55,
    assists_per90: 0.6,
    gca_per90: 2.2,
    sca_per90: 4.8,
  },
  
  ST: {
    // Striker (finishing focused)
    tackles_per90: 0.5,
    interceptions_per90: 0.4,
    passes_per90: 35.0,
    passes_completed_per90: 28.0,
    prog_passes_per90: 1.8,
    key_passes_per90: 1.2,
    touches_att_3rd_per90: 28.0,
    touches_mid_3rd_per90: 8.0,
    touches_def_3rd_per90: 2.0,
    successful_dribbles_per90: 2.8,
    goals_per90: 1.2,
    shots_per90: 4.8,
    shots_on_target_per90: 2.2,
    npxg_per90: 0.85,
    xg_per90: 0.85,
    assists_per90: 0.4,
    gca_per90: 1.8,
    sca_per90: 3.2,
  },
  
  CF: {
    // Center forward (more creative than ST)
    tackles_per90: 0.6,
    interceptions_per90: 0.5,
    passes_per90: 40.0,
    passes_completed_per90: 32.0,
    prog_passes_per90: 2.8,
    key_passes_per90: 2.2,
    touches_att_3rd_per90: 25.0,
    touches_mid_3rd_per90: 12.0,
    touches_def_3rd_per90: 3.0,
    successful_dribbles_per90: 3.2,
    goals_per90: 1.0,
    shots_per90: 4.2,
    shots_on_target_per90: 1.8,
    npxg_per90: 0.75,
    xg_per90: 0.75,
    assists_per90: 0.6,
    gca_per90: 2.2,
    sca_per90: 4.2,
  },
};

async function fixFakeStats() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🔧 FIXING FAKE PLAYER STATS');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');

  try {
    // Get all players
    const players = await client.query(api.players.list, {});
    console.log(`Found ${players.length} players`);

    // Get current season
    const seasons = await client.query(api.seasons.list, {});
    const currentSeason = seasons[0];

    let updated = 0;
    let skipped = 0;

    for (const player of players) {
      if (!player.positions || player.positions.length === 0) {
        console.log(`⏭️  ${player.name}: No positions defined`);
        skipped++;
        continue;
      }

      // Get primary position
      const primaryPosition = player.positions[0];
      
      // Get realistic stats for this position
      const realisticStats = POSITION_STATS[primaryPosition as keyof typeof POSITION_STATS];
      
      if (!realisticStats) {
        console.log(`⚠️  ${player.name}: No stats template for position ${primaryPosition}`);
        skipped++;
        continue;
      }

      // Get player profile
      const profile = await client.query(api.profiles.getByPlayerSeason, {
        playerId: player._id,
        seasonId: currentSeason._id
      });

      if (!profile) {
        console.log(`⚠️  ${player.name}: No profile found`);
        skipped++;
        continue;
      }

      // Update per90 stats
      const updatedPer90 = {
        ...profile.metrics?.per90,
        ...realisticStats
      };

      // Update profile
      await client.mutation(api.profiles.updateMetrics, {
        id: profile._id,
        metrics: {
          ...profile.metrics,
          per90: updatedPer90
        }
      });

      console.log(`✅ ${player.name} (${primaryPosition}): Updated stats`);
      updated++;
    }

    console.log('');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  ✅ COMPLETE!');
    console.log('═══════════════════════════════════════════════════════════');
    console.log(`Updated: ${updated} players`);
    console.log(`Skipped: ${skipped} players`);
    console.log('');

  } catch (error) {
    console.error('');
    console.error('❌ ERROR:', error);
    console.error('');
    throw error;
  }
}

// Run
fixFakeStats()
  .then(() => {
    console.log('🎉 Fake stats fixed!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
