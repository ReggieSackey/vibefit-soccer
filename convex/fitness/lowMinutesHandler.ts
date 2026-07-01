/**
 * Low-Minute Player Handler
 * 
 * Handles players with limited minutes gracefully:
 * 1. Position-based estimation: Use position averages for missing stats
 * 2. Confidence weighting: Lower confidence scores, not harsh penalties
 * 3. Historical data: If available, use previous season data
 * 4. Progressive penalties: Gradual reduction, not cliff-edge at 600 minutes
 * 
 * Key Features:
 * - No harsh penalties (60% at 600 min threshold)
 * - Uses position baselines intelligently
 * - Confidence-based approach
 * - Historical data integration
 */

import type { Player, Role } from './fitCalculatorPer90';
import type { BaselineStats } from './normalization';
import { getStatValue, getStatValueWithFallback } from './statMapper';
import { calculateMinutesConfidence } from './richFitCalculator';

// ============================================================================
// Types
// ============================================================================

export interface EnhancedPlayer extends Player {
  _enhanced: {
    originalMinutes: number;
    confidence: number;
    estimatedStats: string[]; // Stats that were estimated
    historicalStats: string[]; // Stats from previous season
    baselineStats: string[]; // Stats from position baseline
  };
}

export interface HistoricalStats {
  seasonId: string;
  stats: Record<string, number>;
  minutes: number;
}

// ============================================================================
// Main Handler
// ============================================================================

/**
 * Handle low-minute players gracefully
 * 
 * Instead of harsh penalties, enhances player data with:
 * - Position baseline estimates for missing stats
 * - Confidence scoring
 * - Historical data if available
 */
export function handleLowMinutes(
  player: Player,
  role: Role,
  positionBaseline: BaselineStats,
  historicalData?: HistoricalStats | null
): EnhancedPlayer {
  const minutes = player.minutes || 0;
  const confidence = calculateMinutesConfidence(minutes);
  
  // Determine if we need to enhance
  const needsEnhancement = minutes < 1200; // Less than ~13 games
  
  if (!needsEnhancement) {
    // Player has enough minutes - return as-is with high confidence
    return {
      ...player,
      _enhanced: {
        originalMinutes: minutes,
        confidence: 1.0,
        estimatedStats: [],
        historicalStats: [],
        baselineStats: [],
      },
    };
  }
  
  // Enhance player stats
  const enhancedPer90 = { ...player.per90 };
  const estimatedStats: string[] = [];
  const historicalStats: string[] = [];
  const baselineStats: string[] = [];
  
  // Get role weight keys to check
  const roleStatKeys = Object.keys(role.baseW || {});
  
  for (const statKey of roleStatKeys) {
    const currentValue = getStatValue(player, statKey);
    const hasCurrentStat = currentValue !== 0 || hasStatInPlayer(player, statKey);
    
    if (!hasCurrentStat) {
      // Stat is missing - try to estimate
      
      // First, try historical data
      if (historicalData && historicalData.stats[statKey] !== undefined) {
        enhancedPer90[statKey] = historicalData.stats[statKey];
        historicalStats.push(statKey);
        continue;
      }
      
      // Second, use position baseline
      if (positionBaseline.stats[statKey] !== undefined) {
        // Use baseline value, but scale by confidence
        const baselineValue = positionBaseline.stats[statKey];
        const estimatedValue = baselineValue * confidence; // Scale down based on confidence
        enhancedPer90[statKey] = estimatedValue;
        baselineStats.push(statKey);
        estimatedStats.push(statKey);
        continue;
      }
      
      // Try normalized stat name
      const normalizedKey = statKey.replace('_per90', '');
      if (positionBaseline.stats[normalizedKey] !== undefined) {
        const baselineValue = positionBaseline.stats[normalizedKey];
        enhancedPer90[normalizedKey] = baselineValue * confidence;
        baselineStats.push(normalizedKey);
        estimatedStats.push(normalizedKey);
      }
    }
  }
  
  return {
    ...player,
    per90: enhancedPer90,
    _enhanced: {
      originalMinutes: minutes,
      confidence,
      estimatedStats,
      historicalStats,
      baselineStats,
    },
  };
}

/**
 * Check if player has a stat (even if value is 0)
 */
function hasStatInPlayer(player: Player, statKey: string): boolean {
  const per90 = player.per90 || {};
  
  // Check main object
  if (per90[statKey] !== undefined) return true;
  
  // Check without _per90 suffix
  const baseKey = statKey.replace('_per90', '');
  if (per90[baseKey] !== undefined) return true;
  
  // Check additional object
  if (per90.additional && typeof per90.additional === 'object' && !Array.isArray(per90.additional)) {
    const additional = per90.additional as Record<string, any>;
    if (additional[statKey] !== undefined || additional[baseKey] !== undefined) {
      return true;
    }
  }
  
  return false;
}

/**
 * Calculate confidence based on minutes
 * 
 * Progressive confidence - no harsh cliff-edges
 */
export function calculateMinutesConfidenceProgressive(minutes: number): number {
  if (minutes >= 1800) return 1.0;      // Full season (20+ games) - 100%
  if (minutes >= 1500) return 0.95;     // Good sample (16+ games) - 95%
  if (minutes >= 1200) return 0.90;     // Decent sample (13+ games) - 90%
  if (minutes >= 900) return 0.85;      // Moderate sample (10+ games) - 85%
  if (minutes >= 600) return 0.80;     // Small sample (6+ games) - 80%
  if (minutes >= 450) return 0.75;     // Very small sample (5+ games) - 75%
  if (minutes >= 300) return 0.70;      // Minimal sample (3+ games) - 70%
  if (minutes >= 180) return 0.65;     // Tiny sample (2+ games) - 65%
  if (minutes >= 90) return 0.60;      // One game - 60%
  if (minutes >= 45) return 0.55;      // Half game - 55%
  return 0.50;                          // Less than half game - 50%
}

/**
 * Get historical data if available
 * 
 * This would query the database for previous season stats
 * For now, returns null (to be implemented with database query)
 */
export function getHistoricalData(
  playerId: string,
  currentSeasonId: string
): HistoricalStats | null {
  // TODO: Implement database query to get previous season stats
  // This would:
  // 1. Find previous season
  // 2. Get player's profile for that season
  // 3. Return stats if available
  
  return null;
}

/**
 * Estimate stat value for low-minute player
 * 
 * Uses position baseline with confidence scaling
 */
export function estimateStatValue(
  statKey: string,
  positionBaseline: BaselineStats,
  confidence: number,
  historicalData?: HistoricalStats | null
): number {
  // Try historical first
  if (historicalData && historicalData.stats[statKey] !== undefined) {
    return historicalData.stats[statKey];
  }
  
  // Use baseline with confidence scaling
  if (positionBaseline.stats[statKey] !== undefined) {
    return positionBaseline.stats[statKey] * confidence;
  }
  
  // Try normalized key
  const normalizedKey = statKey.replace('_per90', '');
  if (positionBaseline.stats[normalizedKey] !== undefined) {
    return positionBaseline.stats[normalizedKey] * confidence;
  }
  
  return 0;
}

/**
 * Apply confidence weighting to fit score
 * 
 * Instead of harsh penalties, scales score by confidence
 */
export function applyConfidenceWeighting(
  fitScore: number,
  confidence: number
): number {
  // Scale score: high confidence = full score, low confidence = scaled down
  // But never go below 70% of original score (even at 50% confidence)
  const minMultiplier = 0.7;
  const multiplier = minMultiplier + (confidence - 0.5) * 0.6; // 0.5 conf → 0.7x, 1.0 conf → 1.0x
  
  return fitScore * multiplier;
}

/**
 * Get enhanced player with all estimations applied
 * 
 * Main entry point for enhancing a player's data
 */
export function enhancePlayerData(
  player: Player,
  role: Role,
  positionBaseline: BaselineStats,
  historicalData?: HistoricalStats | null
): EnhancedPlayer {
  return handleLowMinutes(player, role, positionBaseline, historicalData);
}




