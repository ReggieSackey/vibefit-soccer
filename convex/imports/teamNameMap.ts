/**
 * Team Name Normalization
 * 
 * Maps team names from different sources to canonical names.
 * Critical for matching players across FBRef and football-data.org.
 */

// ============================================================================
// Canonical Team Names (2025/26 Premier League)
// ============================================================================

export const CANONICAL_TEAM_NAMES = [
  "Manchester United FC",
  "Manchester City FC",
  "Liverpool FC",
  "Arsenal FC",
  "Chelsea FC",
  "Tottenham Hotspur FC",
  "Newcastle United FC",
  "Aston Villa FC",
  "Brighton & Hove Albion FC",
  "West Ham United FC",
  "Everton FC",
  "Nottingham Forest FC",
  "Fulham FC",
  "Brentford FC",
  "Crystal Palace FC",
  "Wolverhampton Wanderers FC",
  "AFC Bournemouth",
  "Leicester City FC",
  "Ipswich Town FC",
  "Southampton FC",
] as const;

// ============================================================================
// FBRef Name Mappings
// ============================================================================

export const FBREF_TO_CANONICAL: Record<string, string> = {
  // Manchester teams
  "Manchester Utd": "Manchester United FC",
  "Manchester United": "Manchester United FC",
  "Man United": "Manchester United FC",
  "Manchester City": "Manchester City FC",
  "Man City": "Manchester City FC",
  
  // London teams
  "Arsenal": "Arsenal FC",
  "Chelsea": "Chelsea FC",
  "Tottenham": "Tottenham Hotspur FC",
  "Spurs": "Tottenham Hotspur FC",
  "West Ham": "West Ham United FC",
  "Crystal Palace": "Crystal Palace FC",
  "Fulham": "Fulham FC",
  "Brentford": "Brentford FC",
  
  // Other teams
  "Liverpool": "Liverpool FC",
  "Newcastle Utd": "Newcastle United FC",
  "Newcastle": "Newcastle United FC",
  "Aston Villa": "Aston Villa FC",
  "Brighton": "Brighton & Hove Albion FC",
  "Everton": "Everton FC",
  "Nott'ham Forest": "Nottingham Forest FC",
  "Nottingham Forest": "Nottingham Forest FC",
  "Nottingham": "Nottingham Forest FC",
  "Wolves": "Wolverhampton Wanderers FC",
  "Wolverhampton": "Wolverhampton Wanderers FC",
  "Bournemouth": "AFC Bournemouth",
  "AFC Bournemouth": "AFC Bournemouth",
  "Leicester City": "Leicester City FC",
  "Leicester": "Leicester City FC",
  "Ipswich Town": "Ipswich Town FC",
  "Ipswich": "Ipswich Town FC",
  "Southampton": "Southampton FC",
  
  // Promoted/relegated teams that might appear
  "Leeds United": "Leeds United FC",
  "Leeds": "Leeds United FC",
  "Burnley": "Burnley FC",
  "Luton Town": "Luton Town FC",
  "Luton": "Luton Town FC",
  "Sheffield United": "Sheffield United FC",
  "Sheffield Utd": "Sheffield United FC",
};

// ============================================================================
// Football-data.org Name Mappings
// ============================================================================

export const FOOTBALL_DATA_TO_CANONICAL: Record<string, string> = {
  // Most football-data.org names are already canonical
  "Manchester United FC": "Manchester United FC",
  "Manchester City FC": "Manchester City FC",
  "Liverpool FC": "Liverpool FC",
  "Arsenal FC": "Arsenal FC",
  "Chelsea FC": "Chelsea FC",
  "Tottenham Hotspur FC": "Tottenham Hotspur FC",
  "Newcastle United FC": "Newcastle United FC",
  "Aston Villa FC": "Aston Villa FC",
  "Brighton & Hove Albion FC": "Brighton & Hove Albion FC",
  "Brighton and Hove Albion FC": "Brighton & Hove Albion FC", // Alternate
  "West Ham United FC": "West Ham United FC",
  "Everton FC": "Everton FC",
  "Nottingham Forest FC": "Nottingham Forest FC",
  "Fulham FC": "Fulham FC",
  "Brentford FC": "Brentford FC",
  "Crystal Palace FC": "Crystal Palace FC",
  "Wolverhampton Wanderers FC": "Wolverhampton Wanderers FC",
  "AFC Bournemouth": "AFC Bournemouth",
  "Leicester City FC": "Leicester City FC",
  "Ipswich Town FC": "Ipswich Town FC",
  "Southampton FC": "Southampton FC",
};

// ============================================================================
// Normalization Functions
// ============================================================================

/**
 * Normalize FBRef team name to canonical
 */
export function normalizeFBRefTeam(fbrefName: string): string {
  return FBREF_TO_CANONICAL[fbrefName] || fbrefName;
}

/**
 * Normalize football-data.org team name to canonical
 */
export function normalizeFootballDataTeam(fdName: string): string {
  return FOOTBALL_DATA_TO_CANONICAL[fdName] || fdName;
}

/**
 * Get all known variations of a canonical team name
 */
export function getTeamVariations(canonicalName: string): string[] {
  const variations = new Set<string>();
  variations.add(canonicalName);
  
  // Add FBRef variations
  Object.entries(FBREF_TO_CANONICAL).forEach(([fbref, canonical]) => {
    if (canonical === canonicalName) {
      variations.add(fbref);
    }
  });
  
  // Add football-data variations
  Object.entries(FOOTBALL_DATA_TO_CANONICAL).forEach(([fd, canonical]) => {
    if (canonical === canonicalName) {
      variations.add(fd);
    }
  });
  
  return Array.from(variations);
}

/**
 * Check if a team name matches a canonical name (fuzzy)
 */
export function teamNamesMatch(name1: string, name2: string): boolean {
  const canonical1 = normalizeFBRefTeam(name1) || normalizeFootballDataTeam(name1) || name1;
  const canonical2 = normalizeFBRefTeam(name2) || normalizeFootballDataTeam(name2) || name2;
  
  return canonical1 === canonical2;
}

/**
 * Validate all team names are in Premier League 2025/26
 */
export function isValidPremierLeagueTeam(teamName: string): boolean {
  const canonical = normalizeFBRefTeam(teamName) || normalizeFootballDataTeam(teamName);
  return CANONICAL_TEAM_NAMES.includes(canonical as any);
}

