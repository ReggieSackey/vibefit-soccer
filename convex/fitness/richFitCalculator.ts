/**
 * Rich Multi-Dimensional Fit Calculator
 * 
 * Replaces simple cosine similarity with comprehensive multi-dimensional analysis:
 * 1. Statistical Fit (40%): Percentile-based similarity to role requirements
 * 2. Tactical Alignment (30%): How well player matches tactical sliders
 * 3. Position Compatibility (20%): Natural position match + versatility
 * 4. Data Confidence (10%): Weighted by data completeness
 * 
 * Key Features:
 * - Never returns zero (minimum 15% floor)
 * - Position-based minimums (natural position = 30% floor)
 * - Rich breakdowns showing strengths/weaknesses
 * - Handles missing data gracefully
 */

import type { Player, Role, Tactic } from './fitCalculatorPer90';
import type { PercentileMap, BaselineStats } from './normalization';
import { getStatValue } from './statMapper';
import { percentileToScore } from './normalization';

// ============================================================================
// Types
// ============================================================================

export interface RichFitResult {
  overallFit: number;           // 0-1, never zero (minimum 0.15)
  dimensions: {
    statistical: number;        // 0-1
    tactical: number;            // 0-1
    position: number;            // 0-1
    confidence: number;          // 0-1
  };
  breakdown: {
    statContributions: Array<{ stat: string; contribution: number; percentile?: number }>;
    strengths: string[];
    weaknesses: string[];
    tacticalAlignment: {
      press: number;
      directness: number;
      width: number;
      restDefenseRisk: number;
    };
  };
  confidence: number;            // Data completeness confidence
  metadata: {
    statsUsed: number;
    statsAvailable: number;
    statsRequired: number;
    minutes: number;
    minutesConfidence: number;
    positionMatch: boolean;
  };
}

// ============================================================================
// Main Fit Calculation
// ============================================================================

/**
 * Calculate rich multi-dimensional fit
 * 
 * @param player - Player data
 * @param role - Role requirements
 * @param tactic - Tactical setup
 * @param percentiles - Player's stat percentiles
 * @param baseline - Position baseline stats
 * @returns Rich fit result with breakdown
 */
export function calculateRichFit(
  player: Player,
  role: Role,
  tactic: Tactic,
  percentiles: PercentileMap,
  baseline: BaselineStats
): RichFitResult {
  // Calculate each dimension
  const statisticalFit = calculateStatisticalFit(percentiles, role.baseW);
  const tacticalFit = calculateTacticalAlignment(player, tactic.sliders, role.id);
  const positionFit = calculatePositionCompatibility(player, role);
  const confidenceScore = calculateDataConfidence(player, role.baseW);
  
  // Weighted combination
  const rawFit = (
    statisticalFit * 0.40 +
    tacticalFit * 0.30 +
    positionFit * 0.20 +
    confidenceScore * 0.10
  );
  
  // Apply minimum floors
  const positionFloor = positionFit >= 0.7 ? 0.30 : 0.15; // Natural position = higher floor
  const overallFit = Math.max(positionFloor, rawFit);
  
  // Calculate breakdown
  const statContributions = calculateStatContributions(percentiles, role.baseW);
  const strengths = identifyStrengths(statContributions);
  const weaknesses = identifyWeaknesses(statContributions, role.baseW);
  const tacticalAlignment = calculateTacticalAlignmentBreakdown(player, tactic.sliders, role.id);
  
  // Metadata
  const availableStats = Object.keys(player.per90 || {}).length;
  const requiredStats = Object.keys(role.baseW).length;
  const statsUsed = statContributions.filter(c => c.contribution > 0).length;
  const minutesConfidence = calculateMinutesConfidence(player.minutes);
  const positionMatch = player.positions?.includes(role.position || '') || false;
  
  return {
    overallFit,
    dimensions: {
      statistical: statisticalFit,
      tactical: tacticalFit,
      position: positionFit,
      confidence: confidenceScore,
    },
    breakdown: {
      statContributions,
      strengths,
      weaknesses,
      tacticalAlignment,
    },
    confidence: confidenceScore,
    metadata: {
      statsUsed,
      statsAvailable: availableStats,
      statsRequired: requiredStats,
      minutes: player.minutes,
      minutesConfidence,
      positionMatch,
    },
  };
}

// ============================================================================
// Dimension Calculations
// ============================================================================

/**
 * Calculate statistical fit using percentiles
 * 
 * Converts role weights to percentile expectations, then compares player's
 * percentiles to those expectations.
 */
function calculateStatisticalFit(
  percentiles: PercentileMap,
  roleWeights: Record<string, number>
): number {
  const statKeys = Object.keys(roleWeights);
  if (statKeys.length === 0) return 0.5; // No weights = neutral
  
  let totalWeight = 0;
  let weightedScore = 0;
  
  for (const statKey of statKeys) {
    const weight = roleWeights[statKey] || 0;
    if (weight === 0) continue;
    
    // Get percentile for this stat
    const percentile = percentiles[statKey] ?? 50; // Default to 50th if missing
    
    // Convert percentile to score (0-1)
    const score = percentileToScore(percentile);
    
    // Weight by role importance
    weightedScore += score * Math.abs(weight);
    totalWeight += Math.abs(weight);
  }
  
  if (totalWeight === 0) return 0.5;
  
  return weightedScore / totalWeight;
}

/**
 * Calculate tactical alignment
 * 
 * How well the player's stats match the tactical sliders
 */
function calculateTacticalAlignment(
  player: Player,
  sliders: Tactic['sliders'],
  roleId: string
): number {
  const alignments: number[] = [];
  
  // Press alignment
  const pressStat = getStatValue(player, 'pressures_att_3rd_per90');
  const pressAlignment = calculateSliderAlignment(
    pressStat,
    sliders.press,
    { min: 0, max: 5, ideal: 3 } // Typical range for pressures_att_3rd
  );
  alignments.push(pressAlignment);
  
  // Directness alignment
  const progPasses = getStatValue(player, 'prog_passes_per90');
  const directnessAlignment = calculateSliderAlignment(
    progPasses,
    sliders.directness,
    { min: 0, max: 10, ideal: 5 }
  );
  alignments.push(directnessAlignment);
  
  // Width alignment
  const crosses = getStatValue(player, 'crosses_per90');
  const widthAlignment = calculateSliderAlignment(
    crosses,
    sliders.width,
    { min: 0, max: 5, ideal: 2.5 }
  );
  alignments.push(widthAlignment);
  
  // Rest defense risk (only for defensive roles)
  if (roleId.toLowerCase().includes('cb') || roleId.toLowerCase().includes('dm')) {
    const interceptions = getStatValue(player, 'interceptions_per90');
    const riskAlignment = calculateSliderAlignment(
      interceptions,
      sliders.restDefenseRisk,
      { min: 0, max: 4, ideal: 2 }
    );
    alignments.push(riskAlignment);
  }
  
  // Average alignment
  return alignments.length > 0
    ? alignments.reduce((a, b) => a + b, 0) / alignments.length
    : 0.5;
}

/**
 * Calculate alignment for a single slider
 */
function calculateSliderAlignment(
  statValue: number,
  sliderValue: number, // 0-1
  range: { min: number; max: number; ideal: number }
): number {
  // Normalize stat value to 0-1 range
  const normalized = Math.max(0, Math.min(1, (statValue - range.min) / (range.max - range.min)));
  
  // Calculate how well normalized value matches slider
  // High slider + high stat = good alignment
  const alignment = 1 - Math.abs(normalized - sliderValue);
  
  return Math.max(0, Math.min(1, alignment));
}

/**
 * Calculate position compatibility
 * 
 * Natural position match + versatility bonus
 */
function calculatePositionCompatibility(
  player: Player,
  role: Role
): number {
  let score = 0;
  
  // Primary position match
  if (role.position && player.positions?.includes(role.position)) {
    score = 0.9; // Strong match
  } else if (role.position) {
    // Check for similar positions
    const similar = getSimilarPositions(role.position);
    const hasSimilar = player.positions?.some(p => similar.includes(p));
    if (hasSimilar) {
      score = 0.7; // Similar position
    } else {
      score = 0.4; // Different position
    }
  } else {
    score = 0.5; // No position specified
  }
  
  // Versatility bonus (can play multiple positions)
  if (player.positions && player.positions.length > 1) {
    score += 0.05 * (player.positions.length - 1); // +5% per extra position
    score = Math.min(1, score);
  }
  
  // Foot match for wide roles
  if (role.side && role.side !== 'any' && role.side !== 'C') {
    const wantsLeft = role.side === 'L';
    const hasCorrectFoot = wantsLeft
      ? (player.foot === 'L' || player.foot === 'B')
      : (player.foot === 'R' || player.foot === 'B');
    
    if (hasCorrectFoot) {
      score += 0.05; // Small bonus for correct foot
      score = Math.min(1, score);
    } else {
      score -= 0.05; // Small penalty for wrong foot
      score = Math.max(0, score);
    }
  }
  
  return score;
}

/**
 * Get similar positions for a given position
 */
function getSimilarPositions(position: string): string[] {
  const similarMap: Record<string, string[]> = {
    'CF': ['ST', 'CAM'],
    'ST': ['CF', 'CAM'],
    'CAM': ['CF', 'ST', 'CM'],
    'CM': ['CAM', 'CDM'],
    'CDM': ['CM', 'CB'],
    'CB': ['CDM'],
    'LW': ['LM', 'LWB', 'CF'],
    'RW': ['RM', 'RWB', 'CF'],
    'LM': ['LW', 'LWB', 'CM'],
    'RM': ['RW', 'RWB', 'CM'],
    'LB': ['LWB', 'CB'],
    'RB': ['RWB', 'CB'],
    'LWB': ['LB', 'LW', 'LM'],
    'RWB': ['RB', 'RW', 'RM'],
  };
  
  return similarMap[position] || [];
}

/**
 * Calculate data confidence
 * 
 * How reliable is the data we have for this player-role combination
 */
function calculateDataConfidence(
  player: Player,
  roleWeights: Record<string, number>
): number {
  const requiredStats = Object.keys(roleWeights).filter(k => Math.abs(roleWeights[k]) > 0.01);
  const availableStats = requiredStats.filter(stat => {
    const value = getStatValue(player, stat);
    return value !== 0 || hasStat(player, stat);
  });
  
  // Data completeness (40%)
  const completeness = requiredStats.length > 0
    ? availableStats.length / requiredStats.length
    : 0.5;
  
  // Minutes confidence (30%)
  const minutesConf = calculateMinutesConfidence(player.minutes);
  
  // Position match (20%)
  // This is calculated in position compatibility, but we use a simple check here
  const positionMatch = 0.8; // Assume good match if we got this far
  
  // Historical data (10%) - not available yet, default to 0.5
  const historicalData = 0.5;
  
  return (
    completeness * 0.4 +
    minutesConf * 0.3 +
    positionMatch * 0.2 +
    historicalData * 0.1
  );
}

/**
 * Check if player has a stat (even if value is 0)
 */
function hasStat(player: Player, statKey: string): boolean {
  const per90 = player.per90 || {};
  const possibleKeys = [statKey, statKey.replace('_per90', '')];
  
  for (const key of possibleKeys) {
    if (per90[key] !== undefined) return true;
    if (per90.additional && typeof per90.additional === 'object') {
      const additional = per90.additional as Record<string, any>;
      if (additional[key] !== undefined) return true;
    }
  }
  
  return false;
}

/**
 * Calculate minutes confidence
 * Progressive confidence based on minutes played
 */
export function calculateMinutesConfidence(minutes: number): number {
  if (minutes >= 1800) return 1.0;      // Full season (20+ games)
  if (minutes >= 1200) return 0.9;      // Good sample (13+ games)
  if (minutes >= 900) return 0.8;       // Decent sample (10+ games)
  if (minutes >= 600) return 0.7;       // Moderate sample (6+ games)
  if (minutes >= 300) return 0.6;       // Small sample (3+ games)
  if (minutes >= 90) return 0.5;        // Very small sample (1+ game)
  return 0.3;                             // Minimal sample
}

// ============================================================================
// Breakdown Calculations
// ============================================================================

/**
 * Calculate individual stat contributions
 */
function calculateStatContributions(
  percentiles: PercentileMap,
  roleWeights: Record<string, number>
): Array<{ stat: string; contribution: number; percentile?: number }> {
  const contributions: Array<{ stat: string; contribution: number; percentile?: number }> = [];
  
  for (const [statKey, weight] of Object.entries(roleWeights)) {
    if (Math.abs(weight) < 0.01) continue; // Skip negligible weights
    
    const percentile = percentiles[statKey] ?? 50;
    const score = percentileToScore(percentile);
    const contribution = score * Math.abs(weight);
    
    contributions.push({
      stat: statKey,
      contribution,
      percentile,
    });
  }
  
  // Sort by contribution (highest first)
  contributions.sort((a, b) => b.contribution - a.contribution);
  
  return contributions;
}

/**
 * Identify player strengths (top contributing stats)
 */
function identifyStrengths(
  contributions: Array<{ stat: string; contribution: number; percentile?: number }>
): string[] {
  // Top 3 contributing stats with percentile > 70
  return contributions
    .filter(c => (c.percentile ?? 50) > 70)
    .slice(0, 3)
    .map(c => c.stat);
}

/**
 * Identify player weaknesses (low contributing stats)
 */
function identifyWeaknesses(
  contributions: Array<{ stat: string; contribution: number; percentile?: number }>,
  roleWeights: Record<string, number>
): string[] {
  // Stats with high weight but low percentile (< 30)
  return contributions
    .filter(c => {
      const weight = Math.abs(roleWeights[c.stat] || 0);
      return weight > 0.1 && (c.percentile ?? 50) < 30;
    })
    .slice(0, 3)
    .map(c => c.stat);
}

/**
 * Calculate tactical alignment breakdown
 */
function calculateTacticalAlignmentBreakdown(
  player: Player,
  sliders: Tactic['sliders'],
  roleId: string
): {
  press: number;
  directness: number;
  width: number;
  restDefenseRisk: number;
} {
  const pressStat = getStatValue(player, 'pressures_att_3rd_per90');
  const progPasses = getStatValue(player, 'prog_passes_per90');
  const crosses = getStatValue(player, 'crosses_per90');
  const interceptions = getStatValue(player, 'interceptions_per90');
  
  return {
    press: calculateSliderAlignment(pressStat, sliders.press, { min: 0, max: 5, ideal: 3 }),
    directness: calculateSliderAlignment(progPasses, sliders.directness, { min: 0, max: 10, ideal: 5 }),
    width: calculateSliderAlignment(crosses, sliders.width, { min: 0, max: 5, ideal: 2.5 }),
    restDefenseRisk: calculateSliderAlignment(interceptions, sliders.restDefenseRisk, { min: 0, max: 4, ideal: 2 }),
  };
}




