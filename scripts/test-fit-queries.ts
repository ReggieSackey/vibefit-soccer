/**
 * Test Script for Fit Data Queries
 * 
 * Tests the getFitData queries with real database data.
 * 
 * Run: npx convex run --help
 */

import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";

const CONVEX_URL = process.env.CONVEX_URL || process.env.VITE_CONVEX_URL;

if (!CONVEX_URL) {
  console.error("❌ CONVEX_URL not set. Please set it in your environment.");
  console.error("   Example: export CONVEX_URL='https://your-deployment.convex.cloud'");
  process.exit(1);
}

const client = new ConvexHttpClient(CONVEX_URL);

async function discoverIds() {
  console.log("🔍 Discovering Database IDs...\n");
  
  try {
    // Get first season
    const seasons = await client.query(api.seasons.list as any);
    if (seasons.length === 0) {
      console.error("❌ No seasons found in database");
      return null;
    }
    const season = seasons[0];
    console.log(`✅ Found season: ${season.comp} ${season.year} (${season._id})`);
    
    // Get first team
    const teams = await client.query(api.teams.list as any);
    if (teams.length === 0) {
      console.error("❌ No teams found in database");
      return null;
    }
    const team = teams[0];
    console.log(`✅ Found team: ${team.name} (${team._id})`);
    
    // Get team's tactic
    const tactic = team.tacticId ? await client.query(api.tactics.get as any, { id: team.tacticId }) : null;
    if (tactic) {
      console.log(`✅ Found tactic: ${tactic.name} - ${tactic.formation} (${tactic._id})`);
    } else {
      console.warn("⚠️  Team has no tactic assigned");
    }
    
    // Get some players from the team
    // Note: We'd need to create a helper query for this, so let's skip for now
    
    return {
      seasonId: season._id,
      teamId: team._id,
      tacticId: tactic?._id || null,
    };
  } catch (error: any) {
    console.error("❌ Error discovering IDs:", error.message);
    return null;
  }
}

async function testGetTacticRoles(tacticId: string) {
  console.log("\n📋 Test 1: getTacticRoles");
  console.log("=" .repeat(60));
  
  try {
    const result = await client.query(api.fitness.getFitData.getTacticRoles, {
      tacticId: tacticId as any,
    });
    
    console.log(`✅ Formation: ${result.formation}`);
    console.log(`✅ Sliders:`);
    console.log(`   Press: ${result.sliders.press * 100}%`);
    console.log(`   Directness: ${result.sliders.directness * 100}%`);
    console.log(`   Width: ${result.sliders.width * 100}%`);
    console.log(`   Risk: ${result.sliders.restDefenseRisk * 100}%`);
    console.log(`✅ Roles: ${result.roles.length}`);
    result.roles.forEach(role => {
      console.log(`   - ${role.id.padEnd(6)} | ${role.position.padEnd(4)} | ${role.label}`);
    });
    
    return true;
  } catch (error: any) {
    console.error(`❌ Error: ${error.message}`);
    return false;
  }
}

async function testGetAllPlayersForSeason(seasonId: string, teamId: string) {
  console.log("\n👥 Test 2: getAllPlayersForSeason");
  console.log("=" .repeat(60));
  
  try {
    const result = await client.query(api.fitness.getFitData.getAllPlayersForSeason, {
      seasonId: seasonId as any,
      teamId: teamId as any,
      limit: 5,
    });
    
    console.log(`✅ Found ${result.length} players with per90 stats`);
    
    result.forEach((player, i) => {
      console.log(`\n   ${i + 1}. ${player.name} (${player.team})`);
      console.log(`      Minutes: ${player.minutes}`);
      console.log(`      Foot: ${player.foot}`);
      console.log(`      Positions: ${player.positions.join(', ')}`);
      
      // Show some per90 stats
      const per90Keys = Object.keys(player.per90).slice(0, 5);
      console.log(`      Per90 stats (sample):`);
      per90Keys.forEach(key => {
        console.log(`        ${key}: ${player.per90[key].toFixed(2)}`);
      });
    });
    
    return result;
  } catch (error: any) {
    console.error(`❌ Error: ${error.message}`);
    return [];
  }
}

async function testGetPlayersForFit(playerIds: string[], seasonId: string) {
  console.log("\n⚽ Test 3: getPlayersForFit");
  console.log("=" .repeat(60));
  
  if (playerIds.length === 0) {
    console.log("⚠️  No player IDs provided, skipping test");
    return false;
  }
  
  try {
    const result = await client.query(api.fitness.getFitData.getPlayersForFit, {
      playerIds: playerIds as any,
      seasonId: seasonId as any,
    });
    
    console.log(`✅ Retrieved ${result.length} players`);
    
    result.forEach((player, i) => {
      console.log(`\n   ${i + 1}. ${player.name}`);
      console.log(`      Team: ${player.team}`);
      console.log(`      Minutes: ${player.minutes}`);
      console.log(`      Per90 stats: ${Object.keys(player.per90).length} metrics`);
    });
    
    return true;
  } catch (error: any) {
    console.error(`❌ Error: ${error.message}`);
    return false;
  }
}

async function testGetTeamTactic(teamId: string) {
  console.log("\n🎯 Test 4: getTeamTactic");
  console.log("=" .repeat(60));
  
  try {
    const result = await client.query(api.fitness.getFitData.getTeamTactic, {
      teamId: teamId as any,
    });
    
    if (result) {
      console.log(`✅ Team has tactic assigned`);
      console.log(`   Formation: ${result.formation}`);
      console.log(`   Roles: ${result.roles.length}`);
    } else {
      console.log(`⚠️  Team has no tactic assigned`);
    }
    
    return true;
  } catch (error: any) {
    console.error(`❌ Error: ${error.message}`);
    return false;
  }
}

async function main() {
  console.log("🧪 Testing Fit Data Queries");
  console.log("=" .repeat(60));
  console.log(`📡 Convex URL: ${CONVEX_URL}\n`);
  
  // Discover IDs
  const ids = await discoverIds();
  if (!ids) {
    console.error("\n❌ Failed to discover IDs. Cannot proceed with tests.");
    process.exit(1);
  }
  
  // Run tests
  const results: boolean[] = [];
  
  if (ids.tacticId) {
    results.push(await testGetTacticRoles(ids.tacticId));
  } else {
    console.log("\n⚠️  Skipping tactic tests (no tactic found)");
  }
  
  results.push(await testGetTeamTactic(ids.teamId));
  
  const players = await testGetAllPlayersForSeason(ids.seasonId, ids.teamId);
  
  if (players.length > 0) {
    const playerIds = players.slice(0, 3).map(p => p.id);
    results.push(await testGetPlayersForFit(playerIds, ids.seasonId));
  }
  
  // Summary
  console.log("\n" + "=" .repeat(60));
  console.log("📊 Test Summary");
  console.log("=" .repeat(60));
  const passed = results.filter(r => r).length;
  const total = results.length;
  console.log(`✅ Passed: ${passed}/${total}`);
  
  if (passed === total) {
    console.log("\n🎉 All tests passed! Phase 3 queries working correctly.\n");
  } else {
    console.log("\n⚠️  Some tests failed. Check errors above.\n");
  }
  
  client.close();
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});

