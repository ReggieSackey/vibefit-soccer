import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import * as cheerio from "cheerio";
import { config } from "dotenv";
import * as path from "path";

// Load environment variables
config({ path: path.join(process.cwd(), ".env.local") });

const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL || process.env.CONVEX_URL!;
const FOOTBALL_DATA_API_KEY = process.env.FOOTBALL_DATA_API_KEY!;

if (!CONVEX_URL || !FOOTBALL_DATA_API_KEY) {
  throw new Error("Missing required environment variables");
}

const client = new ConvexHttpClient(CONVEX_URL);

// All 20 Premier League teams
const TEAM_NAME_MAP: Record<string, { canonical: string; fbrefId: string; footballDataId: number }> = {
  "Arsenal": { canonical: "Arsenal", fbrefId: "18bb7c10", footballDataId: 57 },
  "Aston Villa": { canonical: "Aston Villa", fbrefId: "8602292d", footballDataId: 58 },
  "Bournemouth": { canonical: "Bournemouth", fbrefId: "4ba7cbea", footballDataId: 1044 },
  "Brentford": { canonical: "Brentford", fbrefId: "cd051869", footballDataId: 402 },
  "Brighton": { canonical: "Brighton", fbrefId: "d07537b9", footballDataId: 397 },
  "Chelsea": { canonical: "Chelsea", fbrefId: "cff3d9bb", footballDataId: 61 },
  "Crystal Palace": { canonical: "Crystal Palace", fbrefId: "47c64c55", footballDataId: 354 },
  "Everton": { canonical: "Everton", fbrefId: "d3fd31cc", footballDataId: 62 },
  "Fulham": { canonical: "Fulham", fbrefId: "fd962109", footballDataId: 63 },
  "Ipswich Town": { canonical: "Ipswich Town", fbrefId: "a2d435b3", footballDataId: 349 },
  "Leicester City": { canonical: "Leicester City", fbrefId: "a2d435b3", footballDataId: 338 },
  "Liverpool": { canonical: "Liverpool", fbrefId: "822bd0ba", footballDataId: 64 },
  "Manchester City": { canonical: "Manchester City", fbrefId: "b8fd03ef", footballDataId: 65 },
  "Manchester Utd": { canonical: "Manchester United", fbrefId: "19538871", footballDataId: 66 },
  "Newcastle Utd": { canonical: "Newcastle United", fbrefId: "b2b47a98", footballDataId: 67 },
  "Nott'ham Forest": { canonical: "Nottingham Forest", fbrefId: "e4a775cb", footballDataId: 351 },
  "Southampton": { canonical: "Southampton", fbrefId: "33c895d4", footballDataId: 340 },
  "Tottenham": { canonical: "Tottenham", fbrefId: "361ca564", footballDataId: 73 },
  "West Ham": { canonical: "West Ham", fbrefId: "7c21e445", footballDataId: 563 },
  "Wolves": { canonical: "Wolves", fbrefId: "8cec06e1", footballDataId: 76 },
};

const DEFAULT_SLIDERS = {
  press: 0.5,
  directness: 0.5,
  width: 0.5,
  restDefenseRisk: 0.5,
};

const FORMATION_ROLES: Record<string, any[]> = {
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

const RATE_LIMIT_MS = 7000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchFootballDataTeam(footballDataId: number) {
  const response = await fetch(`https://api.football-data.org/v4/teams/${footballDataId}`, {
    headers: { "X-Auth-Token": FOOTBALL_DATA_API_KEY },
  });
  
  if (!response.ok) {
    throw new Error(`Failed to fetch team: ${response.statusText}`);
  }
  
  const data = await response.json();
  await sleep(RATE_LIMIT_MS);
  return data;
}

async function scrapeFbrefTeamPage(fbrefId: string, season: string = "2025-2026") {
  const url = `https://fbref.com/en/squads/${fbrefId}/${season}/`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch FBRef team page: ${response.statusText}`);
  }
  
  const html = await response.text();
  const $ = cheerio.load(html);
  
  const playerLinks: { name: string; url: string; fbrefId: string }[] = [];
  const seenIds = new Set<string>();
  
  $('table[id^="stats_standard"] tbody tr').each((_, row) => {
    const $row = $(row);
    const playerLink = $row.find('th[data-stat="player"] a');
    
    if (playerLink.length > 0) {
      const href = playerLink.attr("href");
      const name = playerLink.text().trim();
      
      if (href && name) {
        const match = href.match(/\/players\/([a-f0-9]+)\//);
        if (match && !seenIds.has(match[1])) {
          seenIds.add(match[1]);
          playerLinks.push({
            name,
            url: `https://fbref.com${href}`,
            fbrefId: match[1],
          });
        }
      }
    }
  });
  
  await sleep(RATE_LIMIT_MS);
  return playerLinks;
}

async function scrapeFbrefPlayerPage(url: string) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch player page: ${response.statusText}`);
  }
  
  const html = await response.text();
  const $ = cheerio.load(html);
  
  let foot: "L" | "R" | "B" = "R";
  $("p").each((_, p) => {
    const text = $(p).text();
    if (text.includes("Footed:")) {
      const match = text.match(/Footed:\s*(\w+)/);
      if (match) {
        const footText = match[1].toLowerCase();
        if (footText.includes("left")) foot = "L";
        else if (footText.includes("right")) foot = "R";
        else if (footText.includes("both")) foot = "B";
      }
    }
  });
  
  const positions: string[] = [];
  $("p").each((_, p) => {
    const text = $(p).text();
    if (text.includes("Position:")) {
      const posText = text.split("Position:")[1].split("▪")[0].trim();
      const posMatches = posText.match(/[A-Z]{2}/g);
      if (posMatches) {
        positions.push(...posMatches);
      }
    }
  });
  
  let minutes = 0;
  let appearances = 0;
  let goals = 0;
  let assists = 0;
  
  $('table[id^="stats_standard"] tbody tr').first().each((_, row) => {
    const $row = $(row);
    minutes = parseInt($row.find('[data-stat="minutes"]').text()) || 0;
    appearances = parseInt($row.find('[data-stat="games"]').text()) || 0;
    goals = parseInt($row.find('[data-stat="goals"]').text()) || 0;
    assists = parseInt($row.find('[data-stat="assists"]').text()) || 0;
  });
  
  await sleep(RATE_LIMIT_MS);
  
  return {
    foot,
    positions: positions.length > 0 ? [...new Set(positions)] : ["MF"],
    stats: { minutes, appearances, goals, assists },
  };
}

function fuzzyMatchPlayer(fbrefPlayer: { name: string }, footballDataPlayers: any[]): any | null {
  const normalize = (s: string) =>
    s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z\s]/g, "").trim();
  
  const fbrefNorm = normalize(fbrefPlayer.name);
  
  for (const fdPlayer of footballDataPlayers) {
    const fdNorm = normalize(fdPlayer.name);
    if (fdNorm === fbrefNorm) return fdPlayer;
  }
  
  for (const fdPlayer of footballDataPlayers) {
    const fdNorm = normalize(fdPlayer.name);
    if (fdNorm.includes(fbrefNorm) || fbrefNorm.includes(fdNorm)) return fdPlayer;
  }
  
  return null;
}

async function importTeam(teamName: string) {
  console.log("\n" + "=".repeat(70));
  console.log(`🏴 IMPORTING: ${teamName}`);
  console.log("=".repeat(70));
  
  const teamMapping = TEAM_NAME_MAP[teamName];
  if (!teamMapping) throw new Error(`No mapping found for team: ${teamName}`);
  
  // 1. Fetch team data
  console.log(`   📡 Fetching team data...`);
  const footballDataTeam = await fetchFootballDataTeam(teamMapping.footballDataId);
  const coach = footballDataTeam.coach;
  const squad = footballDataTeam.squad || [];
  console.log(`   ✅ Got ${squad.length} players, Manager: ${coach?.name || "None"}`);
  
  // 2. Create manager
  let managerId = null;
  if (coach?.name) {
    managerId = await client.mutation(api.managers.upsertByName, {
      name: coach.name,
      nationality: coach.nationality || undefined,
      dob: coach.dateOfBirth || undefined,
    });
    console.log(`   ✅ Manager: ${coach.name}`);
  }
  
  // 3. Create team
  const teamId = await client.mutation(api.teams.upsertByExternalId, {
    source: "football-data",
    externalId: teamMapping.footballDataId.toString(),
    name: teamMapping.canonical,
    league: "Premier League",
    country: "England",
    logoUrl: footballDataTeam.crest || undefined,
    managerId: managerId || undefined,
  });
  console.log(`   ✅ Team: ${teamMapping.canonical}`);
  
  // 4. Get season
  const season = await client.query(api.seasons.getByYearComp, { 
    year: "2025/2026", 
    comp: "Premier League" 
  });
  if (!season) throw new Error("Season not found!");
  
  // 5. Scrape players
  console.log(`   🔍 Scraping FBRef...`);
  const fbrefPlayers = await scrapeFbrefTeamPage(teamMapping.fbrefId);
  console.log(`   ✅ Found ${fbrefPlayers.length} players`);
  
  // 6. Process ALL players
  let successCount = 0;
  let matchCount = 0;
  
  for (let i = 0; i < fbrefPlayers.length; i++) {
    const fbrefPlayer = fbrefPlayers[i];
    
    try {
      const playerData = await scrapeFbrefPlayerPage(fbrefPlayer.url);
      
      const fdMatch = fuzzyMatchPlayer(fbrefPlayer, squad);
      const imageUrl = fdMatch?.photo || undefined;
      if (fdMatch) matchCount++;
      
      const playerId = await client.mutation(api.players.upsertByExternalId, {
        source: "fbref",
        externalId: fbrefPlayer.fbrefId,
        name: fbrefPlayer.name,
        positions: playerData.positions,
        foot: playerData.foot,
        imageUrl,
      });
      
      await client.mutation(api.profiles.create, {
        playerId,
        seasonId: season._id,
        teamId,
        metrics: {
          totals: {
            minutes: playerData.stats.minutes,
            appearances: playerData.stats.appearances,
            goals: playerData.stats.goals,
            assists: playerData.stats.assists,
          },
          per90: {
            goals: playerData.stats.minutes > 0 ? (playerData.stats.goals * 90) / playerData.stats.minutes : 0,
            assists: playerData.stats.minutes > 0 ? (playerData.stats.assists * 90) / playerData.stats.minutes : 0,
          },
        },
      });
      
      successCount++;
    } catch (error: any) {
      console.log(`   ❌ [${i + 1}] ${fbrefPlayer.name}: ${error.message}`);
    }
  }
  
  console.log(`   📊 Players: ${successCount}/${fbrefPlayers.length}, Matched: ${matchCount}`);
  
  // 7. Create tactic
  const tacticId = await client.mutation(api.tactics.create, {
    name: `${teamMapping.canonical} Base`,
    formation: "4-3-3",
    managerId: managerId || undefined,
    sliders: DEFAULT_SLIDERS,
    roles: FORMATION_ROLES["4-3-3"],
  });
  console.log(`   ✅ Tactic created`);
  
  return { teamId, managerId, tacticId, playersImported: successCount };
}

async function main() {
  const startTime = Date.now();
  
  console.log("\n" + "=".repeat(70));
  console.log("🚀 VIBEFIT SOCCER - FULL 2025/26 PREMIER LEAGUE IMPORT");
  console.log("=".repeat(70));
  console.log("Season: 2025/2026 Premier League");
  console.log("Teams: 20");
  console.log("=".repeat(70));
  
  const teams = Object.keys(TEAM_NAME_MAP).sort();
  const results: any[] = [];
  
  for (let i = 0; i < teams.length; i++) {
    const teamName = teams[i];
    console.log(`\n[${i + 1}/20] Starting ${teamName}...`);
    
    try {
      const result = await importTeam(teamName);
      results.push({ team: teamName, success: true, ...result });
      console.log(`✅ ${teamName} COMPLETE\n`);
    } catch (error: any) {
      console.error(`❌ ${teamName} FAILED: ${error.message}\n`);
      results.push({ team: teamName, success: false, error: error.message });
    }
  }
  
  const duration = ((Date.now() - startTime) / 1000 / 60).toFixed(1);
  const successful = results.filter(r => r.success).length;
  const totalPlayers = results.reduce((sum, r) => sum + (r.playersImported || 0), 0);
  
  console.log("\n" + "=".repeat(70));
  console.log("📊 IMPORT COMPLETE");
  console.log("=".repeat(70));
  console.log(`Teams: ${successful}/20 successful`);
  console.log(`Players: ${totalPlayers} imported`);
  console.log(`Duration: ${duration} minutes`);
  console.log("=".repeat(70));
  
  results.forEach(r => {
    const status = r.success ? "✅" : "❌";
    const info = r.success ? `${r.playersImported} players` : r.error;
    console.log(`${status} ${r.team}: ${info}`);
  });
}

main().catch((error) => {
  console.error("\n❌ FATAL ERROR:", error.message);
  process.exit(1);
});

