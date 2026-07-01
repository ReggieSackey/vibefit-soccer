/**
 * Debug script to investigate why Šeško is getting 0 fit score
 */

import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function debugSeskoFit() {
  console.log("🔍 Debugging Šeško fit calculation...\n");

  try {
    // Find Šeško
    const allPlayers = await client.query(api.players.list, {});
    const sesko = allPlayers.find((p: any) => 
      p.name?.toLowerCase().includes('šeško') ||
      p.name?.toLowerCase().includes('sesko')
    );

    if (!sesko) {
      console.log("❌ Šeško not found");
      return;
    }

    console.log(`✅ Found: ${sesko.name} (${sesko._id})`);
    console.log(`   Positions: ${sesko.positions?.join(', ') || 'None'}`);
    console.log(`   Minutes: ${sesko.minutes || 0}\n`);

    // Get his profile
    const profiles = await client.query(api.profiles.list, {});
    const seskoProfile = profiles.find((p: any) => p.playerId === sesko._id);

    if (!seskoProfile) {
      console.log("❌ No profile found for Šeško");
      return;
    }

    console.log(`📊 Profile found:`);
    console.log(`   Season: ${seskoProfile.seasonId}`);
    console.log(`   Per90 stats keys: ${Object.keys(seskoProfile.metrics?.per90 || {}).length}`);
    
    const per90 = seskoProfile.metrics?.per90 || {};
    console.log(`   Direct per90 keys: ${Object.keys(per90).filter(k => k !== 'additional').join(', ')}`);
    
    if (per90.additional && typeof per90.additional === 'object') {
      const additional = per90.additional as Record<string, any>;
      console.log(`   Additional stats: ${Object.keys(additional).slice(0, 10).join(', ')}... (${Object.keys(additional).length} total)`);
    }

    // Get a tactic
    const tactics = await client.query(api.tactics.list, {});
    if (tactics.length === 0) {
      console.log("❌ No tactics found");
      return;
    }

    const tactic = tactics[0];
    console.log(`\n🎯 Testing with tactic: ${tactic.name} (${tactic.formation})`);

    // Get season
    const seasons = await client.query(api.seasons.list, {});
    const season = seasons[0];
    if (!season) {
      console.log("❌ No seasons found");
      return;
    }

    // Try to calculate fit for ST role
    console.log(`\n🧮 Calculating fit for ST role...`);
    try {
      const result = await client.action(api.fitness.calculateLineupFit.calculateFit, {
        lineup: [{ roleId: 'st', playerId: sesko._id }],
        tacticId: tactic._id,
        seasonId: season._id,
      });

      const seskoFit = result.roleFits.find((rf: any) => rf.playerId === sesko._id);
      if (seskoFit) {
        console.log(`\n✅ Fit Result:`);
        console.log(`   Fit: ${(seskoFit.fit * 100).toFixed(1)}%`);
        console.log(`   Dimensions:`, seskoFit.dimensions);
        console.log(`   Breakdown:`, seskoFit.breakdown);
      } else {
        console.log(`\n❌ Šeško not found in results!`);
        console.log(`   Results:`, result.roleFits.map((rf: any) => `${rf.playerName}: ${(rf.fit * 100).toFixed(1)}%`));
      }
    } catch (error: any) {
      console.log(`\n❌ Error calculating fit:`, error.message);
      console.log(`   Stack:`, error.stack);
    }

    // Also try single player fit
    console.log(`\n🧮 Calculating single player fit...`);
    try {
      const singleResult = await client.action(api.fitness.calculateLineupFit.calculateSinglePlayerFit, {
        playerId: sesko._id,
        roleId: 'st',
        tacticId: tactic._id,
        seasonId: season._id,
      });

      console.log(`\n✅ Single Player Fit Result:`);
      console.log(`   Fit: ${(singleResult.fit * 100).toFixed(1)}%`);
      console.log(`   Player: ${singleResult.playerName}`);
      console.log(`   Role: ${singleResult.roleName}`);
    } catch (error: any) {
      console.log(`\n❌ Error calculating single fit:`, error.message);
      console.log(`   Stack:`, error.stack);
    }

  } catch (error: any) {
    console.error("❌ Error:", error.message);
    console.error(error.stack);
  }
}

debugSeskoFit();




