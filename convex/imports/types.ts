/**
 * Import Pipeline Types
 * 
 * Shared types for data import actions.
 * Standardizes API responses and import results.
 */

/**
 * Import result for tracking success/errors
 */
export interface ImportResult {
  success: boolean;
  imported: number;
  updated: number;
  skipped: number;
  errors: Array<{
    item: string;
    error: string;
  }>;
}

/**
 * Player data from external sources (normalized format)
 */
export interface ExternalPlayer {
  source: string;
  externalId: string;
  name: string;
  dob?: string;
  foot?: "L" | "R" | "B";
  positions: string[];
}

/**
 * Season data from external sources
 */
export interface ExternalSeason {
  year: string;
  comp: string;
}

/**
 * Raw metrics from external sources (pre-normalization)
 */
export interface ExternalMetrics {
  playerId: string; // External ID
  seasonId: string; // External ID or year+comp combo
  minutes: number;
  appearances: number;
  goals: number;
  assists: number;
  
  // Optional advanced metrics
  shots?: number;
  shotsOnTarget?: number;
  aerialDuels?: number;
  aerialDuelsWon?: number;
  progressiveCarries?: number;
  progressivePasses?: number;
  pressures?: number;
  successfulPressures?: number;
  tackles?: number;
  interceptions?: number;
  touches?: number;
  touchesInBox?: number;
  passes?: number;
  passesCompleted?: number;
  npxG?: number;
  xGAssisted?: number;
  
  // Raw event data (for StatsBomb)
  events?: any[];
}

/**
 * Import options
 */
export interface ImportOptions {
  overwrite?: boolean; // Overwrite existing data
  dryRun?: boolean; // Don't actually import, just validate
  batchSize?: number; // For rate limiting
}

