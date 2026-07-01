/**
 * DRY RUN TEST - Create ONE of everything to validate
 * Tests: 1 Season, 1 Team, 1 Manager, 1 Tactic, 1 Player, 1 Profile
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

// Test with Arsenal
const TEST_TEAM = {
  name: "Arsenal",
  fbrefId: "18bb7c10",
  footballDataId: 57,
};

const DEFAULT_ROLES = [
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

async function scrapeFormationFrequency(fbrefId: string) {
  console.log("🔍 Scraping formation frequency...");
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
  
  console.log(`   ✅ Primary formation: ${primary}`);
  
  return { primary, inPossession: primary, outOfPossession: primary };
}

async function scrapeMatchLogStats(fbrefId: string, category: string): Promise<any> {
  const url = `https://fbref.com/en/squads/${fbrefId}/2025-2026/matchlogs/all_comps/${category}/`;
  const response = await fetch(url);
  
  if (!response.ok) {
    console.log(`   ⚠️  ${category}: ${response.statusText}`);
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
  console.log("📥 Scraping tactical sliders...");
  
  const defense = await scrapeMatchLogStats(fbrefId, "defense");
  const shooting = await scrapeMatchLogStats(fbrefId, "shooting");
  const passing = await scrapeMatchLogStats(fbrefId, "passing");
  const passingTypes = await scrapeMatchLogStats(fbrefId, "passing_types");
  const gca = await scrapeMatchLogStats(fbrefId, "gca");
  const possession = await scrapeMatchLogStats(fbrefId, "possession");
  
  const attackingThirdRatio = defense.tackles_att_3rd && defense.tackles
    ? defense.tackles_att_3rd / defense.tackles
    : 0;
  
  const restDefenseRisk = Math.min(1, attackingThirdRatio * 2);
  
  const sliders: any = {
    press: 0.5,
    directness: 0.5,
    width: 0.5,
    restDefenseRisk,
    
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
  
  sliders.press = Math.min(1, (sliders.pressing.high * 1.5 + sliders.pressing.mid) / 2);
  sliders.width = sliders.attack.crosses;
  sliders.directness = passing.passes_long && passing.passes ? 
    Math.min(1, (passing.passes_long / passing.passes) * 3) : 0.5;
  
  console.log(`   ✅ Sliders calculated: press=${sliders.press.toFixed(2)}, restDefRisk=${sliders.restDefenseRisk.toFixed(2)}`);
  
  return sliders;
}

async function scrapeFirstPlayer(fbrefId: string, teamName: string) {
  console.log("🔍 Finding first player...");
  const teamPageUrl = `https://fbref.com/en/squads/${fbrefId}/2025-2026/`;
  const teamPageResponse = await fetch(teamPageUrl);
  const teamHtml = await teamPageResponse.text();
  const $team = cheerio.load(teamHtml);
  
  let firstPlayer: any = null;
  
  $team('table[id^="stats_standard_9"] tbody tr').each((_, row) => {
    if (firstPlayer) return;
    const $row = $team(row);
    const playerLink = $row.find('th[data-stat="player"] a');
    if (playerLink.length > 0) {
      const href = playerLink.attr("href");
      const name = playerLink.text().trim();
      const match = href?.match(/\/players\/([a-f0-9]+)\//);
      if (match) {
        firstPlayer = { name, fbrefId: match[1] };
      }
    }
  });
  
  await sleep(RATE_LIMIT_MS);
  
  if (!firstPlayer) {
    throw new Error("No players found");
  }
  
  console.log(`   Found: ${firstPlayer.name}`);
  
  // Scrape player details
  const url = `https://fbref.com/en/players/${firstPlayer.fbrefId}/`;
  const response = await fetch(url);
  const html = await response.text();
  const $ = cheerio.load(html);
  
  let dob = "", height = "", weight = "", imageUrl = "";
  let foot: "L" | "R" | "B" = "R";
  const positions: string[] = [];
  
  const jsonLd = $('script[type="application/ld+json"]').html();
  if (jsonLd) {
    try {
      const data = JSON.parse(jsonLd);
      dob = data.birthDate || "";
    } catch (e) {}
  }
  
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
  
  const imgSrc = $(".media-item img").first().attr("src");
  if (imgSrc) {
    imageUrl = imgSrc.startsWith("http") ? imgSrc : `https://fbref.com${imgSrc}`;
  }
  
  const stats: any = { 
    totals: { 
      minutes: 0, appearances: 0, goals: 0, assists: 0, 
      yellowCards: 0, redCards: 0,
      shots: 0, shotsOnTarget: 0, xG: 0, npxG: 0,
      passes: 0, passesCompleted: 0, progressivePasses: 0, keyPasses: 0,
      tackles: 0, interceptions: 0, blocks: 0, clearances: 0,
      touches: 0, dribbles: 0, progressiveCarries: 0,
      sca: 0, gca: 0,
    }, 
    per90: { 
      goals: 0, assists: 0, 
      shots: 0, shotsOnTarget: 0, xG: 0,
      passes: 0, passCompletion: 0, progressivePasses: 0,
      tackles: 0, interceptions: 0,
      touches: 0, dribbles: 0,
      sca: 0, gca: 0,
    } 
  };
  
  const teamFirstWord = teamName.split(" ")[0];
  
  $('table[id^="stats_standard"] tbody tr').each((_, row) => {
    const $row = $(row);
    const yearId = $row.find('[data-stat="year_id"]').text().trim();
    
    if (yearId.includes("2025-2026")) {
      const team = $row.find('[data-stat="team"] a').text().trim();
      
      if (team.includes(teamFirstWord)) {
        const minutesText = $row.find('[data-stat="minutes"]').text().trim().replace(/,/g, '');
        stats.totals.minutes = parseInt(minutesText) || 0;
        stats.totals.appearances = parseInt($row.find('[data-stat="games"]').text()) || 0;
        stats.totals.goals = parseInt($row.find('[data-stat="goals"]').text()) || 0;
        stats.totals.assists = parseInt($row.find('[data-stat="assists"]').text()) || 0;
        stats.totals.yellowCards = parseInt($row.find('[data-stat="cards_yellow"]').text()) || 0;
        stats.totals.redCards = parseInt($row.find('[data-stat="cards_red"]').text()) || 0;
        stats.totals.xG = parseFloat($row.find('[data-stat="xg"]').text()) || 0;
        stats.totals.npxG = parseFloat($row.find('[data-stat="npxg"]').text()) || 0;
        
        stats.per90.goals = parseFloat($row.find('[data-stat="goals_per90"]').text()) || 0;
        stats.per90.assists = parseFloat($row.find('[data-stat="assists_per90"]').text()) || 0;
        stats.per90.xG = parseFloat($row.find('[data-stat="xg_per90"]').text()) || 0;
      }
    }
  });
  
  await sleep(RATE_LIMIT_MS);
  
  console.log(`   ✅ Scraped: ${stats.totals.minutes}min, ${stats.totals.goals}g/${stats.totals.assists}a`);
  
  return {
    name: firstPlayer.name,
    fbrefId: firstPlayer.fbrefId,
    dob,
    height,
    weight,
    foot,
    positions: positions.length > 0 ? positions : ["MF"],
    imageUrl,
    stats,
  };
}

async function main() {
  console.log("\n" + "=".repeat(70));
  console.log("🧪 DRY RUN TEST - Arsenal");
  console.log("=".repeat(70));
  
  const createdIds: any = {};
  
  try {
    // 1. CREATE SEASON
    console.log("\n1️⃣ Creating season...");
    const seasonId = await client.mutation(api.seasons.create, {
      year: "2025/2026",
      comp: "Premier League",
    });
    createdIds.seasonId = seasonId;
    console.log(`   ✅ Season created: ${seasonId}`);
    
    // 2. FETCH FOOTBALL-DATA
    console.log("\n2️⃣ Fetching football-data.org...");
    const fdResponse = await fetch(`https://api.football-data.org/v4/teams/${TEST_TEAM.footballDataId}`, {
      headers: { "X-Auth-Token": FOOTBALL_DATA_API_KEY },
    });
    const fdTeam = await fdResponse.json();
    await sleep(RATE_LIMIT_MS);
    console.log(`   ✅ Manager: ${fdTeam.coach?.name}`);
    console.log(`   ✅ Short name: ${fdTeam.shortName}`);
    
    // 3. CREATE MANAGER
    console.log("\n3️⃣ Creating manager...");
    console.log("   Manager data:", {
      name: fdTeam.coach.name,
      nationality: fdTeam.coach.nationality,
      dob: fdTeam.coach.dateOfBirth,
    });
    
    const managerId = await client.mutation(api.managers.create, {
      name: fdTeam.coach.name,
      nationality: fdTeam.coach.nationality || undefined,
      dob: fdTeam.coach.dateOfBirth || undefined,
      external: [
        { source: "football-data", externalId: fdTeam.coach.id.toString() },
      ],
    });
    createdIds.managerId = managerId;
    console.log(`   ✅ Manager created: ${managerId}`);
    
    // 4. CREATE TEAM
    console.log("\n4️⃣ Creating team...");
    console.log("   Team data:", {
      name: TEST_TEAM.name,
      shortName: fdTeam.shortName,
      league: "Premier League",
      country: "England",
      logoUrl: fdTeam.crest,
      managerId,
    });
    
    const teamId = await client.mutation(api.teams.create, {
      name: TEST_TEAM.name,
      shortName: fdTeam.shortName || undefined,
      league: "Premier League",
      country: "England",
      logoUrl: fdTeam.crest || undefined,
      managerId,
      external: [
        { source: "football-data", externalId: TEST_TEAM.footballDataId.toString() },
        { source: "fbref", externalId: TEST_TEAM.fbrefId },
      ],
    });
    createdIds.teamId = teamId;
    console.log(`   ✅ Team created: ${teamId}`);
    
    // 5. SCRAPE FORMATIONS
    console.log("\n5️⃣ Scraping formations...");
    const formations = await scrapeFormationFrequency(TEST_TEAM.fbrefId);
    
    // 6. CALCULATE SLIDERS
    console.log("\n6️⃣ Calculating sliders...");
    const sliders = await calculateDetailedSliders(TEST_TEAM.fbrefId);
    
    // 7. CREATE TACTIC
    console.log("\n7️⃣ Creating tactic...");
    console.log("   Tactic data:", {
      name: `${TEST_TEAM.name} 2025/26`,
      teamId,
      managerId,
      formation: formations.primary,
      inPossessionShape: formations.inPossession,
      outOfPossessionShape: formations.outOfPossession,
      sliders: `${Object.keys(sliders).length} keys`,
      roles: `${DEFAULT_ROLES.length} roles`,
    });
    
    const tacticId = await client.mutation(api.tactics.create, {
      name: `${TEST_TEAM.name} 2025/26`,
      teamId,
      managerId,
      formation: formations.primary,
      inPossessionShape: formations.inPossession,
      outOfPossessionShape: formations.outOfPossession,
      sliders,
      roles: DEFAULT_ROLES,
    });
    createdIds.tacticId = tacticId;
    console.log(`   ✅ Tactic created: ${tacticId}`);
    
    // 8. UPDATE TEAM WITH TACTIC
    console.log("\n8️⃣ Linking team to tactic...");
    await client.mutation(api.teams.update, {
      id: teamId,
      tacticId,
    });
    console.log(`   ✅ Team updated with tacticId`);
    
    // 9. SCRAPE & CREATE PLAYER
    console.log("\n9️⃣ Creating player...");
    const playerData = await scrapeFirstPlayer(TEST_TEAM.fbrefId, TEST_TEAM.name);
    
    if (!playerData.stats.totals.minutes) {
      throw new Error("Player has no 2025-26 data");
    }
    
    console.log("   Player data:", {
      name: playerData.name,
      dob: playerData.dob,
      height: playerData.height,
      weight: playerData.weight,
      foot: playerData.foot,
      positions: playerData.positions,
      imageUrl: playerData.imageUrl ? "present" : "missing",
      external: [{ source: "fbref", externalId: playerData.fbrefId }],
    });
    
    const playerId = await client.mutation(api.players.create, {
      name: playerData.name,
      dob: playerData.dob || undefined,
      height: playerData.height || undefined,
      weight: playerData.weight || undefined,
      foot: playerData.foot,
      positions: playerData.positions,
      imageUrl: playerData.imageUrl || undefined,
      external: [
        { source: "fbref", externalId: playerData.fbrefId },
      ],
    });
    createdIds.playerId = playerId;
    console.log(`   ✅ Player created: ${playerId}`);
    
    // 10. CREATE PROFILE
    console.log("\n🔟 Creating profile...");
    console.log("   Profile data:", {
      playerId,
      seasonId,
      teamId,
      minutes: playerData.stats.totals.minutes,
      appearances: playerData.stats.totals.appearances,
      goals: playerData.stats.totals.goals,
      assists: playerData.stats.totals.assists,
    });
    
    const profileId = await client.mutation(api.profiles.create, {
      playerId,
      seasonId,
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
            shots: playerData.stats.totals.shots,
            shotsOnTarget: playerData.stats.totals.shotsOnTarget,
            xG: playerData.stats.totals.xG,
            npxG: playerData.stats.totals.npxG,
            passes: playerData.stats.totals.passes,
            passesCompleted: playerData.stats.totals.passesCompleted,
            progressivePasses: playerData.stats.totals.progressivePasses,
            keyPasses: playerData.stats.totals.keyPasses,
            tackles: playerData.stats.totals.tackles,
            interceptions: playerData.stats.totals.interceptions,
            blocks: playerData.stats.totals.blocks,
            clearances: playerData.stats.totals.clearances,
            touches: playerData.stats.totals.touches,
            dribbles: playerData.stats.totals.dribbles,
            progressiveCarries: playerData.stats.totals.progressiveCarries,
            sca: playerData.stats.totals.sca,
            gca: playerData.stats.totals.gca,
          }
        },
        per90: {
          goals: playerData.stats.per90.goals,
          assists: playerData.stats.per90.assists,
          additional: {
            shots: playerData.stats.per90.shots,
            shotsOnTarget: playerData.stats.per90.shotsOnTarget,
            xG: playerData.stats.per90.xG,
            passes: playerData.stats.per90.passes,
            passCompletion: playerData.stats.per90.passCompletion,
            progressivePasses: playerData.stats.per90.progressivePasses,
            tackles: playerData.stats.per90.tackles,
            interceptions: playerData.stats.per90.interceptions,
            touches: playerData.stats.per90.touches,
            dribbles: playerData.stats.per90.dribbles,
            sca: playerData.stats.per90.sca,
            gca: playerData.stats.per90.gca,
          }
        },
      },
    });
    createdIds.profileId = profileId;
    console.log(`   ✅ Profile created: ${profileId}`);
    
    console.log("\n" + "=".repeat(70));
    console.log("✅ DRY RUN SUCCESSFUL!");
    console.log("=".repeat(70));
    console.log("\nCreated IDs:");
    console.log(JSON.stringify(createdIds, null, 2));
    console.log("\n📝 All validations passed. Ready for full import!");
    console.log("🗑️  Now manually delete these test records before running full script.");
    
  } catch (error: any) {
    console.error("\n" + "=".repeat(70));
    console.error("❌ DRY RUN FAILED");
    console.error("=".repeat(70));
    console.error("\nError:", error.message);
    console.error("\nStack:", error.stack);
    
    console.log("\n📋 Created IDs (for cleanup):");
    console.log(JSON.stringify(createdIds, null, 2));
    
    throw error;
  }
}

main().catch(console.error);

