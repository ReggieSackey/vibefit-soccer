/**
 * Import Pipeline Utilities
 * 
 * Helper functions for normalizing and transforming external data.
 */

import { ExternalMetrics } from "./types";

/**
 * Compute per90 metrics from raw totals
 */
export function computePer90(metrics: ExternalMetrics) {
  const { minutes } = metrics;
  
  if (minutes === 0) {
    return {
      goals_p90: 0,
      assists_p90: 0,
    };
  }
  
  const per90Factor = 90 / minutes;
  
  return {
    // Core attacking
    goals_p90: metrics.goals * per90Factor,
    assists_p90: metrics.assists * per90Factor,
    shots_p90: metrics.shots ? metrics.shots * per90Factor : undefined,
    shots_on_target_p90: metrics.shotsOnTarget ? metrics.shotsOnTarget * per90Factor : undefined,
    
    // Aerial & physical
    aerial_duels_won_p90: metrics.aerialDuelsWon ? metrics.aerialDuelsWon * per90Factor : undefined,
    aerial_duel_win_pct: 
      metrics.aerialDuels && metrics.aerialDuelsWon && metrics.aerialDuels > 0
        ? (metrics.aerialDuelsWon / metrics.aerialDuels) * 100
        : undefined,
    
    // Progressive actions
    progressive_carries_p90: metrics.progressiveCarries ? metrics.progressiveCarries * per90Factor : undefined,
    progressive_passes_p90: metrics.progressivePasses ? metrics.progressivePasses * per90Factor : undefined,
    
    // Pressing & defensive
    pressures_p90: metrics.pressures ? metrics.pressures * per90Factor : undefined,
    successful_pressures_p90: metrics.successfulPressures ? metrics.successfulPressures * per90Factor : undefined,
    tackles_p90: metrics.tackles ? metrics.tackles * per90Factor : undefined,
    interceptions_p90: metrics.interceptions ? metrics.interceptions * per90Factor : undefined,
    
    // Possession
    touches_p90: metrics.touches ? metrics.touches * per90Factor : undefined,
    touches_in_box_p90: metrics.touchesInBox ? metrics.touchesInBox * per90Factor : undefined,
    pass_completion_pct:
      metrics.passes && metrics.passesCompleted && metrics.passes > 0
        ? (metrics.passesCompleted / metrics.passes) * 100
        : undefined,
    
    // Expected stats
    npxg_p90: metrics.npxG ? metrics.npxG * per90Factor : undefined,
    xg_assisted_p90: metrics.xGAssisted ? metrics.xGAssisted * per90Factor : undefined,
  };
}

/**
 * Normalize position strings to standard format
 * Different APIs use different position codes
 */
export function normalizePosition(position: string): string {
  const positionMap: Record<string, string> = {
    // Goalkeeper
    "GK": "GK",
    "Goalkeeper": "GK",
    
    // Defenders
    "CB": "CB",
    "Centre-Back": "CB",
    "Center-Back": "CB",
    "LB": "LB",
    "Left-Back": "LB",
    "RB": "RB",
    "Right-Back": "RB",
    "LWB": "LWB",
    "Left Wing-Back": "LWB",
    "RWB": "RWB",
    "Right Wing-Back": "RWB",
    
    // Midfielders
    "CM": "CM",
    "Central Midfield": "CM",
    "CDM": "CDM",
    "Defensive Midfield": "CDM",
    "CAM": "CAM",
    "Attacking Midfield": "CAM",
    "LM": "LM",
    "Left Midfield": "LM",
    "RM": "RM",
    "Right Midfield": "RM",
    
    // Forwards
    "CF": "CF",
    "Centre-Forward": "CF",
    "Center-Forward": "CF",
    "ST": "CF", // Striker → CF
    "Striker": "CF",
    "LW": "LW",
    "Left Winger": "LW",
    "RW": "RW",
    "Right Winger": "RW",
  };
  
  return positionMap[position] || position;
}

/**
 * Normalize foot preference
 */
export function normalizeFoot(foot: string | undefined): "L" | "R" | "B" {
  if (!foot) return "R"; // Default to right
  
  const normalized = foot.toUpperCase();
  if (normalized.includes("LEFT")) return "L";
  if (normalized.includes("RIGHT")) return "R";
  if (normalized.includes("BOTH") || normalized.includes("EITHER")) return "B";
  
  return "R"; // Default
}

/**
 * Clean player name (remove accents, standardize spacing)
 * Useful for matching across different data sources
 */
export function cleanPlayerName(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, " ") // Normalize whitespace
    .normalize("NFD") // Decompose accents
    .replace(/[\u0300-\u036f]/g, ""); // Remove accent marks
}

/**
 * Parse date string to ISO format
 */
export function parseDate(dateStr: string | undefined): string | undefined {
  if (!dateStr) return undefined;
  
  try {
    const date = new Date(dateStr);
    return date.toISOString().split("T")[0]; // YYYY-MM-DD
  } catch {
    return undefined;
  }
}

/**
 * Retry helper for API calls
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  initialDelay: number = 1000
): Promise<T> {
  let lastError: Error = new Error("Unknown error");
  
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;
      
      // Don't retry on 4xx errors (client errors)
      if (error instanceof Error && error.message.includes("4")) {
        throw error;
      }
      
      // Wait with exponential backoff
      if (i < maxRetries - 1) {
        const delay = initialDelay * Math.pow(2, i);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }
  
  throw lastError;
}

/**
 * Batch process items with rate limiting
 */
export async function batchProcess<T, R>(
  items: T[],
  processor: (item: T) => Promise<R>,
  batchSize: number = 10,
  delayMs: number = 1000
): Promise<R[]> {
  const results: R[] = [];
  
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    const batchResults = await Promise.all(batch.map(processor));
    results.push(...batchResults);
    
    // Delay between batches (rate limiting)
    if (i + batchSize < items.length) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  
  return results;
}

