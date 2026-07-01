/**
 * MEGA ENRICHMENT SCRIPT V2 - 2025/26 SEASON
 * 
 * ENHANCED WITH STATISTICAL INFERENCE:
 * - Per-competition data collection (PL, UCL, cups)
 * - Statistical inference for missing advanced stats
 * - Weighted composite calculations
 * - Complete transparency on estimates vs real data
 * 
 * CREATES EVERYTHING FROM SCRATCH:
 * - Season 2025/2026
 * - 20 Premier League teams
 * - 20 Managers
 * - 20 Tactics with RICH tactical data
 * - ALL Players for all 20 teams (including 0-minute players)
 * - ALL Profiles with ADVANCED stats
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

// ═══════════════════════════════════════════════════════════════════════
// TEAM MAPPINGS & VARIANTS
// ═══════════════════════════════════════════════════════════════════════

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

// FBRef team name variants for matching
const TEAM_NAME_VARIANTS: Record<string, string[]> = {
  "Arsenal": ["Arsenal"],
  "Aston Villa": ["Aston Villa"],
  "Bournemouth": ["Bournemouth", "AFC Bournemouth"],
  "Brentford": ["Brentford"],
  "Brighton and Hove Albion": ["Brighton", "Brighton & Hove Albion", "Brighton and Hove Albion"],
  "Burnley": ["Burnley"],
  "Chelsea": ["Chelsea"],
  "Crystal Palace": ["Crystal Palace"],
  "Everton": ["Everton"],
  "Fulham": ["Fulham"],
  "Leeds United": ["Leeds United"],
  "Liverpool": ["Liverpool"],
  "Manchester City": ["Manchester City", "Man City"],
  "Manchester United": ["Manchester United", "Man United", "Manchester Utd"],
  "Newcastle United": ["Newcastle United", "Newcastle Utd", "Newcastle"],
  "Nottingham Forest": ["Nottingham Forest", "Nott'ham Forest", "Nottingham"],
  "Sunderland": ["Sunderland"],
  "Tottenham Hotspur": ["Tottenham Hotspur", "Tottenham", "Spurs"],
  "West Ham United": ["West Ham United", "West Ham"],
  "Wolverhampton Wanderers": ["Wolverhampton Wanderers", "Wolves", "Wolverhampton"],
};

// Competition definitions with weights
const COMPETITIONS = [
  { name: "Premier League", id: "c9", weight: 1.0 },
  { name: "Champions League", id: "c8", weight: 0.9 },
  { name: "Europa League", id: "c18", weight: 0.8 },
  { name: "EFL Cup", id: "c690", weight: 0.5 },
  { name: "FA Cup", id: "c13", weight: 0.6 },
];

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

// ═══════════════════════════════════════════════════════════════════════
// PER-COMPETITION DATA STRUCTURES
// ═══════════════════════════════════════════════════════════════════════

interface CompetitionData {
  competition: string;
  competitionId: string;
  matches: number;
  weight: number;
  stats: Record<string, number | undefined>;
  incomplete: string[];
  inferredStats: string[];
  dataQuality: 'complete' | 'partial_inferred';
}

interface InferenceRatios {
  [key: string]: number;
}

// ═══════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════

function normalizeToZeroOne(value: number, max: number): number {
  if (max === 0) return 0;
  return Math.min(1, value / max);
}

// ═══════════════════════════════════════════════════════════════════════
// PER-COMPETITION SCRAPING
// ═══════════════════════════════════════════════════════════════════════

async function scrapeCompetitionStats(
  fbrefId: string,
  competitionId: string,
  competitionName: string,
  category: string,
  weight: number
): Promise<CompetitionData | null> {
  const url = `https://fbref.com/en/squads/${fbrefId}/2025-2026/matchlogs/${competitionId}/${category}/`;
  
  const response = await fetch(url);
  
  if (!response.ok) {
    await sleep(RATE_LIMIT_MS);
    return null;
  }
  
  const html = await response.text();
  const $ = cheerio.load(html);
  
  // Count matches
  const matches = $('table[id^="matchlogs_for"] tbody tr').length;
  
  if (matches === 0) {
    await sleep(RATE_LIMIT_MS);
    return null;
  }
  
  // Extract tfoot stats
  const stats: any = {};
  const incomplete: string[] = [];
  
  $('table[id^="matchlogs_for"] tfoot tr td[data-stat]').each((_, cell) => {
    const $cell = $(cell);
    const stat = $cell.attr('data-stat');
    const value = $cell.text().trim();
    
    if (stat && value !== '') {
      const numValue = parseFloat(value.replace(/,/g, ''));
      if (!isNaN(numValue)) {
        stats[stat] = numValue;
      }
      if ($cell.hasClass('incomplete')) {
        incomplete.push(stat);
        stats[stat] = undefined; // Mark as needs inference
      }
    }
  });
  
  await sleep(RATE_LIMIT_MS);
  
  return {
    competition: competitionName,
    competitionId,
    matches,
    weight,
    stats,
    incomplete,
    inferredStats: [],
    dataQuality: incomplete.length === 0 ? 'complete' : 'complete',
  };
}

async function scrapeAllCompetitions(fbrefId: string, category: string): Promise<CompetitionData[]> {
  const results: CompetitionData[] = [];
  
  for (const comp of COMPETITIONS) {
    const data = await scrapeCompetitionStats(fbrefId, comp.id, comp.name, category, comp.weight);
    if (data) {
      results.push(data);
    }
  }
  
  return results;
}

// ═══════════════════════════════════════════════════════════════════════
// STATISTICAL INFERENCE ENGINE
// ═══════════════════════════════════════════════════════════════════════

function calculateInferenceRatios(competitionData: CompetitionData[], category: string): InferenceRatios {
  const ratios: InferenceRatios = {};
  
  // Only use competitions with complete data for ratio calculation
  const complete = competitionData.filter(c => c.incomplete.length === 0);
  
  if (complete.length === 0) {
    return ratios;
  }
  
  // Category-specific ratio calculations
  if (category === 'shooting') {
    let totalShots = 0, totalXg = 0, totalNpxg = 0, totalWeight = 0;
    
    for (const comp of complete) {
      const w = comp.matches * comp.weight;
      totalShots += (comp.stats.shots || 0) * w;
      totalXg += (comp.stats.xg || 0) * w;
      totalNpxg += (comp.stats.npxg || 0) * w;
      totalWeight += w;
    }
    
    ratios.xg_per_shot = totalShots > 0 ? totalXg / totalShots : 0;
    ratios.npxg_per_shot = totalShots > 0 ? totalNpxg / totalShots : 0;
  }
  
  if (category === 'gca') {
    let totalTouches = 0, totalSca = 0, totalGca = 0, totalScaLive = 0, totalTakeOns = 0, totalWeight = 0;
    
    for (const comp of complete) {
      const w = comp.matches * comp.weight;
      const touches = comp.stats.touches || comp.stats.passes || 1000; // Fallback estimate
      totalTouches += touches * w;
      totalSca += (comp.stats.sca || 0) * w;
      totalGca += (comp.stats.gca || 0) * w;
      totalScaLive += (comp.stats.sca_passes_live || 0) * w;
      totalTakeOns += (comp.stats.sca_take_ons || 0) * w;
      totalWeight += w;
    }
    
    ratios.sca_per_touch = totalTouches > 0 ? totalSca / totalTouches : 0;
    ratios.gca_per_sca = totalSca > 0 ? totalGca / totalSca : 0;
    ratios.sca_passes_live_portion = totalSca > 0 ? totalScaLive / totalSca : 0.7;
    ratios.sca_take_ons_portion = totalSca > 0 ? totalTakeOns / totalSca : 0.15;
  }
  
  return ratios;
}

function inferMissingStats(
  competitionData: CompetitionData[],
  ratios: InferenceRatios,
  category: string
): CompetitionData[] {
  return competitionData.map(comp => {
    if (comp.incomplete.length === 0) {
      return comp; // No inference needed
    }
    
    const inferred = JSON.parse(JSON.stringify(comp)); // Deep clone
    const inferredList: string[] = [];
    
    // Category-specific inference
    if (category === 'shooting') {
      if (comp.stats.xg === undefined && comp.stats.shots && ratios.xg_per_shot) {
        inferred.stats.xg = comp.stats.shots * ratios.xg_per_shot;
        inferredList.push('xg');
      }
      
      if (comp.stats.npxg === undefined && comp.stats.shots && ratios.npxg_per_shot) {
        inferred.stats.npxg = comp.stats.shots * ratios.npxg_per_shot;
        inferredList.push('npxg');
      }
    }
    
    if (category === 'gca') {
      if (comp.stats.sca === undefined && ratios.sca_per_touch) {
        const touches = comp.stats.touches || comp.stats.passes || 0;
        if (touches > 0) {
          inferred.stats.sca = touches * ratios.sca_per_touch;
          inferredList.push('sca');
        }
      }
      
      if (comp.stats.gca === undefined && inferred.stats.sca && ratios.gca_per_sca) {
        inferred.stats.gca = inferred.stats.sca * ratios.gca_per_sca;
        inferredList.push('gca');
      }
      
      if (comp.stats.sca_passes_live === undefined && inferred.stats.sca && ratios.sca_passes_live_portion) {
        inferred.stats.sca_passes_live = inferred.stats.sca * ratios.sca_passes_live_portion;
        inferredList.push('sca_passes_live');
      }
      
      if (comp.stats.sca_take_ons === undefined && inferred.stats.sca && ratios.sca_take_ons_portion) {
        inferred.stats.sca_take_ons = inferred.stats.sca * ratios.sca_take_ons_portion;
        inferredList.push('sca_take_ons');
      }
    }
    
    if (inferredList.length > 0) {
      inferred.inferredStats = inferredList;
      inferred.dataQuality = 'partial_inferred';
    }
    
    return inferred;
  });
}

// ═══════════════════════════════════════════════════════════════════════
// WEIGHTED COMPOSITE CALCULATOR
// ═══════════════════════════════════════════════════════════════════════

function createWeightedComposite(competitionData: CompetitionData[]): Record<string, number> {
  const composite: any = {};
  const weights: any = {};
  
  for (const comp of competitionData) {
    const matchWeight = comp.matches * comp.weight;
    
    for (const [stat, value] of Object.entries(comp.stats)) {
      if (value !== undefined && typeof value === 'number') {
        composite[stat] = (composite[stat] || 0) + (value * matchWeight);
        weights[stat] = (weights[stat] || 0) + matchWeight;
      }
    }
  }
  
  // Normalize by total weight
  for (const stat in composite) {
    if (weights[stat] > 0) {
      composite[stat] = composite[stat] / weights[stat];
    }
  }
  
  return composite;
}

// ═══════════════════════════════════════════════════════════════════════
// FORMATION SCRAPING (Unchanged)
// ═══════════════════════════════════════════════════════════════════════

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

// ═══════════════════════════════════════════════════════════════════════
// ENHANCED TACTICAL SLIDER CALCULATION
// ═══════════════════════════════════════════════════════════════════════

async function calculateDetailedSliders(fbrefId: string) {
  console.log("      📥 Scraping per-competition tactical data...");
  
  // Scrape each category across all competitions
  const defenseComps = await scrapeAllCompetitions(fbrefId, "defense");
  const shootingComps = await scrapeAllCompetitions(fbrefId, "shooting");
  const passingComps = await scrapeAllCompetitions(fbrefId, "passing");
  const passingTypesComps = await scrapeAllCompetitions(fbrefId, "passing_types");
  const gcaComps = await scrapeAllCompetitions(fbrefId, "gca");
  const possessionComps = await scrapeAllCompetitions(fbrefId, "possession");
  
  console.log(`         ✅ Scraped ${shootingComps.length} competitions for each category`);
  
  // Calculate inference ratios
  const shootingRatios = calculateInferenceRatios(shootingComps, 'shooting');
  const gcaRatios = calculateInferenceRatios(gcaComps, 'gca');
  
  // Infer missing stats
  const shootingComplete = inferMissingStats(shootingComps, shootingRatios, 'shooting');
  const gcaComplete = inferMissingStats(gcaComps, gcaRatios, 'gca');
  
  // Log inference info
  const inferredComps = shootingComplete.filter(c => c.inferredStats.length > 0);
  if (inferredComps.length > 0) {
    console.log(`         📊 Inferred stats for: ${inferredComps.map(c => c.competition).join(', ')}`);
  }
  
  // Create weighted composites
  const defense = createWeightedComposite(defenseComps);
  const shooting = createWeightedComposite(shootingComplete);
  const passing = createWeightedComposite(passingComps);
  const passingTypes = createWeightedComposite(passingTypesComps);
  const gca = createWeightedComposite(gcaComplete);
  const possession = createWeightedComposite(possessionComps);
  
  // Calculate pressing ratios
  const attackingThirdRatio = defense.tackles_att_3rd && defense.tackles
    ? defense.tackles_att_3rd / defense.tackles
    : 0;
  
  const restDefenseRisk = Math.min(1, attackingThirdRatio * 2);
  
  // Build sliders (FIXED stat names)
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
      scaPasses: normalizeToZeroOne(gca.sca_passes_live || 0, 100), // FIXED
      scaDribbles: normalizeToZeroOne(gca.sca_take_ons || 0, 30),    // FIXED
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
  
  console.log(`      📊 Composite: xG=${shooting.xg?.toFixed(2) || 0}, SCA=${gca.sca?.toFixed(0) || 0}, Press=${sliders.press.toFixed(2)}`);
  
  // Return rich data structure
  return {
    sliders,
    competitionBreakdown: {
      defense: defenseComps,
      shooting: shootingComplete,
      passing: passingComps,
      passingTypes: passingTypesComps,
      gca: gcaComplete,
      possession: possessionComps,
    },
    inferenceRatios: {
      shooting: shootingRatios,
      gca: gcaRatios,
    },
    composite: {
      defense,
      shooting,
      passing,
      passingTypes,
      gca,
      possession,
    },
  };
}

// ═══════════════════════════════════════════════════════════════════════
// PLAYER SCRAPING (ENHANCED with Team Variant Matching)
// ═══════════════════════════════════════════════════════════════════════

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
  
  // FIXED: Use team variants instead of first word
  const teamVariants = TEAM_NAME_VARIANTS[canonicalTeamName] || [canonicalTeamName];
  
  // Standard stats
  $('table[id^="stats_standard"] tbody tr').each((_, row) => {
    const $row = $(row);
    const yearId = $row.find('[data-stat="year_id"]').text().trim();
    
    if (yearId.includes("2025-2026")) {
      const team = $row.find('[data-stat="team"] a').text().trim();
      
      // FIXED: Match using team variants
      if (teamVariants.some(variant => team.includes(variant))) {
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
      if (teamVariants.some(variant => team.includes(variant))) {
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
      if (teamVariants.some(variant => team.includes(variant))) {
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
      if (teamVariants.some(variant => team.includes(variant))) {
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
      if (teamVariants.some(variant => team.includes(variant))) {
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
      if (teamVariants.some(variant => team.includes(variant))) {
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

// ═══════════════════════════════════════════════════════════════════════
// TEAM ENRICHMENT
// ═══════════════════════════════════════════════════════════════════════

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
  
  // Calculate detailed sliders with NEW architecture
  const tacticData = await calculateDetailedSliders(mapping.fbrefId);
  
  // CREATE tactic
  console.log("   ⚽ Creating tactic...");
  const roles = DEFAULT_ROLES_MAP[formations.primary] || DEFAULT_ROLES_MAP["4-3-3"];
  
  // Package all tactical data together (sliders field is v.any() so supports rich structure)
  const fullTacticalData = {
    ...tacticData.sliders, // Spread normalized sliders at top level
    _meta: {
      competitionBreakdown: tacticData.competitionBreakdown,
      inferenceRatios: tacticData.inferenceRatios,
      composite: tacticData.composite,
    },
  };
  
  const tacticId = await client.mutation(api.tactics.create, {
    name: `${canonicalName} 2025/26`,
    teamId,
    managerId,
    formation: formations.primary,
    inPossessionShape: formations.inPossession,
    outOfPossessionShape: formations.outOfPossession,
    sliders: fullTacticalData, // All data in sliders field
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
      
      // FIXED: Only skip if scraping failed completely
      if (!playerData) {
        console.log(`         ⚠️  Skipping (player page scrape failed)`);
        continue;
      }
      
      // FIXED: Allow 0-minute players
      if (playerData.stats.totals.minutes === 0) {
        console.log(`         ⚠️  Creating player with 0 minutes`);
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

// ═══════════════════════════════════════════════════════════════════════
// MAIN EXECUTION
// ═══════════════════════════════════════════════════════════════════════

async function main() {
  console.log("\n" + "=".repeat(70));
  console.log("🚀 MEGA ENRICHMENT V2 - 2025/26 SEASON");
  console.log("   WITH STATISTICAL INFERENCE & PER-COMPETITION DATA");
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
  console.log("✅ MEGA ENRICHMENT V2 COMPLETE");
  console.log("=".repeat(70));
}

main().catch(console.error);

