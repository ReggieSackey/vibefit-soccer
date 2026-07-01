/**
 * FBRef Team ID Mapping
 * 
 * Maps canonical team names to FBRef team IDs for scraping.
 * FBRef team URLs: https://fbref.com/en/squads/{teamId}/2025-2026/{team-slug}-Stats
 */

export const FBREF_TEAM_IDS: Record<string, string> = {
  "Arsenal FC": "18bb7c10",
  "Liverpool FC": "822bd0ba",
  "Tottenham Hotspur FC": "361ca564",
  "AFC Bournemouth": "4ba7cbea",
  "Manchester City FC": "b8fd03ef",
  "Crystal Palace FC": "47c64c55",
  "Chelsea FC": "cff3d9bb",
  "Everton FC": "d3fd31cc",
  "Sunderland AFC": "8ef52968",
  "Manchester United FC": "19538871",
  "Newcastle United FC": "b2b47a98",
  "Brighton & Hove Albion FC": "d07537b9",
  "Aston Villa FC": "8602292d",
  "Fulham FC": "fd962109",
  "Leeds United FC": "5bfb9659",
  "Brentford FC": "cd051869",
  "Nottingham Forest FC": "e4a775cb",
  "Burnley FC": "943e8050",
  "West Ham United FC": "7c21e445",
  "Wolverhampton Wanderers FC": "8cec06e1",
};

/**
 * Get FBRef team URL for squad page
 */
export function getFBRefTeamURL(canonicalTeamName: string): string | null {
  const teamId = FBREF_TEAM_IDS[canonicalTeamName];
  if (!teamId) return null;
  
  const slug = canonicalTeamName
    .replace(/ FC$| AFC$/, '') // Remove FC/AFC suffix
    .replace(/&/g, 'and')
    .replace(/\s+/g, '-');
  
  return `https://fbref.com/en/squads/${teamId}/2025-2026/${slug}-Stats`;
}

