/**
 * FBRef Data Importer
 * 
 * Imports per90 statistics from FBRef into player profiles.
 * Preserves existing data while adding/updating per90 stats.
 * 
 * Modes:
 * - dry-run: Preview what would be imported (no changes)
 * - safe: Merge per90 data into existing profiles (default)
 * - force: Replace per90 data completely
 */

"use node";

import { action } from "../_generated/server";
import { v } from "convex/values";
import { api } from "../_generated/api";

// ============================================================================
// Types
// ============================================================================

interface FBRefPlayer {
  player: string;
  squad: string;
  minutes: number;
  [key: string]: any; // per90 stats
}

interface MatchResult {
  fbrefPlayer: FBRefPlayer;
  matchedPlayerId?: any; // Id<"players"> but avoiding type complexity
  matchedPlayerName?: string;
  matchedTeam?: string;
  confidence: "exact" | "fuzzy" | "none";
  reason?: string;
}

// ============================================================================
// Team Name Mapping
// ============================================================================

const TEAM_NAME_MAP: Record<string, string> = {
  // FBRef name → Database name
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
// Player Name Matching
// ============================================================================

/**
 * Levenshtein distance for fuzzy name matching
 */
function levenshteinDistance(a: string, b: string): number {
  const matrix: number[][] = [];

  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }

  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }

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

/**
 * Normalize player name for matching
 */
function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\./g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Check if names match (exact or fuzzy)
 */
function namesMatch(name1: string, name2: string): { match: boolean; confidence: "exact" | "fuzzy" | "none" } {
  const n1 = normalizeName(name1);
  const n2 = normalizeName(name2);

  // Exact match
  if (n1 === n2) {
    return { match: true, confidence: "exact" };
  }

  // Fuzzy match (allow small differences)
  const distance = levenshteinDistance(n1, n2);
  const maxLength = Math.max(n1.length, n2.length);
  const similarity = 1 - distance / maxLength;

  if (similarity > 0.85) {
    return { match: true, confidence: "fuzzy" };
  }

  return { match: false, confidence: "none" };
}

// ============================================================================
// Main Import Action
// ============================================================================

export const importPer90Stats = action({
  args: {
    mode: v.optional(v.union(
      v.literal("dry-run"),
      v.literal("safe"),
      v.literal("force")
    )),
    seasonYear: v.optional(v.string()), // e.g., "2024/2025"
  },
  handler: async (ctx, args) => {
    const mode = args.mode || "safe";
    const seasonYear = args.seasonYear || "2024/2025";

    console.log(`\n🔄 FBRef Import - Mode: ${mode.toUpperCase()}`);
    console.log(`📅 Season: ${seasonYear}\n`);

    // Step 1: Load FBRef data
    const fs = require("fs");
    const path = require("path");
    const dataPath = path.join(process.cwd(), "data/fbref/2025-26/epl/profiles.per90.json");
    
    let fbrefData: FBRefPlayer[];
    try {
      const rawData = fs.readFileSync(dataPath, "utf8");
      fbrefData = JSON.parse(rawData);
      console.log(`✅ Loaded ${fbrefData.length} players from FBRef\n`);
    } catch (error) {
      throw new Error(`Failed to load FBRef data: ${error}`);
    }

    // Step 2: Get season from database
    const seasons = await ctx.runQuery(api.seasons.list, {});
    const season = seasons.find((s: any) => s.year === seasonYear);
    
    if (!season) {
      throw new Error(`Season ${seasonYear} not found in database. Available: ${seasons.map((s: any) => s.year).join(", ")}`);
    }

    console.log(`📊 Found season: ${season.comp} ${season.year} (${season._id})\n`);

    // Step 3: Get all teams
    const teams = await ctx.runQuery(api.teams.list, {});
    const teamMap = new Map(teams.map((t: any) => [t.name, t]));

    // Step 4: Get all players and profiles
    const allProfiles = await ctx.runQuery(api.profiles.listBySeason, { seasonId: season._id });
    
    console.log(`📋 Found ${allProfiles.length} existing profiles in database\n`);

    // Step 5: Match FBRef players to database players
    const matches: MatchResult[] = [];
    
    for (const fbrefPlayer of fbrefData) {
      const normalizedTeam = normalizeTeamName(fbrefPlayer.squad);
      const team = teamMap.get(normalizedTeam);

      if (!team) {
        matches.push({
          fbrefPlayer,
          confidence: "none",
          reason: `Team not found: ${fbrefPlayer.squad} (normalized: ${normalizedTeam})`,
        });
        continue;
      }

      // Try to find matching player in database
      let bestMatch: typeof allProfiles[0] | null = null;
      let bestConfidence: "exact" | "fuzzy" | "none" = "none";

      for (const profile of allProfiles) {
        if (!profile.player) continue;
        if (profile.teamId !== (team as any)._id) continue;

        const nameMatch = namesMatch(fbrefPlayer.player, profile.player.name);
        
        if (nameMatch.match) {
          if (nameMatch.confidence === "exact" || !bestMatch) {
            bestMatch = profile;
            bestConfidence = nameMatch.confidence;
          }
          if (nameMatch.confidence === "exact") break; // Perfect match, stop looking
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
          reason: `No player match found for ${fbrefPlayer.player} at ${normalizedTeam}`,
        });
      }
    }

    // Step 6: Report results
    const exactMatches = matches.filter(m => m.confidence === "exact");
    const fuzzyMatches = matches.filter(m => m.confidence === "fuzzy");
    const noMatches = matches.filter(m => m.confidence === "none");

    console.log("=" .repeat(60));
    console.log("📊 MATCHING RESULTS");
    console.log("=" .repeat(60));
    console.log(`✅ Exact matches: ${exactMatches.length}`);
    console.log(`⚠️  Fuzzy matches: ${fuzzyMatches.length}`);
    console.log(`❌ No matches: ${noMatches.length}`);
    console.log("=" .repeat(60) + "\n");

    // Show sample matches
    if (exactMatches.length > 0) {
      console.log("Sample exact matches (first 5):");
      exactMatches.slice(0, 5).forEach(m => {
        console.log(`  ✅ ${m.fbrefPlayer.player} (${m.fbrefPlayer.squad}) → ${m.matchedPlayerName} (${m.matchedTeam})`);
      });
      console.log();
    }

    if (fuzzyMatches.length > 0) {
      console.log("Sample fuzzy matches (first 5):");
      fuzzyMatches.slice(0, 5).forEach(m => {
        console.log(`  ⚠️  ${m.fbrefPlayer.player} → ${m.matchedPlayerName} (might be wrong)`);
      });
      console.log();
    }

    if (noMatches.length > 0) {
      console.log("Sample unmatched (first 10):");
      noMatches.slice(0, 10).forEach(m => {
        console.log(`  ❌ ${m.fbrefPlayer.player} (${m.fbrefPlayer.squad}): ${m.reason}`);
      });
      console.log();
    }

    // Step 7: Execute import (if not dry-run)
    if (mode === "dry-run") {
      console.log("🔍 DRY RUN - No changes made to database\n");
      return {
        mode: "dry-run",
        totalPlayers: fbrefData.length,
        exactMatches: exactMatches.length,
        fuzzyMatches: fuzzyMatches.length,
        noMatches: noMatches.length,
        wouldImport: exactMatches.length + fuzzyMatches.length,
      };
    }

    // Import matched players
    let imported = 0;
    let failed = 0;

    const matchesToImport = mode === "force" 
      ? [...exactMatches, ...fuzzyMatches]
      : exactMatches; // Safe mode: only exact matches

    console.log(`\n🚀 Importing ${matchesToImport.length} players...\n`);

    for (const match of matchesToImport) {
      if (!match.matchedPlayerId) continue;

      try {
        // Extract per90 stats (exclude metadata fields)
        const per90Stats: Record<string, number> = {};
        for (const [key, value] of Object.entries(match.fbrefPlayer)) {
          if (key !== "player" && key !== "squad" && key !== "minutes" && typeof value === "number") {
            per90Stats[key] = value;
          }
        }

        // Update profile with per90 stats
        await ctx.runMutation(api.profiles.updatePer90Stats, {
          playerId: match.matchedPlayerId,
          seasonId: season._id,
          per90Stats,
          mode: mode as "safe" | "force",
        });

        imported++;
        
        if (imported % 50 === 0) {
          console.log(`  Progress: ${imported}/${matchesToImport.length}...`);
        }
      } catch (error) {
        console.error(`  ❌ Failed to import ${match.fbrefPlayer.player}: ${error}`);
        failed++;
      }
    }

    console.log("\n" + "=" .repeat(60));
    console.log("✅ IMPORT COMPLETE");
    console.log("=" .repeat(60));
    console.log(`Imported: ${imported}`);
    console.log(`Failed: ${failed}`);
    console.log(`Skipped: ${noMatches.length}\n`);

    return {
      mode,
      totalPlayers: fbrefData.length,
      exactMatches: exactMatches.length,
      fuzzyMatches: fuzzyMatches.length,
      noMatches: noMatches.length,
      imported,
      failed,
    };
  },
});

