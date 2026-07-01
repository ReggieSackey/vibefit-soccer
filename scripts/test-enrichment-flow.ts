/**
 * TEST ENRICHMENT FLOW - COMPLETE
 * 
 * Tests complete enrichment flow for:
 * 1. Burnley (CREATE - new team) - COMPLETE flow
 * 2. Arsenal (UPDATE - existing team) - COMPLETE flow
 */

import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import * as cheerio from "cheerio";
import { config } from "dotenv";
import * as path from "path";

config({ path: path.join(process.cwd(), ".env.local") });

const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL || process.env.CONVEX_URL!;
const FOOTBALL_DATA_API_KEY = process.env.FOOTBALL_DATA_API_KEY!;

if (!CONVEX_URL || !FOOTBALL_DATA_API_KEY) {
  throw new Error("Missing environment variables");
}

const client = new ConvexHttpClient(CONVEX_URL);

const RATE_LIMIT_MS = 7000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const BURNLEY = {
  canonical: "Burnley",
  fbrefId: "943e8050",
  footballDataId: 328,
  league: "Premier League"
};

const ARSENAL = {
  canonical: "Arsenal",
  fbrefId: "18bb7c10",
  footballDataId: 57,
  league: "Premier League"
};

const DEFAULT_ROLES_4_3_3 = [
  { id: "lcb", position: "CB", label: "LCB", keyAttributes: [], defaultX: 0.2, defaultY: 0.35 },
  { id: "rcb", position: "CB", label: "RCB", keyAttributes: [], defaultX: 0.2, defaultY: 0.65 },
  { id: "lb", position: "LB", label: "LB", keyAttributes: [], defaultX: 0.3, defaultY: 0.1 },
  { id: "rb", position: "RB", label: "RB", keyAttributes: [], defaultX: 0.3, defaultY: 0.9 },
  { id: "cdm", position: "DM", label: "CDM", keyAttributes: [], defaultX: 0.4, defaultY: 0.5 },
  { id: "lcm", position: "CM", label: "LCM", keyAttributes: [], defaultX: 0.5, defaultY: 0.35 },
  { id: "rcm", position: "CM", label: "RCM", keyAttributes: [], defaultX: 0.5, defaultY: 0.65 },
  { id: "lw", position: "LW", label: "LW", keyAttributes: [], defaultX: 0.7, defaultY: 0.1 },
  { id: "rw", position: "RW", label: "RW", keyAttributes: [], defaultX: 0.7, defaultY: 0.9 },
  { id: "st", position: "ST", label: "ST", keyAttributes: [], defaultX: 0.8, defaultY: 0.5 },
];

async function scrapeMatchLogStats(fbrefId: string, category: string) {
  const url = `https://fbref.com/en/squads/${fbrefId}/2025-2026/matchlogs/all_comps/${category}/`;
  const response = await fetch(url);
  
  if (!response.ok) {
    throw new Error(`Failed to fetch ${category}: ${response.statusText}`);
  }
  
  const html = await response.text();
  const $ = cheerio.load(html);
  
  const stats: any = {};
  
  $('table[id^="matchlogs_for"] tfoot tr td[data-stat]').each((_, cell) => {
    const stat = $(cell).attr('data-stat');
    const value = $(cell).text().trim();
    if (stat && value && !value.includes('incomplete')) {
      const numValue = parseFloat(value);
      if (!isNaN(numValue)) {
        stats[stat] = numValue;
      }
    }
  });
  
  await sleep(RATE_LIMIT_MS);
  return stats;
}

async function scrapePlayerStats(fbrefId: string) {
  const url = `https://fbref.com/en/players/${fbrefId}/`;
  const response = await fetch(url);
  const html = await response.text();
  const $ = cheerio.load(html);
  
  let dob = "", height = "", weight = "", imageUrl = "";
  let foot: "L" | "R" | "B" = "R";
  const positions: string[] = [];
  
  // JSON-LD for DOB
  const jsonLd = $('script[type="application/ld+json"]').html();
  if (jsonLd) {
    try {
      const data = JSON.parse(jsonLd);
      dob = data.birthDate || "";
    } catch (e) {}
  }
  
  // Extract from paragraphs
  $("p").each((_, p) => {
    const text = $(p).text();
    
    // Height/weight
    const hwMatch = text.match(/(\d+cm)[^\d]*(\d+kg)/);
    if (hwMatch) {
      height = hwMatch[1];
      weight = hwMatch[2];
    }
    
    // Foot
    if (text.includes("Footed:")) {
      const footMatch = text.match(/Footed:\s*(\w+)/);
      if (footMatch) {
        const footText = footMatch[1].toLowerCase();
        if (footText.includes("left")) foot = "L";
        else if (footText.includes("right")) foot = "R";
        else if (footText.includes("both")) foot = "B";
      }
    }
    
    // Positions
    if (text.includes("Position:")) {
      const posText = text.split("Position:")[1].split("▪")[0].trim();
      const posMatches = posText.match(/[A-Z]{2}/g);
      if (posMatches) {
        positions.push(...posMatches);
      }
    }
  });
  
  // Image
  const imgSrc = $(".media-item img").first().attr("src");
  if (imgSrc) {
    imageUrl = imgSrc.startsWith("http") ? imgSrc : `https://fbref.com${imgSrc}`;
  }
  
  // Extract ALL stats from standard table
  const stats: any = { totals: {}, per90: {} };
  
  $('table[id^="stats_standard"] tbody tr').each((_, row) => {
    const $row = $(row);
    const season = $row.find('[data-stat="season"]').text();
    
    if (season.includes("2025-2026")) {
      // Totals
      stats.totals.minutes = parseInt($row.find('[data-stat="minutes"]').text()) || 0;
      stats.totals.appearances = parseInt($row.find('[data-stat="games"]').text()) || 0;
      stats.totals.goals = parseInt($row.find('[data-stat="goals"]').text()) || 0;
      stats.totals.assists = parseInt($row.find('[data-stat="assists"]').text()) || 0;
      stats.totals.yellowCards = parseInt($row.find('[data-stat="cards_yellow"]').text()) || 0;
      stats.totals.redCards = parseInt($row.find('[data-stat="cards_red"]').text()) || 0;
      
      // Per90 (FBref calculated)
      stats.per90.goals = parseFloat($row.find('[data-stat="goals_per90"]').text()) || 0;
      stats.per90.assists = parseFloat($row.find('[data-stat="assists_per90"]').text()) || 0;
    }
  });
  
  await sleep(RATE_LIMIT_MS);
  
  return { dob, height, weight, foot, positions, imageUrl, stats };
}

async function calculateTacticalSliders(fbrefId: string) {
  console.log("      📥 Scraping all match logs...");
  
  const defense = await scrapeMatchLogStats(fbrefId, "defense");
  console.log(`         Defense: ${Object.keys(defense).length} stats`);
  
  const shooting = await scrapeMatchLogStats(fbrefId, "shooting");
  console.log(`         Shooting: ${Object.keys(shooting).length} stats`);
  
  const passing = await scrapeMatchLogStats(fbrefId, "passing");
  console.log(`         Passing: ${Object.keys(passing).length} stats`);
  
  const passingTypes = await scrapeMatchLogStats(fbrefId, "passing_types");
  console.log(`         Passing Types: ${Object.keys(passingTypes).length} stats`);
  
  const gca = await scrapeMatchLogStats(fbrefId, "gca");
  console.log(`         GCA: ${Object.keys(gca).length} stats`);
  
  // Calculate detailed sliders
  const sliders: any = {
    // Core sliders
    press: 0.5,
    directness: 0.5,
    width: 0.5,
    restDefenseRisk: 0.5,
    
    // Detailed pressing
    pressing: {
      high: defense.tackles_att_3rd && defense.tackles ? defense.tackles_att_3rd / defense.tackles : 0,
      mid: defense.tackles_mid_3rd && defense.tackles ? defense.tackles_mid_3rd / defense.tackles : 0,
      low: defense.tackles_def_3rd && defense.tackles ? defense.tackles_def_3rd / defense.tackles : 0,
      success: defense.tackles_won && defense.tackles ? defense.tackles_won / defense.tackles : 0,
    },
    
    // Attack metrics
    attack: {
      shotVolume: shooting.shots || 0,
      shotQuality: shooting.xg && shooting.shots ? shooting.xg / shooting.shots : 0,
      accuracy: shooting.shots_on_target_pct || 0,
      xG: shooting.xg || 0,
      crosses: passingTypes.crosses || 0,
      throughBalls: passingTypes.through_balls || 0,
    },
    
    // Buildup metrics
    buildup: {
      passCompletion: passing.passes_pct || 0,
      totalPasses: passing.passes || 0,
      progressive: passing.passes_progressive_distance || 0,
      longPasses: passing.passes_long || 0,
      intoFinalThird: passing.passes_into_final_third || 0,
      intoPenaltyArea: passing.passes_into_penalty_area || 0,
    },
    
    // Creativity
    creativity: {
      sca: gca.sca || 0,
      gca: gca.gca || 0,
      scaPasses: gca.sca_passes || 0,
      scaDribbles: gca.sca_dribbles || 0,
    },
    
    // Defense metrics
    defense: {
      tackles: defense.tackles || 0,
      tacklesWon: defense.tackles_won || 0,
      blocks: defense.blocks || 0,
      interceptions: defense.interceptions || 0,
      clearances: defense.clearances || 0,
    },
  };
  
  // Calculate core sliders from detailed data
  sliders.press = Math.min(1, (sliders.pressing.high * 1.5 + sliders.pressing.mid) / 2);
  sliders.width = Math.min(1, (passingTypes.crosses || 0) / 50); // Normalize
  sliders.directness = passing.passes_long && passing.passes ? 
    Math.min(1, (passing.passes_long / passing.passes) * 3) : 0.5;
  
  console.log(`      📊 Calculated sliders:`);
  console.log(`         Press: ${sliders.press.toFixed(2)}`);
  console.log(`         Directness: ${sliders.directness.toFixed(2)}`);
  console.log(`         Width: ${sliders.width.toFixed(2)}`);
  
  return sliders;
}

async function testCreateBurnley() {
  console.log("\n" + "=".repeat(70));
  console.log("🧪 TEST 1: CREATE BURNLEY (New Team) - COMPLETE FLOW");
  console.log("=".repeat(70));
  
  // Fetch football-data team
  console.log("\n📡 Step 1: Fetch football-data.org...");
  const fdResponse = await fetch(`https://api.football-data.org/v4/teams/${BURNLEY.footballDataId}`, {
    headers: { "X-Auth-Token": FOOTBALL_DATA_API_KEY },
  });
  const fdTeam = await fdResponse.json();
  await sleep(RATE_LIMIT_MS);
  
  console.log(`   ✅ Coach: ${fdTeam.coach?.name}`);
  console.log(`   ✅ Short name: ${fdTeam.shortName}`);
  console.log(`   ✅ Crest: ${fdTeam.crest}`);
  
  // Create manager
  console.log("\n👔 Step 2: Create manager...");
  const managerId = await client.mutation(api.managers.upsertByName, {
    name: fdTeam.coach.name,
    nationality: fdTeam.coach.nationality || undefined,
    dob: fdTeam.coach.dateOfBirth || undefined,
  });
  console.log(`   ✅ Manager ID: ${managerId}`);
  
  // Create team
  console.log("\n🏴 Step 3: Create team...");
  const teamId = await client.mutation(api.teams.upsertByExternalId, {
    source: "football-data",
    externalId: BURNLEY.footballDataId.toString(),
    name: BURNLEY.canonical,
    shortName: fdTeam.shortName || undefined,
    league: BURNLEY.league,
    country: "England",
    logoUrl: fdTeam.crest || undefined,
    managerId: managerId || undefined,
  });
  console.log(`   ✅ Team ID: ${teamId}`);
  
  // Get season
  const season = await client.query(api.seasons.getByYearComp, {
    year: "2025/2026",
    comp: "Premier League"
  });
  
  // Scrape FBref for ONE player
  console.log("\n🔍 Step 4: Scrape FBref team page for player...");
  const teamPageResponse = await fetch(`https://fbref.com/en/squads/${BURNLEY.fbrefId}/2025-2026/`);
  const teamHtml = await teamPageResponse.text();
  const $team = cheerio.load(teamHtml);
  
  let testPlayer: any = null;
  $team('table[id^="stats_standard"] tbody tr').first().each((_, row) => {
    const $row = $team(row);
    const playerLink = $row.find('th[data-stat="player"] a');
    if (playerLink.length > 0) {
      const href = playerLink.attr("href");
      const name = playerLink.text().trim();
      const match = href?.match(/\/players\/([a-f0-9]+)\//);
      if (match) {
        testPlayer = {
          name,
          fbrefId: match[1],
        };
      }
    }
  });
  await sleep(RATE_LIMIT_MS);
  
  console.log(`   ✅ Found: ${testPlayer.name} (${testPlayer.fbrefId})`);
  
  // Scrape player page
  console.log("\n👤 Step 5: Scrape player page for COMPLETE stats...");
  const playerData = await scrapePlayerStats(testPlayer.fbrefId);
  
  console.log(`   ✅ DOB: ${playerData.dob}`);
  console.log(`   ✅ Height/Weight: ${playerData.height}, ${playerData.weight}`);
  console.log(`   ✅ Foot: ${playerData.foot}`);
  console.log(`   ✅ Positions: ${playerData.positions.join(", ")}`);
  console.log(`   ✅ Image: ${playerData.imageUrl ? "Yes" : "No"}`);
  console.log(`   ✅ Stats: ${playerData.stats.totals.minutes}min, ${playerData.stats.totals.goals}g, ${playerData.stats.totals.assists}a`);
  
  // Create player
  console.log("\n💾 Step 6: Create player...");
  const playerId = await client.mutation(api.players.upsertByExternalId, {
    source: "fbref",
    externalId: testPlayer.fbrefId,
    name: testPlayer.name,
    dob: playerData.dob || undefined,
    height: playerData.height || undefined,
    weight: playerData.weight || undefined,
    foot: playerData.foot,
    positions: playerData.positions.length > 0 ? playerData.positions : ["MF"],
    imageUrl: playerData.imageUrl || undefined,
  });
  console.log(`   ✅ Player ID: ${playerId}`);
  
  // Create profile with REAL stats
  console.log("\n📊 Step 7: Create profile with real stats...");
  const profileId = await client.mutation(api.profiles.create, {
    playerId,
    seasonId: season._id,
    teamId,
    metrics: {
      totals: {
        minutes: playerData.stats.totals.minutes,
        appearances: playerData.stats.totals.appearances,
        goals: playerData.stats.totals.goals,
        assists: playerData.stats.totals.assists,
        additional: {
          yellowCards: playerData.stats.totals.yellowCards,
          redCards: playerData.stats.totals.redCards,
        }
      },
      per90: {
        goals: playerData.stats.per90.goals,
        assists: playerData.stats.per90.assists,
      },
    },
  });
  console.log(`   ✅ Profile ID: ${profileId}`);
  console.log(`   ✅ Stats: ${playerData.stats.totals.minutes}min, ${playerData.stats.totals.goals}g/${playerData.stats.totals.assists}a`);
  
  // Calculate tactical sliders from match logs
  console.log("\n🎯 Step 8: Calculate tactical sliders from match logs...");
  const sliders = await calculateTacticalSliders(BURNLEY.fbrefId);
  
  // Create tactic with COMPLETE data
  console.log("\n⚽ Step 9: Create tactic with detailed sliders...");
  const tacticId = await client.mutation(api.tactics.create, {
    name: `${BURNLEY.canonical} 2025/26`,
    teamId,
    managerId: managerId || undefined,
    formation: "4-3-3", // TODO: Get from formation frequency
    sliders,
    inPossessionShape: "4-3-3", // TODO: Get from match analysis
    outOfPossessionShape: "4-4-2", // TODO: Get from match analysis
    roles: DEFAULT_ROLES_4_3_3,
  });
  console.log(`   ✅ Tactic ID: ${tacticId}`);
  
  // Update team with tacticId link
  console.log("\n🔗 Step 10: Link team to tactic...");
  await client.mutation(api.teams.update, {
    id: teamId,
    tacticId,
  });
  console.log(`   ✅ Team updated with tacticId link`);
  
  console.log("\n" + "=".repeat(70));
  console.log("✅ BURNLEY CREATE TEST COMPLETE");
  console.log("=".repeat(70));
  
  return { teamId, managerId, playerId, profileId, tacticId };
}

async function testUpdateArsenal() {
  console.log("\n" + "=".repeat(70));
  console.log("🧪 TEST 2: UPDATE ARSENAL (Existing Team) - COMPLETE FLOW");
  console.log("=".repeat(70));
  
  // Find existing Arsenal
  console.log("\n🔍 Step 1: Find Arsenal...");
  const teams = await client.query(api.teams.list, {});
  const arsenalTeam = teams.find(t => t.name === "Arsenal");
  if (!arsenalTeam) throw new Error("Arsenal not found!");
  console.log(`   ✅ Team ID: ${arsenalTeam._id}`);
  
  // Update team with short name from football-data
  console.log("\n📡 Step 2: Update team metadata...");
  const fdResponse = await fetch(`https://api.football-data.org/v4/teams/${ARSENAL.footballDataId}`, {
    headers: { "X-Auth-Token": FOOTBALL_DATA_API_KEY },
  });
  const fdTeam = await fdResponse.json();
  await sleep(RATE_LIMIT_MS);
  
  await client.mutation(api.teams.update, {
    id: arsenalTeam._id,
    shortName: fdTeam.shortName,
  });
  console.log(`   ✅ Short name updated: ${fdTeam.shortName}`);
  
  // Get one Arsenal player
  console.log("\n👤 Step 3: Get Arsenal player to update...");
  const season = await client.query(api.seasons.getByYearComp, {
    year: "2025/2026",
    comp: "Premier League"
  });
  
  const profiles = await client.query(api.teams.getSquad, {
    teamId: arsenalTeam._id,
    seasonId: season._id,
  });
  
  const testProfile = profiles[0];
  const testPlayer = testProfile.player;
  const fbrefExt = testPlayer.external.find((ext: any) => ext.source === "fbref");
  
  console.log(`   ✅ Player: ${testPlayer.name} (${fbrefExt.externalId})`);
  
  // Scrape player page
  console.log("\n📥 Step 4: Scrape player for enrichment...");
  const playerData = await scrapePlayerStats(fbrefExt.externalId);
  
  console.log(`   ✅ DOB: ${playerData.dob}`);
  console.log(`   ✅ Height/Weight: ${playerData.height}, ${playerData.weight}`);
  console.log(`   ✅ Image: ${playerData.imageUrl ? "Yes" : "No"}`);
  
  // Update player
  console.log("\n💾 Step 5: Update player...");
  await client.mutation(api.players.upsertByExternalId, {
    source: "fbref",
    externalId: fbrefExt.externalId,
    name: testPlayer.name,
    dob: playerData.dob || undefined,
    height: playerData.height || undefined,
    weight: playerData.weight || undefined,
    foot: testPlayer.foot,
    positions: testPlayer.positions,
    imageUrl: playerData.imageUrl || undefined,
  });
  console.log(`   ✅ Player updated`);
  
  // Update profile
  console.log("\n📊 Step 6: Update profile with real stats...");
  await client.mutation(api.profiles.updateMetrics, {
    id: testProfile._id,
    metrics: {
      totals: {
        minutes: playerData.stats.totals.minutes,
        appearances: playerData.stats.totals.appearances,
        goals: playerData.stats.totals.goals,
        assists: playerData.stats.totals.assists,
        additional: {
          yellowCards: playerData.stats.totals.yellowCards,
          redCards: playerData.stats.totals.redCards,
        }
      },
      per90: {
        goals: playerData.stats.per90.goals,
        assists: playerData.stats.per90.assists,
      },
    },
  });
  console.log(`   ✅ Profile updated with ${playerData.stats.totals.minutes}min stats`);
  
  // Calculate tactical sliders
  console.log("\n🎯 Step 7: Calculate tactical sliders...");
  const sliders = await calculateTacticalSliders(ARSENAL.fbrefId);
  
  // Update tactic
  console.log("\n⚽ Step 8: Update tactic...");
  const tactics = await client.query(api.tactics.list, {});
  const arsenalTactic = tactics.find(t => t.name.includes("Arsenal"));
  if (!arsenalTactic) throw new Error("Arsenal tactic not found!");
  
  await client.mutation(api.tactics.update, {
    id: arsenalTactic._id,
    name: "Arsenal 2025/26",
    teamId: arsenalTeam._id,
    sliders,
    inPossessionShape: "4-2-3-1", // TODO: Get from formation frequency
    outOfPossessionShape: "4-4-2", // TODO: Get from match analysis
  });
  console.log(`   ✅ Tactic updated`);
  
  // Update team with tacticId
  console.log("\n🔗 Step 9: Link team to tactic...");
  await client.mutation(api.teams.update, {
    id: arsenalTeam._id,
    tacticId: arsenalTactic._id,
  });
  console.log(`   ✅ Team linked to tactic`);
  
  console.log("\n" + "=".repeat(70));
  console.log("✅ ARSENAL UPDATE TEST COMPLETE");
  console.log("=".repeat(70));
}

async function main() {
  try {
    await testCreateBurnley();
    await testUpdateArsenal();
    
    console.log("\n" + "=".repeat(70));
    console.log("✅ ALL TESTS PASSED - READY FOR MEGA ENRICHMENT");
    console.log("=".repeat(70));
    
  } catch (error: any) {
    console.error("\n❌ TEST FAILED:", error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

main();
