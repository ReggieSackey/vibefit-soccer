/**
 * MEGA ENRICHMENT SCRIPT - 2025/26 SEASON - COMPLETE FRESH START
 * 
 * CREATES EVERYTHING FROM SCRATCH:
 * - Season 2025/2026
 * - 20 Premier League teams (ONLY - ignores relegated teams)
 * - 20 Managers
 * - 20 Tactics with detailed sliders
 * - ALL Players for all 20 teams
 * - ALL Profiles with ADVANCED stats (totals + per90)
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

// ONLY PREMIER LEAGUE TEAMS - NO RELEGATED TEAMS
const TEAM_MAPPINGS: Record<string, { fbrefId: string; footballDataId: number }> = {
  "Arsenal": { fbrefId: "18bb7c10", footballDataId: 57 },
  "Aston Villa": { fbrefId: "8602292d", footballDataId: 58 },
  "Bournemouth": { fbrefId: "4ba7cbea", footballDataId: 1044 },
  "Brentford": { fbrefId: "cd051869", footballDataId: 402 },
  "Brighton and Hove Albion": { fbrefId: "d07537b9", footballDataId: 397 },
  "Burnley": { fbrefId: "943e8050", footballDataId: 328 },
  "Chelsea": { fbrefId: "cff3d9bb", footballDataId: 61 },
  "Crystal Palace": { fbrefId: "47c64c55", footballDataId: 354 },
  "Everton": { fbrefId: "d3fd31cc", footballDataId: 62 },
  "Fulham": { fbrefId: "fd962109", footballDataId: 63 },
  "Leeds United": { fbrefId: "5bfb9659", footballDataId: 341 },
  "Liverpool": { fbrefId: "822bd0ba", footballDataId: 64 },
  "Manchester City": { fbrefId: "b8fd03ef", footballDataId: 65 },
  "Manchester United": { fbrefId: "19538871", footballDataId: 66 },
  "Newcastle United": { fbrefId: "b2b47a98", footballDataId: 67 },
  "Nottingham Forest": { fbrefId: "e4a775cb", footballDataId: 351 },
  "Sunderland": { fbrefId: "8ef52968", footballDataId: 71 },
  "Tottenham Hotspur": { fbrefId: "361ca564", footballDataId: 73 },
  "West Ham United": { fbrefId: "7c21e445", footballDataId: 563 },
  "Wolverhampton Wanderers": { fbrefId: "8cec06e1", footballDataId: 76 },
};

const DEFAULT_ROLES_MAP: Record<string, any[]> = {
  "4-3-3": [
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
  ],
};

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
  
  // Calculate pressing ratios
  const attackingThirdRatio = defense.tackles_att_3rd && defense.tackles
    ? defense.tackles_att_3rd / defense.tackles
    : 0;
  
  // Calculate rest defense risk: higher = more aggressive/risky defensive line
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
  
  // Calculate core sliders
  sliders.press = Math.min(1, (sliders.pressing.high * 1.5 + sliders.pressing.mid) / 2);
  sliders.width = sliders.attack.crosses;
  sliders.directness = passing.passes_long && passing.passes ? 
    Math.min(1, (passing.passes_long / passing.passes) * 3) : 0.5;
  
  console.log(`      📊 Core sliders: Press=${sliders.press.toFixed(2)}, Direct=${sliders.directness.toFixed(2)}, Width=${sliders.width.toFixed(2)}, RestDefRisk=${sliders.restDefenseRisk.toFixed(2)}`);
  
  return sliders;
}

async function scrapeAdvancedPlayerStats(fbrefId: string, canonicalTeamName: string) {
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
  
  // ADVANCED STATS - Extract from 2025-2026 row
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
  
  const teamFirstWord = canonicalTeamName.split(" ")[0];
  
  // Standard stats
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
  
  // Shooting stats
  $('table[id^="stats_shooting"] tbody tr').each((_, row) => {
    const $row = $(row);
    const yearId = $row.find('[data-stat="year_id"]').text().trim();
    
    if (yearId.includes("2025-2026")) {
      const team = $row.find('[data-stat="team"] a').text().trim();
      if (team.includes(teamFirstWord)) {
        stats.totals.shots = parseInt($row.find('[data-stat="shots"]').text()) || 0;
        stats.totals.shotsOnTarget = parseInt($row.find('[data-stat="shots_on_target"]').text()) || 0;
        stats.per90.shots = parseFloat($row.find('[data-stat="shots_per90"]').text()) || 0;
        stats.per90.shotsOnTarget = parseFloat($row.find('[data-stat="shots_on_target_per90"]').text()) || 0;
      }
    }
  });
  
  // Passing stats
  $('table[id^="stats_passing"] tbody tr').each((_, row) => {
    const $row = $(row);
    const yearId = $row.find('[data-stat="year_id"]').text().trim();
    
    if (yearId.includes("2025-2026")) {
      const team = $row.find('[data-stat="team"] a').text().trim();
      if (team.includes(teamFirstWord)) {
        stats.totals.passes = parseInt($row.find('[data-stat="passes"]').text()) || 0;
        stats.totals.passesCompleted = parseInt($row.find('[data-stat="passes_completed"]').text()) || 0;
        stats.totals.progressivePasses = parseInt($row.find('[data-stat="passes_progressive"]').text()) || 0;
        stats.totals.keyPasses = parseInt($row.find('[data-stat="assisted_shots"]').text()) || 0;
        
        const passPct = parseFloat($row.find('[data-stat="passes_pct"]').text()) || 0;
        stats.per90.passCompletion = passPct / 100;
        stats.per90.passes = parseFloat($row.find('[data-stat="passes_per90"]').text()) || 0;
        stats.per90.progressivePasses = parseFloat($row.find('[data-stat="passes_progressive_per90"]').text()) || 0;
      }
    }
  });
  
  // Defense stats
  $('table[id^="stats_defense"] tbody tr').each((_, row) => {
    const $row = $(row);
    const yearId = $row.find('[data-stat="year_id"]').text().trim();
    
    if (yearId.includes("2025-2026")) {
      const team = $row.find('[data-stat="team"] a').text().trim();
      if (team.includes(teamFirstWord)) {
        stats.totals.tackles = parseInt($row.find('[data-stat="tackles"]').text()) || 0;
        stats.totals.interceptions = parseInt($row.find('[data-stat="interceptions"]').text()) || 0;
        stats.totals.blocks = parseInt($row.find('[data-stat="blocks"]').text()) || 0;
        stats.totals.clearances = parseInt($row.find('[data-stat="clearances"]').text()) || 0;
        
        stats.per90.tackles = parseFloat($row.find('[data-stat="tackles_per90"]').text()) || 0;
        stats.per90.interceptions = parseFloat($row.find('[data-stat="interceptions_per90"]').text()) || 0;
      }
    }
  });
  
  // Possession stats
  $('table[id^="stats_possession"] tbody tr').each((_, row) => {
    const $row = $(row);
    const yearId = $row.find('[data-stat="year_id"]').text().trim();
    
    if (yearId.includes("2025-2026")) {
      const team = $row.find('[data-stat="team"] a').text().trim();
      if (team.includes(teamFirstWord)) {
        stats.totals.touches = parseInt($row.find('[data-stat="touches"]').text()) || 0;
        stats.totals.dribbles = parseInt($row.find('[data-stat="take_ons_won"]').text()) || 0;
        stats.totals.progressiveCarries = parseInt($row.find('[data-stat="progressive_carries"]').text()) || 0;
        
        stats.per90.touches = parseFloat($row.find('[data-stat="touches_per90"]').text()) || 0;
        stats.per90.dribbles = parseFloat($row.find('[data-stat="take_ons_won_per90"]').text()) || 0;
      }
    }
  });
  
  // GCA stats
  $('table[id^="stats_gca"] tbody tr').each((_, row) => {
    const $row = $(row);
    const yearId = $row.find('[data-stat="year_id"]').text().trim();
    
    if (yearId.includes("2025-2026")) {
      const team = $row.find('[data-stat="team"] a').text().trim();
      if (team.includes(teamFirstWord)) {
        stats.totals.sca = parseInt($row.find('[data-stat="sca"]').text()) || 0;
        stats.totals.gca = parseInt($row.find('[data-stat="gca"]').text()) || 0;
        
        stats.per90.sca = parseFloat($row.find('[data-stat="sca_per90"]').text()) || 0;
        stats.per90.gca = parseFloat($row.find('[data-stat="gca_per90"]').text()) || 0;
      }
    }
  });
  
  await sleep(RATE_LIMIT_MS);
  
  return { dob, height, weight, foot, positions, imageUrl, stats };
}

async function enrichTeam(canonicalName: string, mapping: any, seasonId: string) {
  console.log(`\n${"=".repeat(70)}`);
  console.log(`🏴  ${canonicalName}`);
  console.log("=".repeat(70));
  
  // Get football-data team info
  console.log("   📡 Fetching football-data.org...");
  const fdResponse = await fetch(`https://api.football-data.org/v4/teams/${mapping.footballDataId}`, {
    headers: { "X-Auth-Token": FOOTBALL_DATA_API_KEY },
  });
  const fdTeam = await fdResponse.json();
  await sleep(RATE_LIMIT_MS);
  
  console.log(`      Manager: ${fdTeam.coach?.name}`);
  console.log(`      Short name: ${fdTeam.shortName}`);
  
  // CREATE manager
  const managerId = await client.mutation(api.managers.create, {
    name: fdTeam.coach.name,
    nationality: fdTeam.coach.nationality || undefined,
    dob: fdTeam.coach.dateOfBirth || undefined,
    external: [
      { source: "football-data", externalId: fdTeam.coach.id.toString() },
    ],
  });
  console.log(`      ✅ Manager created: ${managerId}`);
  
  // CREATE team
  const teamId = await client.mutation(api.teams.create, {
    name: canonicalName,
    shortName: fdTeam.shortName || undefined,
    league: "Premier League",
    country: "England",
    logoUrl: fdTeam.crest || undefined,
    managerId,
    external: [
      { source: "football-data", externalId: mapping.footballDataId.toString() },
      { source: "fbref", externalId: mapping.fbrefId },
    ],
  });
  console.log(`      ✅ Team created: ${teamId}`);
  
  // Scrape formations
  const formations = await scrapeFormationFrequency(mapping.fbrefId);
  
  // Calculate detailed sliders
  const sliders = await calculateDetailedSliders(mapping.fbrefId);
  
  // CREATE tactic
  console.log("   ⚽ Creating tactic...");
  const roles = DEFAULT_ROLES_MAP[formations.primary] || DEFAULT_ROLES_MAP["4-3-3"];
  
  const tacticId = await client.mutation(api.tactics.create, {
    name: `${canonicalName} 2025/26`,
    teamId,
    managerId,
    formation: formations.primary,
    inPossessionShape: formations.inPossession,
    outOfPossessionShape: formations.outOfPossession,
    sliders,
    roles,
  });
  console.log(`      ✅ Tactic created: ${tacticId}`);
  
  // Update team with tacticId
  await client.mutation(api.teams.update, {
    id: teamId,
    tacticId,
  });
  
  console.log(`      Formation: ${formations.primary}`);
  console.log(`      In/Out: ${formations.inPossession} / ${formations.outOfPossession}`);
  
  // Enrich players
  console.log("   👥 Creating players & profiles...");
  
  // Scrape FBRef team page for player list
  const teamPageUrl = `https://fbref.com/en/squads/${mapping.fbrefId}/2025-2026/`;
  const teamPageResponse = await fetch(teamPageUrl);
  const teamHtml = await teamPageResponse.text();
  const $team = cheerio.load(teamHtml);
  
  const fbrefPlayers: any[] = [];
  $team('table[id^="stats_standard_9"] tbody tr').each((_, row) => {
    const $row = $team(row);
    const playerLink = $row.find('th[data-stat="player"] a');
    if (playerLink.length > 0) {
      const href = playerLink.attr("href");
      const name = playerLink.text().trim();
      const match = href?.match(/\/players\/([a-f0-9]+)\//);
      if (match) {
        fbrefPlayers.push({ name, fbrefId: match[1] });
      }
    }
  });
  await sleep(RATE_LIMIT_MS);
  
  console.log(`      ${fbrefPlayers.length} players from FBRef`);
  
  let created = 0;
  for (const fbPlayer of fbrefPlayers) {
    try {
      console.log(`      [${created + 1}/${fbrefPlayers.length}] ${fbPlayer.name}...`);
      
      const playerData = await scrapeAdvancedPlayerStats(fbPlayer.fbrefId, canonicalName);
      if (!playerData || !playerData.stats.totals.minutes) {
        console.log(`         ⚠️  Skipping (no 2025-26 data)`);
        continue;
      }
      
      // CREATE player
      const playerId = await client.mutation(api.players.create, {
        name: fbPlayer.name,
        dob: playerData.dob || undefined,
        height: playerData.height || undefined,
        weight: playerData.weight || undefined,
        foot: playerData.foot,
        positions: playerData.positions.length > 0 ? playerData.positions : ["MF"],
        imageUrl: playerData.imageUrl || undefined,
        external: [
          { source: "fbref", externalId: fbPlayer.fbrefId },
        ],
      });
      
      // CREATE profile with ADVANCED stats
      await client.mutation(api.profiles.create, {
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
      
      console.log(`         ✅ ${playerData.stats.totals.minutes}min | ${playerData.stats.totals.goals}g/${playerData.stats.totals.assists}a | ${playerData.stats.totals.shots} shots | ${playerData.stats.totals.passes} passes`);
      created++;
    } catch (error: any) {
      console.log(`         ❌ Error: ${error.message}`);
    }
  }
  
  console.log(`   ✅ Created ${created}/${fbrefPlayers.length} players with profiles`);
  console.log(`✅ ${canonicalName} COMPLETE\n`);
}

async function main() {
  console.log("\n" + "=".repeat(70));
  console.log("🚀 MEGA ENRICHMENT - 2025/26 SEASON - FRESH START");
  console.log("=".repeat(70));
  
  // CREATE season
  console.log("\n📅 Creating 2025/2026 season...");
  const seasonId = await client.mutation(api.seasons.create, {
    year: "2025/2026",
    comp: "Premier League",
  });
  console.log(`   ✅ Season created: ${seasonId}`);
  
  const allTeams = Object.entries(TEAM_MAPPINGS);
  console.log(`\n📊 Processing ${allTeams.length} Premier League teams...\n`);
  
  for (let i = 0; i < allTeams.length; i++) {
    const [name, mapping] = allTeams[i];
    console.log(`[${i + 1}/${allTeams.length}]`);
    
    try {
      await enrichTeam(name, mapping, seasonId);
    } catch (error: any) {
      console.error(`\n❌ ${name} FAILED: ${error.message}`);
      console.error(error.stack);
    }
  }
  
  console.log("\n" + "=".repeat(70));
  console.log("✅ MEGA ENRICHMENT COMPLETE");
  console.log("=".repeat(70));
}

main().catch(console.error);
