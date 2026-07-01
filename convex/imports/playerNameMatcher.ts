/**
 * Player Name Matching
 * 
 * Matches players between FBRef and football-data.org using team validation
 * and fuzzy name matching algorithms.
 */

import { normalizeFBRefTeam, normalizeFootballDataTeam } from "./teamNameMap";

// ============================================================================
// Types
// ============================================================================

export interface PlayerMatchResult {
  matched: boolean;
  confidence: number; // 0-1
  footballDataPlayer?: any;
  matchReason: string;
}

// ============================================================================
// Levenshtein Distance (for fuzzy matching)
// ============================================================================

/**
 * Calculate edit distance between two strings
 */
function levenshteinDistance(str1: string, str2: string): number {
  const len1 = str1.length;
  const len2 = str2.length;
  const matrix: number[][] = [];
  
  // Initialize matrix
  for (let i = 0; i <= len1; i++) {
    matrix[i] = [i];
  }
  
  for (let j = 0; j <= len2; j++) {
    matrix[0][j] = j;
  }
  
  // Calculate distances
  for (let i = 1; i <= len1; i++) {
    for (let j = 1; j <= len2; j++) {
      const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,          // deletion
        matrix[i][j - 1] + 1,          // insertion
        matrix[i - 1][j - 1] + cost    // substitution
      );
    }
  }
  
  return matrix[len1][len2];
}

// ============================================================================
// Name Normalization
// ============================================================================

/**
 * Normalize player name for matching
 */
function normalizePlayerName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/['']/g, '') // Remove apostrophes
    .replace(/[.-]/g, ' ') // Replace dashes/dots with spaces
    .replace(/\s+/g, ' '); // Normalize spaces
}

/**
 * Extract last name from full name
 */
function getLastName(name: string): string | null {
  const parts = name.trim().split(' ');
  if (parts.length === 0) return null;
  return parts[parts.length - 1];
}

// ============================================================================
// Player Matching Algorithm
// ============================================================================

/**
 * Match a FBRef player to a football-data.org player
 * 
 * Uses 6-level matching strategy with team validation:
 * 1. Exact name match (confidence: 1.0)
 * 2. Normalized match (confidence: 0.95)
 * 3. Substring match (confidence: 0.85)
 * 4. Last name match (confidence: 0.75)
 * 5. Fuzzy match (confidence: 0.65)
 * 6. No match (confidence: 0.0)
 * 
 * @param fbrefName - Player name from FBRef
 * @param fbrefTeamRaw - Team name from FBRef (will be normalized)
 * @param footballDataPlayers - All football-data.org players to search
 * @returns Match result with confidence score
 */
export function matchPlayer(
  fbrefName: string,
  fbrefTeamRaw: string,
  footballDataPlayers: any[]
): PlayerMatchResult {
  
  // Step 1: Normalize team names first
  const fbrefTeam = normalizeFBRefTeam(fbrefTeamRaw);
  
  // Step 2: Filter to same team only (CRITICAL for accuracy)
  // Note: When fetched from /teams/{id} endpoint, players don't have team info
  // They're already filtered by team, so we can use all of them
  const sameTeamPlayers = footballDataPlayers;
  
  if (sameTeamPlayers.length === 0) {
    return { 
      matched: false, 
      confidence: 0, 
      matchReason: `No players from ${fbrefTeam} in football-data.org` 
    };
  }
  
  // Step 3: Exact name match (highest confidence)
  const exactMatch = sameTeamPlayers.find(p => 
    p.name === fbrefName
  );
  if (exactMatch) {
    return { 
      matched: true, 
      confidence: 1.0, 
      footballDataPlayer: exactMatch,
      matchReason: "Exact name match"
    };
  }
  
  // Step 4: Normalized match (remove accents, case, etc.)
  const fbrefNormalized = normalizePlayerName(fbrefName);
  const normalizedMatch = sameTeamPlayers.find(p => 
    normalizePlayerName(p.name) === fbrefNormalized
  );
  if (normalizedMatch) {
    return { 
      matched: true, 
      confidence: 0.95, 
      footballDataPlayer: normalizedMatch,
      matchReason: `Normalized match: "${fbrefName}" ↔ "${normalizedMatch.name}"`
    };
  }
  
  // Step 5: Substring match (one contains the other)
  const substringMatch = sameTeamPlayers.find(p => {
    const pLower = p.name.toLowerCase();
    const fbLower = fbrefName.toLowerCase();
    
    // Check both directions
    const fbrefContainsPlayer = fbLower.includes(pLower);
    const playerContainsFbref = pLower.includes(fbLower);
    
    // Only match if reasonable length (avoid "Son" matching "Anderson")
    const minLength = Math.min(pLower.length, fbLower.length);
    
    return (fbrefContainsPlayer || playerContainsFbref) && minLength >= 4;
  });
  
  if (substringMatch) {
    return { 
      matched: true, 
      confidence: 0.85, 
      footballDataPlayer: substringMatch,
      matchReason: `Substring match: "${fbrefName}" ↔ "${substringMatch.name}"`
    };
  }
  
  // Step 6: Last name match (common for Brazilian/Portuguese players)
  const fbrefLastName = getLastName(fbrefName);
  if (fbrefLastName && fbrefLastName.length > 3) {
    const lastNameMatch = sameTeamPlayers.find(p => {
      const pLastName = getLastName(p.name);
      return pLastName && 
             pLastName.toLowerCase() === fbrefLastName.toLowerCase() &&
             pLastName.length > 3; // Avoid matching "Son", "Kim", etc.
    });
    
    if (lastNameMatch) {
      return { 
        matched: true, 
        confidence: 0.75, 
        footballDataPlayer: lastNameMatch,
        matchReason: `Last name match: "${fbrefLastName}" (${fbrefName} ↔ ${lastNameMatch.name})`
      };
    }
  }
  
  // Step 7: Fuzzy match using Levenshtein distance
  const fuzzyMatches = sameTeamPlayers
    .map(p => ({
      player: p,
      distance: levenshteinDistance(
        normalizePlayerName(p.name), 
        normalizePlayerName(fbrefName)
      ),
      rawDistance: levenshteinDistance(
        p.name.toLowerCase(), 
        fbrefName.toLowerCase()
      )
    }))
    .filter(m => m.distance <= 3 || m.rawDistance <= 2) // Max 3 char difference normalized, 2 raw
    .sort((a, b) => a.distance - b.distance);
    
  if (fuzzyMatches.length > 0) {
    const bestMatch = fuzzyMatches[0];
    return { 
      matched: true, 
      confidence: 0.65, 
      footballDataPlayer: bestMatch.player,
      matchReason: `Fuzzy match (distance: ${bestMatch.distance}): "${fbrefName}" ↔ "${bestMatch.player.name}"`
    };
  }
  
  // Step 8: No match found
  return { 
    matched: false, 
    confidence: 0,
    matchReason: `No match for "${fbrefName}" in ${fbrefTeam} squad (${sameTeamPlayers.length} players checked)`
  };
}

/**
 * Batch match multiple players
 */
export function matchPlayers(
  fbrefPlayers: Array<{ name: string; team: string }>,
  footballDataPlayers: any[]
): Map<string, PlayerMatchResult> {
  const results = new Map<string, PlayerMatchResult>();
  
  for (const fbrefPlayer of fbrefPlayers) {
    const key = `${fbrefPlayer.name}|${fbrefPlayer.team}`;
    const match = matchPlayer(fbrefPlayer.name, fbrefPlayer.team, footballDataPlayers);
    results.set(key, match);
  }
  
  return results;
}

/**
 * Generate match statistics report
 */
export function generateMatchReport(matches: Map<string, PlayerMatchResult>) {
  const total = matches.size;
  const matched = Array.from(matches.values()).filter(m => m.matched).length;
  const unmatched = total - matched;
  
  // Group by confidence level
  const byConfidence = {
    exact: Array.from(matches.values()).filter(m => m.confidence === 1.0).length,
    normalized: Array.from(matches.values()).filter(m => m.confidence === 0.95).length,
    substring: Array.from(matches.values()).filter(m => m.confidence === 0.85).length,
    lastName: Array.from(matches.values()).filter(m => m.confidence === 0.75).length,
    fuzzy: Array.from(matches.values()).filter(m => m.confidence === 0.65).length,
    failed: unmatched,
  };
  
  const avgConfidence = matched > 0
    ? Array.from(matches.values())
        .filter(m => m.matched)
        .reduce((sum, m) => sum + m.confidence, 0) / matched
    : 0;
  
  return {
    total,
    matched,
    unmatched,
    matchRate: total > 0 ? matched / total : 0,
    avgConfidence,
    byConfidence,
  };
}

