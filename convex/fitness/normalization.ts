/**
 * Data Normalization & Percentile System
 * 
 * Converts raw per90 stats to percentiles (0-100) based on position/role.
 * This allows fair comparison across positions (e.g., a CB's 2 tackles might be
 * great, but a CM's 2 tackles might be low).
 * 
 * Key Features:
 * - Position-specific percentiles
 * - Handles missing data gracefully
 * - Distinguishes legitimate zeros from missing data
 * - Provides position baselines for fallbacks
 */

import type { Player } from './fitCalculatorPer90';
import { getStatValue } from './statMapper';

// ============================================================================
// Types
// ============================================================================

export interface PercentileMap {
  [statName: string]: number; // 0-100 percentile
}

export interface BaselineStats {
  position: string;
  stats: Record<string, number>; // Average stat values for position
  medians: Record<string, number>; // Median stat values
  distributions: Record<string, {
    min: number;
    max: number;
    p25: number;
    p50: number; // median
    p75: number;
    p90: number;
  }>;
}

export interface CompleteStatsMetadata {
  filled: string[]; // Stats that were filled from baseline
  zeros: string[]; // Stats that are legitimately zero
  missing: string[]; // Stats that are truly missing
}

// Use Record type to allow both number stats and optional metadata
export type CompleteStats = Record<string, number> & {
  _metadata?: CompleteStatsMetadata;
};

// ============================================================================
// Percentile Calculation
// ============================================================================

/**
 * Calculate percentiles for a player's stats within their position
 * 
 * @param playerStats - Player's per90 stats
 * @param position - Player's primary position
 * @param allPlayersInPosition - All players in the same position with their stats
 * @returns Map of stat name to percentile (0-100)
 */
export function calculatePercentiles(
  playerStats: Record<string, number>,
  position: string,
  allPlayersInPosition: Array<{ stats: Record<string, number> }>
): PercentileMap {
  const percentiles: PercentileMap = {};
  
  // Get all unique stat keys across all players
  const allStatKeys = new Set<string>();
  for (const player of allPlayersInPosition) {
    Object.keys(player.stats).forEach(key => allStatKeys.add(key));
  }
  Object.keys(playerStats).forEach(key => allStatKeys.add(key));
  
  // Calculate percentile for each stat
  for (const statKey of allStatKeys) {
    const playerValue = playerStats[statKey] ?? 0;
    
    // Get all values for this stat from players in position
    const values = allPlayersInPosition
      .map(p => p.stats[statKey])
      .filter(v => v !== undefined && Number.isFinite(v))
      .sort((a, b) => a - b);
    
    if (values.length === 0) {
      // No data for this stat in position - use 50th percentile (neutral)
      percentiles[statKey] = 50;
      continue;
    }
    
    // Calculate percentile
    const percentile = calculatePercentileForValue(playerValue, values);
    percentiles[statKey] = percentile;
  }
  
  return percentiles;
}

/**
 * Calculate percentile for a single value within a sorted array
 */
function calculatePercentileForValue(value: number, sortedValues: number[]): number {
  if (sortedValues.length === 0) return 50;
  if (sortedValues.length === 1) return value >= sortedValues[0] ? 100 : 0;
  
  // Count how many values are less than or equal to this value
  let count = 0;
  for (const v of sortedValues) {
    if (v <= value) count++;
    else break;
  }
  
  // Calculate percentile
  const percentile = (count / sortedValues.length) * 100;
  return Math.max(0, Math.min(100, percentile));
}

/**
 * Get position baseline (average and distribution stats for position)
 * 
 * @param position - Position to get baseline for
 * @param allPlayersInPosition - All players in position
 * @returns Baseline stats with averages, medians, and distributions
 */
export function getPositionBaseline(
  position: string,
  allPlayersInPosition: Array<{ stats: Record<string, number> }>
): BaselineStats {
  const stats: Record<string, number> = {};
  const medians: Record<string, number> = {};
  const distributions: Record<string, any> = {};
  
  // Get all unique stat keys
  const allStatKeys = new Set<string>();
  for (const player of allPlayersInPosition) {
    Object.keys(player.stats).forEach(key => allStatKeys.add(key));
  }
  
  // Calculate for each stat
  for (const statKey of allStatKeys) {
    const values = allPlayersInPosition
      .map(p => p.stats[statKey])
      .filter(v => v !== undefined && Number.isFinite(v))
      .sort((a, b) => a - b);
    
    if (values.length === 0) continue;
    
    // Average
    const sum = values.reduce((a, b) => a + b, 0);
    stats[statKey] = sum / values.length;
    
    // Median
    const mid = Math.floor(values.length / 2);
    medians[statKey] = values.length % 2 === 0
      ? (values[mid - 1] + values[mid]) / 2
      : values[mid];
    
    // Distribution percentiles
    distributions[statKey] = {
      min: values[0],
      max: values[values.length - 1],
      p25: values[Math.floor(values.length * 0.25)],
      p50: medians[statKey],
      p75: values[Math.floor(values.length * 0.75)],
      p90: values[Math.floor(values.length * 0.90)],
    };
  }
  
  return {
    position,
    stats,
    medians,
    distributions,
  };
}

/**
 * Fill missing stats with position-appropriate defaults
 * 
 * Uses position baseline to fill in missing stats, but distinguishes between:
 * - Legitimate zeros (GK has 0 progressive passes - this is expected)
 * - Missing data (stat doesn't exist in player's data)
 * 
 * @param playerStats - Player's stats
 * @param position - Player's position
 * @param baseline - Position baseline
 * @returns Complete stats with metadata about what was filled
 */
export function fillMissingStats(
  playerStats: Record<string, number>,
  position: string,
  baseline: BaselineStats
): CompleteStats {
  const complete: CompleteStats = { ...playerStats };
  const filled: string[] = [];
  const zeros: string[] = [];
  const missing: string[] = [];
  
  // Position-specific stat expectations
  const positionExpectations = getPositionStatExpectations(position);
  
  // For each stat in baseline, check if player has it
  for (const statKey of Object.keys(baseline.stats)) {
    const hasStat = playerStats[statKey] !== undefined && Number.isFinite(playerStats[statKey]);
    
    if (!hasStat) {
      // Stat is missing
      const expectation = positionExpectations[statKey];
      
      if (expectation === 'zero') {
        // This stat is expected to be zero for this position
        complete[statKey] = 0;
        zeros.push(statKey);
      } else {
        // Use baseline average
        complete[statKey] = baseline.stats[statKey];
        filled.push(statKey);
        missing.push(statKey);
      }
    } else if (playerStats[statKey] === 0) {
      // Stat exists but is zero - check if this is expected
      const expectation = positionExpectations[statKey];
      if (expectation === 'zero') {
        zeros.push(statKey);
      }
    }
  }
  
  complete._metadata = { filled, zeros, missing };
  return complete;
}

/**
 * Get position-specific stat expectations
 * Returns 'zero' for stats that are expected to be zero for a position
 */
function getPositionStatExpectations(position: string): Record<string, 'zero' | 'normal'> {
  const expectations: Record<string, 'zero' | 'normal'> = {};
  
  // Goalkeepers
  if (position === 'GK') {
    // GKs typically have 0 for most attacking/outfield stats
    expectations['progressive_passes'] = 'zero';
    expectations['prog_passes_per90'] = 'zero';
    expectations['key_passes'] = 'zero';
    expectations['key_passes_per90'] = 'zero';
    expectations['shots'] = 'zero';
    expectations['shots_per90'] = 'zero';
    expectations['goals'] = 'zero';
    expectations['goals_per90'] = 'zero';
    expectations['take_ons'] = 'zero';
    expectations['takeons_att_per90'] = 'zero';
    expectations['crosses'] = 'zero';
    expectations['crosses_per90'] = 'zero';
  }
  
  // Defenders typically have low attacking stats
  if (['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(position)) {
    expectations['goals'] = 'normal'; // Can score from set pieces
    expectations['shots'] = 'normal'; // But typically low
    expectations['key_passes'] = 'normal'; // Can assist
  }
  
  // All other stats are 'normal' by default
  return expectations;
}

/**
 * Handle zero values intelligently
 * 
 * Determines if a zero value is legitimate (expected for position) or missing data
 * 
 * @param statName - Stat name
 * @param value - Stat value (should be 0)
 * @param position - Player position
 * @returns The value to use (0 if legitimate, null if should use baseline)
 */
export function handleZeroValues(
  statName: string,
  value: number,
  position: string
): number | null {
  if (value !== 0) {
    return value; // Not zero, return as-is
  }
  
  const expectations = getPositionStatExpectations(position);
  const expectation = expectations[statName] || expectations[normalizeStatName(statName)] || 'normal';
  
  if (expectation === 'zero') {
    // Legitimate zero - return 0
    return 0;
  }
  
  // Zero but not expected - treat as missing data
  return null;
}

/**
 * Normalize stat name (helper)
 */
function normalizeStatName(statName: string): string {
  return statName.replace('_per90', '');
}

/**
 * Convert percentile to normalized score (0-1)
 */
export function percentileToScore(percentile: number): number {
  // Convert 0-100 percentile to 0-1 score
  // Use a curve that gives more weight to extremes
  // 50th percentile = 0.5, but 90th percentile should be much higher than 0.9
  if (percentile <= 50) {
    // Below average: linear mapping 0-50 → 0-0.5
    return percentile / 100;
  } else {
    // Above average: curve mapping 50-100 → 0.5-1.0
    // Use a power curve to emphasize top performers
    const aboveAvg = (percentile - 50) / 50; // 0-1
    return 0.5 + (aboveAvg * aboveAvg * 0.5); // Quadratic curve
  }
}

/**
 * Get percentile for a single stat
 * Useful for individual stat lookups
 */
export function getStatPercentile(
  statValue: number,
  statName: string,
  allValues: number[]
): number {
  const sorted = [...allValues].sort((a, b) => a - b);
  return calculatePercentileForValue(statValue, sorted);
}




