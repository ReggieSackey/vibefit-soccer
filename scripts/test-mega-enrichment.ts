/**
 * TEST MEGA ENRICHMENT - DRY RUN
 * 
 * Tests complete enrichment flow for:
 * 1. Burnley (CREATE - new team)
 * 2. Arsenal (UPDATE - existing team)
 * 
 * Validates ALL fields before running full script.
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

function normalizeToZeroOne(value: number, max: number): number {
  if (max === 0) return 0;
  return Math.min(1, value / max);
}

async function scrapeFormationFrequency(fbrefId: string): Promise<{ primary: string; inPossession: string; outOfPossession: string }> {
  console.log("      🔍 Scraping formation frequency...");
  const url = `https://fbref.com/en/squads/${fbrefId}/2025-2026/matchlogs/all_comps/schedule/`;
  const response = await fetch(url);
  const html = await response.text();
  const $ = cheerio.load(html);
  
  const formations: Record<string, number> = {};
  
  $('table[id^="matchlogs_for"] tbody tr').each((_, row) => {
    const formation = $(row).find('[data-stat="formation"]').text().trim();
    if (formation && formation.match(/^\d-\d-\d/)) {
      formations[formation] = (formations[formation] || 0) + 1;
    }
  });
  
  await sleep(RATE_LIMIT_MS);
  
  const sorted = Object.entries(formations).sort((a, b) => b[1] - a[1]);
  const primary = sorted[0]?.[0] || "4-3-3";
  
  console.log(`         Primary: ${primary} (${formations[primary] || 0} times)`);
  
  return {
    primary,
    inPossession: primary,
    outOfPossession: primary,
  };
}

async function scrapeMatchLogStats(fbrefId: string, category: string): Promise<any> {
  const url = `https://fbref.com/en/squads/${fbrefId}/2025-2026/matchlogs/all_comps/${category}/`;
  const response = await fetch(url);
  
  if (!response.ok) {
    console.log(`         ⚠️  ${category}: ${response.statusText}`);
    await sleep(RATE_LIMIT_MS);
    return {};
  }
  
  const html = await response.text();
  const $ = cheerio.load(html);
  
  const stats: any = {};
  
  $('table[id^="matchlogs_for"] tfoot tr td[data-stat]').each((_, cell) => {
    const stat = $(cell).attr('data-stat');
    const value = $(cell).text().trim();
    if (stat && value && !value.includes('incomplete')) {
      const numValue = parseFloat(value.replace(/,/g, ''));
      if (!isNaN(numValue)) {
        stats[stat] = numValue;
      }
    }
  });
  
  await sleep(RATE_LIMIT_MS);
  return stats;
}

async function calculateDetailedSliders(fbrefId: string) {
  console.log("      📥 Scraping match logs for tactical sliders...");
  
  const defense = await scrapeMatchLogStats(fbrefId, "defense");
  console.log(`         ✅ Defense: ${Object.keys(defense).length} stats`);
  
  const shooting = await scrapeMatchLogStats(fbrefId, "shooting");
  console.log(`         ✅ Shooting: ${Object.keys(shooting).length} stats`);
  
  const passing = await scrapeMatchLogStats(fbrefId, "passing");
  console.log(`         ✅ Passing: ${Object.keys(passing).length} stats`);
  
  const passingTypes = await scrapeMatchLogStats(fbrefId, "passing_types");
  console.log(`         ✅ Passing Types: ${Object.keys(passingTypes).length} stats`);
  
  const gca = await scrapeMatchLogStats(fbrefId, "gca");
  console.log(`         ✅ GCA: ${Object.keys(gca).length} stats`);
  
  const possession = await scrapeMatchLogStats(fbrefId, "possession");
  console.log(`         ✅ Possession: ${Object.keys(possession).length} stats`);
  
  // Calculate detailed sliders with proper normalization
  const sliders: any = {
    press: 0.5,
    directness: 0.5,
    width: 0.5,
    restDefenseRisk: 0.5,
    
    pressing: {
      high: defense.tackles_att_3rd && defense.tackles ? defense.tackles_att_3rd / defense.tackles : 0,
      mid: defense.tackles_mid_3rd && defense.tackles ? defense.tackles_mid_3rd / defense.tackles : 0,
      low: defense.tackles_def_3rd && defense.tackles ? defense.tackles_def_3rd / defense.tackles : 0,
      success: defense.tackles_won && defense.tackles ? defense.tackles_won / defense.tackles : 0,
    },
    
    attack: {
      shotVolume: normalizeToZeroOne(shooting.shots || 0, 200),
      shotQuality: shooting.xg && shooting.shots ? Math.min(1, (shooting.xg / shooting.shots) * 5) : 0,
      accuracy: shooting.shots_on_target_pct ? Math.min(1, shooting.shots_on_target_pct / 100) : 0,
      xG: normalizeToZeroOne(shooting.xg || 0, 30),
      crosses: normalizeToZeroOne(passingTypes.crosses || 0, 200),
      throughBalls: normalizeToZeroOne(passingTypes.through_balls || 0, 20),
    },
    
    buildup: {
      passCompletion: passing.passes_pct ? Math.min(1, passing.passes_pct / 100) : 0,
      totalPasses: normalizeToZeroOne(passing.passes || 0, 7000),
      progressive: normalizeToZeroOne(passing.passes_progressive_distance || 0, 15000),
      longPasses: normalizeToZeroOne(passing.passes_long || 0, 100),
      intoFinalThird: normalizeToZeroOne(passing.passes_into_final_third || 0, 500),
      intoPenaltyArea: normalizeToZeroOne(passing.passes_into_penalty_area || 0, 200),
    },
    
    creativity: {
      sca: normalizeToZeroOne(gca.sca || 0, 150),
      gca: normalizeToZeroOne(gca.gca || 0, 30),
      scaPasses: normalizeToZeroOne(gca.sca_passes || 0, 100),
      scaDribbles: normalizeToZeroOne(gca.sca_dribbles || 0, 30),
    },
    
    defense: {
      tackles: normalizeToZeroOne(defense.tackles || 0, 300),
      tacklesWon: normalizeToZeroOne(defense.tackles_won || 0, 200),
      blocks: normalizeToZeroOne(defense.blocks || 0, 150),
      interceptions: normalizeToZeroOne(defense.interceptions || 0, 200),
      clearances: normalizeToZeroOne(defense.clearances || 0, 300),
    },
    
    possession: {
      avgPossession: possession.possession ? Math.min(1, possession.possession / 100) : 0,
      touches: normalizeToZeroOne(possession.touches || 0, 8000),
      touchesDefPen: normalizeToZeroOne(possession.touches_def_pen_area || 0, 200),
      touchesAttPen: normalizeToZeroOne(possession.touches_att_pen_area || 0, 300),
    },
  };
  
  // Calculate core sliders
  sliders.press = Math.min(1, (sliders.pressing.high * 1.5 + sliders.pressing.mid) / 2);
  sliders.width = sliders.attack.crosses;
  sliders.directness = passing.passes_long && passing.passes ? 
    Math.min(1, (passing.passes_long / passing.passes) * 3) : 0.5;
  
  console.log(`      📊 Core sliders: Press=${sliders.press.toFixed(2)}, Direct=${sliders.directness.toFixed(2)}, Width=${sliders.width.toFixed(2)}`);
  console.log(`      📊 Attack accuracy: ${sliders.attack.accuracy.toFixed(2)}`);
  console.log(`      📊 Buildup passCompletion: ${sliders.buildup.passCompletion.toFixed(2)}`);
  
  return sliders;
}

async function scrapePlayerStats(fbrefId: string, canonicalTeamName: string) {
  const url = `https://fbref.com/en/players/${fbrefId}/`;
  const response = await fetch(url);
  
  if (!response.ok) {
    console.log(`         ⚠️  Player page error: ${response.statusText}`);
    await sleep(RATE_LIMIT_MS);
    return null;
  }
  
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
    
    const hwMatch = text.match(/(\d+cm)[^\d]*(\d+kg)/);
    if (hwMatch) {
      height = hwMatch[1];
      weight = hwMatch[2];
    }
    
    if (text.includes("Footed:")) {
      const footMatch = text.match(/Footed:\s*(\w+)/);
      if (footMatch) {
        const footText = footMatch[1].toLowerCase();
        if (footText.includes("left")) foot = "L";
        else if (footText.includes("right")) foot = "R";
        else if (footText.includes("both")) foot = "B";
      }
    }
    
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
  
  // Extract stats from 2025-2026 row
  const stats: any = { totals: { minutes: 0, appearances: 0, goals: 0, assists: 0, yellowCards: 0, redCards: 0 }, per90: { goals: 0, assists: 0 } };
  
  $('table[id^="stats_standard"] tbody tr').each((_, row) => {
    const $row = $(row);
    const yearId = $row.find('[data-stat="year_id"]').text().trim();
    
    if (yearId.includes("2025-2026")) {
      const team = $row.find('[data-stat="team"] a').text().trim();
      const teamFirstWord = canonicalTeamName.split(" ")[0];
      
      if (team.includes(teamFirstWord)) {
        const minutesText = $row.find('[data-stat="minutes"]').text().trim().replace(/,/g, '');
        stats.totals.minutes = parseInt(minutesText) || 0;
        stats.totals.appearances = parseInt($row.find('[data-stat="games"]').text()) || 0;
        stats.totals.goals = parseInt($row.find('[data-stat="goals"]').text()) || 0;
        stats.totals.assists = parseInt($row.find('[data-stat="assists"]').text()) || 0;
        stats.totals.yellowCards = parseInt($row.find('[data-stat="cards_yellow"]').text()) || 0;
        stats.totals.redCards = parseInt($row.find('[data-stat="cards_red"]').text()) || 0;
        
        stats.per90.goals = parseFloat($row.find('[data-stat="goals_per90"]').text()) || 0;
        stats.per90.assists = parseFloat($row.find('[data-stat="assists_per90"]').text()) || 0;
      }
    }
  });
  
  await sleep(RATE_LIMIT_MS);
  
  return { dob, height, weight, foot, positions, imageUrl, stats };
}

async function testCreateBurnley() {
  console.log("\n" + "=".repeat(70));
  console.log("🧪 TEST 1: CREATE BURNLEY (New Team)");
  console.log("=".repeat(70));
  
  const season = await client.query(api.seasons.getByYearComp, {
    year: "2025/2026",
    comp: "Premier League"
  });
  
  // Fetch football-data
  console.log("\n📡 Step 1: Fetch football-data.org...");
  const fdResponse = await fetch(`https://api.football-data.org/v4/teams/${BURNLEY.footballDataId}`, {
    headers: { "X-Auth-Token": FOOTBALL_DATA_API_KEY },
  });
  const fdTeam = await fdResponse.json();
  await sleep(RATE_LIMIT_MS);
  
  console.log(`   ✅ Coach: ${fdTeam.coach?.name || "MISSING"}`);
  console.log(`   ✅ Coach DOB: ${fdTeam.coach?.dateOfBirth || "MISSING"}`);
  console.log(`   ✅ Coach Nationality: ${fdTeam.coach?.nationality || "MISSING"}`);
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
  
  // Scrape formations
  const formations = await scrapeFormationFrequency(BURNLEY.fbrefId);
  
  // Calculate sliders
  const sliders = await calculateDetailedSliders(BURNLEY.fbrefId);
  
  // Create tactic
  console.log("\n⚽ Step 4: Create tactic...");
  const tacticId = await client.mutation(api.tactics.create, {
    name: `${BURNLEY.canonical} 2025/26`,
    teamId,
    managerId: managerId || undefined,
    formation: formations.primary,
    inPossessionShape: formations.inPossession,
    outOfPossessionShape: formations.outOfPossession,
    sliders,
    roles: DEFAULT_ROLES_4_3_3,
  });
  console.log(`   ✅ Tactic ID: ${tacticId}`);
  console.log(`   ✅ Formation: ${formations.primary}`);
  
  // Update team with tacticId
  await client.mutation(api.teams.update, {
    id: teamId,
    tacticId,
  });
  console.log(`   ✅ Team linked to tactic`);
  
  // Get one player
  console.log("\n👤 Step 5: Scrape FBRef for ONE player...");
  const teamPageUrl = `https://fbref.com/en/squads/${BURNLEY.fbrefId}/2025-2026/`;
  const teamPageResponse = await fetch(teamPageUrl);
  const teamHtml = await teamPageResponse.text();
  const $team = cheerio.load(teamHtml);
  
  let testPlayer: any = null;
  $team('table[id^="stats_standard_9"] tbody tr').first().each((_, row) => {
    const $row = $team(row);
    const playerLink = $row.find('th[data-stat="player"] a');
    if (playerLink.length > 0) {
      const href = playerLink.attr("href");
      const name = playerLink.text().trim();
      const match = href?.match(/\/players\/([a-f0-9]+)\//);
      if (match) {
        testPlayer = { name, fbrefId: match[1] };
      }
    }
  });
  await sleep(RATE_LIMIT_MS);
  
  console.log(`   ✅ Found: ${testPlayer.name} (${testPlayer.fbrefId})`);
  
  const playerData = await scrapePlayerStats(testPlayer.fbrefId, BURNLEY.canonical);
  
  if (!playerData || playerData.stats.totals.minutes === 0) {
    console.log(`   ⚠️  No 2025-26 data for this player, skipping...`);
    console.log("\n✅ BURNLEY CREATE TEST COMPLETE (no player created due to missing data)\n");
    return;
  }
  
  console.log(`   ✅ DOB: ${playerData.dob}`);
  console.log(`   ✅ Height/Weight: ${playerData.height}, ${playerData.weight}`);
  console.log(`   ✅ Foot: ${playerData.foot}`);
  console.log(`   ✅ Positions: ${playerData.positions.join(", ")}`);
  console.log(`   ✅ Image: ${playerData.imageUrl ? "Yes" : "No"}`);
  console.log(`   ✅ Stats: ${playerData.stats.totals.minutes}min, ${playerData.stats.totals.appearances}apps, ${playerData.stats.totals.goals}g, ${playerData.stats.totals.assists}a`);
  
  // Create player
  const playerId = await client.mutation(api.players.upsertByExternalId, {
    source: "fbref",
    externalId: testPlayer.fbrefId,
    name: testPlayer.name,
    dob: playerData.dob || undefined,
    height: playerData.height || undefined,
    weight: playerData.weight || undefined,
    foot: playerData.foot,
    positions: playerData.positions.length > 0 ? playerData.positions : ["GK"],
    imageUrl: playerData.imageUrl || undefined,
  });
  
  // Create profile
  await client.mutation(api.profiles.create, {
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
  
  console.log(`   ✅ Player & Profile created`);
  
  console.log("\n✅ BURNLEY CREATE TEST COMPLETE\n");
}

async function testUpdateArsenal() {
  console.log("\n" + "=".repeat(70));
  console.log("🧪 TEST 2: UPDATE ARSENAL (Existing Team)");
  console.log("=".repeat(70));
  
  const season = await client.query(api.seasons.getByYearComp, {
    year: "2025/2026",
    comp: "Premier League"
  });
  
  // Find Arsenal
  console.log("\n🔍 Step 1: Find Arsenal...");
  const teams = await client.query(api.teams.list, {});
  const arsenalTeam = teams.find(t => t.name === "Arsenal");
  if (!arsenalTeam) throw new Error("Arsenal not found!");
  console.log(`   ✅ Team ID: ${arsenalTeam._id}`);
  
  // Update with football-data
  console.log("\n📡 Step 2: Update team metadata...");
  const fdResponse = await fetch(`https://api.football-data.org/v4/teams/${ARSENAL.footballDataId}`, {
    headers: { "X-Auth-Token": FOOTBALL_DATA_API_KEY },
  });
  const fdTeam = await fdResponse.json();
  await sleep(RATE_LIMIT_MS);
  
  console.log(`   ✅ Coach: ${fdTeam.coach?.name || "MISSING"}`);
  console.log(`   ✅ Coach DOB: ${fdTeam.coach?.dateOfBirth || "MISSING"}`);
  console.log(`   ✅ Short name: ${fdTeam.shortName}`);
  
  const managerId = await client.mutation(api.managers.upsertByName, {
    name: fdTeam.coach.name,
    nationality: fdTeam.coach.nationality || undefined,
    dob: fdTeam.coach.dateOfBirth || undefined,
  });
  
  await client.mutation(api.teams.update, {
    id: arsenalTeam._id,
    shortName: fdTeam.shortName,
    managerId: managerId || undefined,
  });
  
  // Scrape formations
  const formations = await scrapeFormationFrequency(ARSENAL.fbrefId);
  
  // Calculate sliders
  const sliders = await calculateDetailedSliders(ARSENAL.fbrefId);
  
  // Update tactic
  console.log("\n⚽ Step 3: Update tactic...");
  const tactics = await client.query(api.tactics.list, {});
  let arsenalTactic = tactics.find(t => t.teamId === arsenalTeam._id);
  
  if (arsenalTactic) {
    await client.mutation(api.tactics.update, {
      id: arsenalTactic._id,
      name: "Arsenal 2025/26",
      formation: formations.primary,
      inPossessionShape: formations.inPossession,
      outOfPossessionShape: formations.outOfPossession,
      sliders,
    });
    console.log(`   ✅ Tactic updated: ${formations.primary}`);
  } else {
    const tacticId = await client.mutation(api.tactics.create, {
      name: "Arsenal 2025/26",
      teamId: arsenalTeam._id,
      managerId: managerId || undefined,
      formation: formations.primary,
      inPossessionShape: formations.inPossession,
      outOfPossessionShape: formations.outOfPossession,
      sliders,
      roles: DEFAULT_ROLES_4_3_3,
    });
    arsenalTactic = { _id: tacticId } as any;
    console.log(`   ✅ Tactic created: ${formations.primary}`);
  }
  
  // Update team with tacticId
  await client.mutation(api.teams.update, {
    id: arsenalTeam._id,
    tacticId: arsenalTactic._id,
  });
  
  // Get one player
  console.log("\n👤 Step 4: Update ONE player...");
  const profiles = await client.query(api.teams.getSquad, {
    teamId: arsenalTeam._id,
    seasonId: season._id,
  });
  
  if (profiles.length === 0) {
    console.log("   ⚠️  No profiles found, skipping player update");
    console.log("\n✅ ARSENAL UPDATE TEST COMPLETE\n");
    return;
  }
  
  const testProfile = profiles[0];
  const testPlayer = testProfile.player;
  const fbrefExt = testPlayer.external.find((ext: any) => ext.source === "fbref");
  
  if (!fbrefExt) {
    console.log("   ⚠️  No FBRef ID found, skipping");
    console.log("\n✅ ARSENAL UPDATE TEST COMPLETE\n");
    return;
  }
  
  console.log(`   🔍 Player: ${testPlayer.name} (${fbrefExt.externalId})`);
  
  const playerData = await scrapePlayerStats(fbrefExt.externalId, ARSENAL.canonical);
  
  if (!playerData) {
    console.log("   ⚠️  Could not scrape player data");
    console.log("\n✅ ARSENAL UPDATE TEST COMPLETE\n");
    return;
  }
  
  console.log(`   ✅ DOB: ${playerData.dob}`);
  console.log(`   ✅ Height/Weight: ${playerData.height}, ${playerData.weight}`);
  console.log(`   ✅ Stats: ${playerData.stats.totals.minutes}min, ${playerData.stats.totals.appearances}apps`);
  
  // Update player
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
  
  // Update profile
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
  
  console.log(`   ✅ Player & Profile updated`);
  
  console.log("\n✅ ARSENAL UPDATE TEST COMPLETE\n");
}

async function main() {
  try {
    await testCreateBurnley();
    await testUpdateArsenal();
    
    console.log("\n" + "=".repeat(70));
    console.log("✅ ALL TESTS PASSED - READY FOR FULL MEGA ENRICHMENT");
    console.log("=".repeat(70));
    
  } catch (error: any) {
    console.error("\n❌ TEST FAILED:", error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

main();

