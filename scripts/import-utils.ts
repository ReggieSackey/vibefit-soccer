/**
 * Shared utilities for all import scripts
 * Ensures consistency across modular imports
 */

import axios from 'axios';
import * as cheerio from 'cheerio';

// ============================================================================
// CONSTANTS
// ============================================================================

/**
 * Team name variants for matching across different sources
 * FBRef often uses short names, football-data.org uses full names
 */
export const TEAM_NAME_VARIANTS: Record<string, string[]> = {
  'Arsenal': ['Arsenal', 'Arsenal FC'],
  'Aston Villa': ['Aston Villa', 'Aston Villa FC'],
  'Bournemouth': ['Bournemouth', 'AFC Bournemouth', 'Bmouth'],
  'Brentford': ['Brentford', 'Brentford FC'],
  'Brighton': ['Brighton', 'Brighton & Hove Albion', 'Brighton and Hove Albion'],
  'Burnley': ['Burnley', 'Burnley FC'],
  'Chelsea': ['Chelsea', 'Chelsea FC'],
  'Crystal Palace': ['Crystal Palace', 'Crystal Palace FC'],
  'Everton': ['Everton', 'Everton FC'],
  'Fulham': ['Fulham', 'Fulham FC'],
  'Leeds United': ['Leeds United', 'Leeds', 'Leeds United FC'],
  'Liverpool': ['Liverpool', 'Liverpool FC'],
  'Manchester City': ['Manchester City', 'Man City', 'Manchester City FC'],
  'Manchester Utd': ['Manchester Utd', 'Manchester United', 'Man Utd', 'Man United', 'Manchester United FC'],
  'Newcastle Utd': ['Newcastle Utd', 'Newcastle United', 'Newcastle', 'Newcastle United FC'],
  "Nott'ham Forest": ["Nott'ham Forest", 'Nottingham Forest', 'Nottingham Forest FC'],
  'Sunderland': ['Sunderland', 'Sunderland AFC'],
  'Tottenham': ['Tottenham', 'Tottenham Hotspur', 'Spurs', 'Tottenham Hotspur FC'],
  'West Ham': ['West Ham', 'West Ham United', 'West Ham United FC'],
  'Wolves': ['Wolves', 'Wolverhampton Wanderers', 'Wolverhampton', 'Wolverhampton Wanderers FC'],
};

/**
 * Competition configurations for tactical scraping
 */
export const COMPETITIONS = {
  'Premier-League': { id: '9', weight: 0.70 },
  'FA-Cup': { id: '11', weight: 0.05 },
  'EFL-Cup': { id: '12', weight: 0.05 },
  'Europa-League': { id: '19', weight: 0.10 },
  'Champions-League': { id: '8', weight: 0.10 },
} as const;

/**
 * Rate limits in milliseconds
 */
export const RATE_LIMITS = {
  fbref: 15000,       // 15 seconds between FBRef requests
  footballData: 6000, // 6 seconds between football-data.org requests (10 req/min)
} as const;

/**
 * Stats that are always available (never need inference)
 */
export const COUNTING_STATS = [
  'matches', 'minutes', 'goals', 'assists', 'shots', 'shotsOnTarget',
  'passes', 'passesCompleted', 'tackles', 'interceptions', 'blocks',
  'yellowCards', 'redCards',
] as const;

/**
 * Advanced stats that may need inference
 */
export const ADVANCED_STATS = [
  'xg', 'xgAssist', 'npxg', 'progressivePasses', 'progressiveCarries',
  'sca', 'gca', 'scaPasses', 'scaDribbles',
] as const;

/**
 * Generic positions mapping (FBRef → specific positions)
 * These are fallbacks; ideally we get specific positions from football-data.org
 */
export const POSITION_MAPPING: Record<string, string[]> = {
  'GK': ['GK'],
  'DF': ['CB', 'LB', 'RB', 'LWB', 'RWB'],
  'MF': ['CDM', 'CM', 'CAM', 'LM', 'RM'],
  'FW': ['ST', 'CF', 'LW', 'RW'],
} as const;

// ============================================================================
// SHARED FUNCTIONS
// ============================================================================

/**
 * Delay execution for rate limiting
 */
export async function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Normalize team name for matching across sources
 */
export function normalizeTeamName(name: string): string {
  // Find canonical name
  for (const [canonical, variants] of Object.entries(TEAM_NAME_VARIANTS)) {
    if (variants.some(v => v.toLowerCase() === name.toLowerCase())) {
      return canonical;
    }
  }
  return name;
}

/**
 * Get all variants for a team name
 */
export function getTeamVariants(teamName: string): string[] {
  const normalized = normalizeTeamName(teamName);
  return TEAM_NAME_VARIANTS[normalized] || [teamName];
}

/**
 * Scrape a URL with retry logic
 */
export async function scrapeWithRetry(
  url: string,
  retries = 3
): Promise<cheerio.CheerioAPI> {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await axios.get(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        },
        timeout: 30000,
      });
      return cheerio.load(response.data);
    } catch (error) {
      if (attempt === retries) {
        throw new Error(`Failed to scrape ${url} after ${retries} attempts: ${error}`);
      }
      console.log(`  ⚠️  Attempt ${attempt} failed, retrying...`);
      await delay(RATE_LIMITS.fbref);
    }
  }
  throw new Error('Unreachable');
}

/**
 * Match a player by team and fuzzy name matching
 * Returns true if the player likely matches
 */
export function matchPlayerByTeamAndName(
  playerName: string,
  playerTeam: string,
  candidateName: string,
  candidateTeam: string
): boolean {
  // First, teams must match
  const normalizedPlayerTeam = normalizeTeamName(playerTeam);
  const normalizedCandidateTeam = normalizeTeamName(candidateTeam);
  
  if (normalizedPlayerTeam !== normalizedCandidateTeam) {
    return false;
  }

  // Normalize names for comparison (lowercase, remove accents)
  const normalize = (s: string) =>
    s.toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

  const normPlayer = normalize(playerName);
  const normCandidate = normalize(candidateName);

  // Check if one name contains the other
  // e.g., "Matheus Cunha" contains "Cunha"
  return normPlayer.includes(normCandidate) || normCandidate.includes(normPlayer);
}

/**
 * Parse float safely, return 0 if invalid
 */
export function parseFloatSafe(value: string | undefined | null): number {
  if (!value || value === '' || value === 'incomplete') return 0;
  const parsed = parseFloat(value);
  return isNaN(parsed) ? 0 : parsed;
}

/**
 * Parse int safely, return 0 if invalid
 */
export function parseIntSafe(value: string | undefined | null): number {
  if (!value || value === '' || value === 'incomplete') return 0;
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? 0 : parsed;
}

/**
 * Calculate per90 stats from totals
 */
export function calculatePer90Stats(
  totals: Record<string, number>,
  minutes: number
): Record<string, number> {
  const mins90 = minutes / 90;
  if (mins90 === 0) return {};

  const per90: Record<string, number> = {};
  for (const [key, value] of Object.entries(totals)) {
    if (key !== 'minutes' && typeof value === 'number') {
      per90[key] = value / mins90;
    }
  }
  return per90;
}

/**
 * Format duration in seconds to readable format
 */
export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs}s`;
}

/**
 * Create progress bar
 */
export function progressBar(current: number, total: number, width = 30): string {
  const percentage = Math.floor((current / total) * 100);
  const filled = Math.floor((current / total) * width);
  const empty = width - filled;
  const bar = '█'.repeat(filled) + '░'.repeat(empty);
  return `[${bar}] ${percentage}% (${current}/${total})`;
}

/**
 * Log with timestamp
 */
export function logWithTime(message: string): void {
  const timestamp = new Date().toISOString().split('T')[1].split('.')[0];
  console.log(`[${timestamp}] ${message}`);
}

/**
 * Extract FBRef ID from URL
 */
export function extractFbrefId(url: string): string | null {
  // URLs like: /en/squads/18bb7c10/2025-2026/Arsenal-Stats
  // or: /en/players/bc7dc64d/Bukayo-Saka
  const match = url.match(/\/(squads|players)\/([a-f0-9]+)\//);
  return match ? match[2] : null;
}

/**
 * Safely get text from cheerio element
 */
export function getTextSafe($: cheerio.CheerioAPI, selector: string, $context?: cheerio.Cheerio<any>): string {
  try {
    const element = $context ? $context.find(selector) : $(selector);
    return element.text().trim();
  } catch {
    return '';
  }
}

/**
 * Safely get attribute from cheerio element
 */
export function getAttrSafe($: cheerio.CheerioAPI, selector: string, attr: string, $context?: cheerio.Cheerio<any>): string {
  try {
    const element = $context ? $context.find(selector) : $(selector);
    return element.attr(attr)?.trim() || '';
  } catch {
    return '';
  }
}

