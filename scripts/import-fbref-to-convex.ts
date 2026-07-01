/**
 * FBRef to Convex Importer (Local Script)
 * 
 * Reads FBRef data from local files and imports to Convex.
 * Run: npx tsx scripts/import-fbref-to-convex.ts --mode dry-run
 */

import fs from "fs";
import path from "path";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";

// ============================================================================
// Configuration
// ============================================================================

const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL || process.env.CONVEX_URL;
const DATA_PATH = path.join(process.cwd(), "data/fbref/2025-26/epl/profiles.per90.json");
const SEASON_YEAR = "2025/2026"; // Updated to match current season

if (!CONVEX_URL) {
  console.error("❌ CONVEX_URL not set. Please set NEXT_PUBLIC_CONVEX_URL in .env.local");
  process.exit(1);
}

// ============================================================================
// Team Name Mapping
// ============================================================================

const TEAM_NAME_MAP: Record<string, string> = {
  "Manchester Utd": "Manchester United FC",
  "Manchester United": "Manchester United FC",
  "Man United": "Manchester United FC",
  "Spurs": "Tottenham Hotspur FC",
  "Tottenham": "Tottenham Hotspur FC",
  "Newcastle Utd": "Newcastle United FC",
  "Newcastle": "Newcastle United FC",
  "West Ham": "West Ham United FC",
  "Nott'ham Forest": "Nottingham Forest FC",
  "Nottingham": "Nottingham Forest FC",
  "Wolves": "Wolverhampton Wanderers FC",
  "Brighton": "Brighton & Hove Albion FC",
  "Crystal Palace": "Crystal Palace FC",
  "Bournemouth": "AFC Bournemouth",
  "Ipswich Town": "Ipswich Town FC",
  "Leicester City": "Leicester City FC",
  "Everton": "Everton FC",
  "Fulham": "Fulham FC",
  "Brentford": "Brentford FC",
  "Chelsea": "Chelsea FC",
  "Arsenal": "Arsenal FC",
  "Liverpool": "Liverpool FC",
  "Aston Villa": "Aston Villa FC",
  "Manchester City": "Manchester City FC",
  "Southampton": "Southampton FC",
  // Promoted teams (2025/26)
  "Leeds United": "Leeds United FC",
  "Leeds": "Leeds United FC",
  "Burnley": "Burnley FC",
  "Sunderland": "Sunderland AFC",
};

function normalizeTeamName(fbrefName: string): string {
  return TEAM_NAME_MAP[fbrefName] || fbrefName;
}

// ============================================================================
// Name Matching
// ============================================================================

function levenshteinDistance(a: string, b: string): number {
  const matrix: number[][] = [];
  for (let i = 0; i <= b.length; i++) matrix[i] = [i];
  for (let j = 0; j <= a.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }
  return matrix[b.length][a.length];
}

function normalizeName(name: string): string {
  return name.toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim();
}

function namesMatch(name1: string, name2: string): { match: boolean; confidence: "exact" | "fuzzy" | "none" } {
  const n1 = normalizeName(name1);
  const n2 = normalizeName(name2);

  if (n1 === n2) return { match: true, confidence: "exact" };

  const distance = levenshteinDistance(n1, n2);
  const maxLength = Math.max(n1.length, n2.length);
  const similarity = 1 - distance / maxLength;

  if (similarity > 0.85) return { match: true, confidence: "fuzzy" };
  return { match: false, confidence: "none" };
}

// ============================================================================
// Main Script
// ============================================================================

async function main() {
  const args = process.argv.slice(2);
  const modeArg = args.find(arg => arg.startsWith('--mode='));
  const mode = modeArg ? modeArg.split('=')[1] : 'safe';

  if (!['dry-run', 'safe', 'force'].includes(mode)) {
    console.error(`❌ Invalid mode: ${mode}. Use: dry-run, safe, or force`);
    process.exit(1);
  }

  console.log(`\n🔄 FBRef Import - Mode: ${mode.toUpperCase()}`);
  console.log(`📅 Season: ${SEASON_YEAR}`);
  console.log(`📡 Convex: ${CONVEX_URL}\n`);

  // Load FBRef data
  console.log(`📂 Loading data from: ${DATA_PATH}`);
  const fbrefData = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
  console.log(`✅ Loaded ${fbrefData.length} players from FBRef\n`);

  // Connect to Convex
  const client = new ConvexHttpClient(CONVEX_URL);

  // Get season
  const seasons = await client.query(api.seasons.list, {});
  const season = seasons.find((s: any) => s.year === SEASON_YEAR);
  
  if (!season) {
    console.error(`❌ Season ${SEASON_YEAR} not found. Available: ${seasons.map((s: any) => s.year).join(", ")}`);
    process.exit(1);
  }

  console.log(`📊 Found season: ${season.comp} ${season.year} (${season._id})\n`);

  // Get all teams
  const teams = await client.query(api.teams.list, {});
  const teamMap = new Map(teams.map((t: any) => [t.name, t]));

  // Get all profiles
  const allProfiles = await client.query(api.profiles.listBySeason, { seasonId: season._id });
  console.log(`📋 Found ${allProfiles.length} existing profiles in database\n`);

  // Match players
  console.log("🔍 Matching FBRef players to database...\n");
  
  const matches = [];
  for (const fbrefPlayer of fbrefData) {
    const normalizedTeam = normalizeTeamName(fbrefPlayer.squad);
    const team = teamMap.get(normalizedTeam);

    if (!team) {
      matches.push({
        fbrefPlayer,
        confidence: "none",
        reason: `Team not found: ${fbrefPlayer.squad}`,
      });
      continue;
    }

    let bestMatch: any = null;
    let bestConfidence: "exact" | "fuzzy" | "none" = "none";

    for (const profile of allProfiles) {
      if (!profile.player || profile.teamId !== team._id) continue;

      const nameMatch = namesMatch(fbrefPlayer.player, profile.player.name);
      if (nameMatch.match) {
        if (nameMatch.confidence === "exact" || !bestMatch) {
          bestMatch = profile;
          bestConfidence = nameMatch.confidence;
        }
        if (nameMatch.confidence === "exact") break;
      }
    }

    if (bestMatch && bestMatch.player) {
      matches.push({
        fbrefPlayer,
        matchedPlayerId: bestMatch.player._id,
        matchedPlayerName: bestMatch.player.name,
        matchedTeam: normalizedTeam,
        confidence: bestConfidence,
      });
    } else {
      matches.push({
        fbrefPlayer,
        confidence: "none",
        reason: `No player match for ${fbrefPlayer.player} at ${normalizedTeam}`,
      });
    }
  }

  // Report results
  const exactMatches = matches.filter((m: any) => m.confidence === "exact");
  const fuzzyMatches = matches.filter((m: any) => m.confidence === "fuzzy");
  const noMatches = matches.filter((m: any) => m.confidence === "none");

  console.log("=".repeat(60));
  console.log("📊 MATCHING RESULTS");
  console.log("=".repeat(60));
  console.log(`✅ Exact matches: ${exactMatches.length}`);
  console.log(`⚠️  Fuzzy matches: ${fuzzyMatches.length}`);
  console.log(`❌ No matches: ${noMatches.length}`);
  console.log("=".repeat(60) + "\n");

  if (exactMatches.length > 0) {
    console.log("Sample exact matches (first 5):");
    exactMatches.slice(0, 5).forEach((m: any) => {
      console.log(`  ✅ ${m.fbrefPlayer.player} (${m.fbrefPlayer.squad}) → ${m.matchedPlayerName}`);
    });
    console.log();
  }

  if (fuzzyMatches.length > 0) {
    console.log("Sample fuzzy matches (first 5):");
    fuzzyMatches.slice(0, 5).forEach((m: any) => {
      console.log(`  ⚠️  ${m.fbrefPlayer.player} → ${m.matchedPlayerName}`);
    });
    console.log();
  }

  if (noMatches.length > 0) {
    console.log("Sample unmatched (first 10):");
    noMatches.slice(0, 10).forEach((m: any) => {
      console.log(`  ❌ ${m.fbrefPlayer.player} (${m.fbrefPlayer.squad}): ${m.reason}`);
    });
    console.log();
  }

  // Dry-run? Stop here
  if (mode === "dry-run") {
    console.log("🔍 DRY RUN - No changes made to database\n");
    return;
  }

  // Import
  const matchesToImport = mode === "force" ? [...exactMatches, ...fuzzyMatches] : exactMatches;
  console.log(`\n🚀 Importing ${matchesToImport.length} players...\n`);

  let imported = 0;
  let failed = 0;

  for (const match of matchesToImport) {
    if (!match.matchedPlayerId) continue;

    try {
      const per90Stats: Record<string, number> = {};
      for (const [key, value] of Object.entries(match.fbrefPlayer)) {
        if (key !== "player" && key !== "squad" && key !== "minutes" && typeof value === "number") {
          per90Stats[key] = value;
        }
      }

      await client.mutation(api.profiles.updatePer90Stats, {
        playerId: match.matchedPlayerId,
        seasonId: season._id,
        per90Stats,
        mode: mode as any,
      });

      imported++;
      if (imported % 50 === 0) {
        console.log(`  Progress: ${imported}/${matchesToImport.length}...`);
      }
    } catch (error: any) {
      console.error(`  ❌ Failed: ${match.fbrefPlayer.player}: ${error.message}`);
      failed++;
    }
  }

  console.log("\n" + "=".repeat(60));
  console.log("✅ IMPORT COMPLETE");
  console.log("=".repeat(60));
  console.log(`Imported: ${imported}`);
  console.log(`Failed: ${failed}`);
  console.log(`Skipped: ${noMatches.length}\n`);
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});

