/**
 * Intelligent Stat Weighting System
 * 
 * Adapts role weights based on:
 * 1. Available data (redistributes when stats are missing)
 * 2. Stat importance tiers (core vs secondary)
 * 3. Tactical sliders (more sophisticated adjustments)
 * 4. Role-specific priorities
 * 
 * Key Features:
 * - Core stats (60%): Always required, use baseline if missing
 * - Important stats (30%): Redistribute if missing
 * - Secondary stats (10%): Ignore if missing, redistribute weight
 * - Tactic-aware adjustments beyond simple multipliers
 */

import type { Tactic } from './fitCalculatorPer90';
import { getStatValue, hasStat } from './statMapper';
import type { Player } from './fitCalculatorPer90';

// ============================================================================
// Types
// ============================================================================

export interface AdaptiveWeights {
  weights: Record<string, number>;
  metadata: {
    originalWeight: number;
    redistributed: string[];
    missing: string[];
    available: string[];
    tiers: {
      core: string[];
      important: string[];
      secondary: string[];
    };
  };
}

export type StatTier = 'core' | 'important' | 'secondary';

// ============================================================================
// Stat Tier Definitions
// ============================================================================

/**
 * Determine stat importance tier for a role
 * 
 * Core: Essential for role, always required
 * Important: Significant for role, should be present
 * Secondary: Nice to have, can be ignored if missing
 */
export function getStatTier(statName: string, roleId: string): StatTier {
  const roleTiers = getRoleStatTiers(roleId);
  return roleTiers[statName] || 'secondary';
}

/**
 * Get stat tiers for a specific role
 */
function getRoleStatTiers(roleId: string): Record<string, StatTier> {
  const normalizedRole = roleId.toLowerCase();
  const tiers: Record<string, StatTier> = {};
  
  // Center Forward / Striker
  if (normalizedRole === 'cf' || normalizedRole === 'st' || normalizedRole === '9') {
    tiers['goals_per90'] = 'core';
    tiers['shots_on_target_per90'] = 'core';
    tiers['shots_per90'] = 'important';
    tiers['touches_att_pen_per90'] = 'important';
    tiers['key_passes_per90'] = 'secondary';
    tiers['pressures_att_3rd_per90'] = 'secondary';
  }
  
  // Wingers
  if (normalizedRole === 'lw' || normalizedRole === 'rw' || normalizedRole === 'lm' || normalizedRole === 'rm') {
    tiers['takeons_att_per90'] = 'core';
    tiers['key_passes_per90'] = 'core';
    tiers['crosses_per90'] = 'important';
    tiers['shots_per90'] = 'important';
    tiers['prog_carries_per90'] = 'important';
    tiers['pressures_att_3rd_per90'] = 'secondary';
  }
  
  // Central Midfielders
  if (normalizedRole === 'cm' || normalizedRole === 'lcm' || normalizedRole === 'rcm' || normalizedRole === '8') {
    tiers['prog_passes_per90'] = 'core';
    tiers['key_passes_per90'] = 'core';
    tiers['prog_carries_per90'] = 'important';
    tiers['tackles_per90'] = 'important';
    tiers['passes_final_third_per90'] = 'important';
    tiers['pressures_per90'] = 'secondary';
  }
  
  // Defensive Midfielder
  if (normalizedRole === 'cdm' || normalizedRole === 'dm' || normalizedRole === '6') {
    tiers['tackles_per90'] = 'core';
    tiers['interceptions_per90'] = 'core';
    tiers['prog_passes_per90'] = 'important';
    tiers['passes_final_third_per90'] = 'important';
    tiers['pressures_per90'] = 'important';
    tiers['errors_per90'] = 'secondary'; // Negative weight
  }
  
  // Center Backs
  if (normalizedRole === 'cb' || normalizedRole === 'lcb' || normalizedRole === 'rcb') {
    tiers['tackles_per90'] = 'core';
    tiers['interceptions_per90'] = 'core';
    tiers['clearances_per90'] = 'core';
    tiers['blocks_per90'] = 'important';
    tiers['prog_passes_per90'] = 'important';
    tiers['errors_per90'] = 'secondary'; // Negative weight
  }
  
  // Fullbacks / Wingbacks
  if (normalizedRole === 'lb' || normalizedRole === 'rb' || normalizedRole === 'lwb' || normalizedRole === 'rwb') {
    tiers['tackles_per90'] = 'core';
    tiers['crosses_per90'] = 'core';
    tiers['prog_carries_per90'] = 'important';
    tiers['interceptions_per90'] = 'important';
    tiers['key_passes_per90'] = 'important';
    tiers['pressures_per90'] = 'secondary';
  }
  
  // Attacking Midfielder
  if (normalizedRole === 'cam' || normalizedRole === 'am' || normalizedRole === '10') {
    tiers['key_passes_per90'] = 'core';
    tiers['prog_carries_per90'] = 'core';
    tiers['passes_pen_area_per90'] = 'important';
    tiers['shots_per90'] = 'important';
    tiers['prog_passes_per90'] = 'important';
    tiers['takeons_att_per90'] = 'secondary';
  }
  
  return tiers;
}

// ============================================================================
// Adaptive Weight Calculation
// ============================================================================

/**
 * Get adaptive weights based on available stats
 * 
 * Redistributes weights when stats are missing, prioritizing core stats
 */
export function getAdaptiveWeights(
  baseWeights: Record<string, number>,
  availableStats: string[],
  tacticSliders: Tactic['sliders'],
  roleId: string
): AdaptiveWeights {
  // Categorize stats by tier
  const core: string[] = [];
  const important: string[] = [];
  const secondary: string[] = [];
  const missing: string[] = [];
  const available: string[] = [];
  
  for (const statKey of Object.keys(baseWeights)) {
    const tier = getStatTier(statKey, roleId);
    const isAvailable = availableStats.some(s => 
      s === statKey || 
      s === statKey.replace('_per90', '') ||
      statKey.replace('_per90', '') === s
    );
    
    if (isAvailable) {
      available.push(statKey);
      if (tier === 'core') core.push(statKey);
      else if (tier === 'important') important.push(statKey);
      else secondary.push(statKey);
    } else {
      missing.push(statKey);
      if (tier === 'core') core.push(statKey); // Still track for redistribution
      else if (tier === 'important') important.push(statKey);
      else secondary.push(statKey);
    }
  }
  
  // Redistribute weights
  const redistributed = redistributeWeights(baseWeights, missing, { core, important, secondary });
  
  // Apply tactical adjustments (more sophisticated than simple multipliers)
  const tacticAdjusted = applyTacticalAdjustments(redistributed, tacticSliders, roleId);
  
  return {
    weights: tacticAdjusted,
    metadata: {
      originalWeight: Object.values(baseWeights).reduce((a, b) => a + Math.abs(b), 0),
      redistributed: missing.filter(m => getStatTier(m, roleId) !== 'secondary'),
      missing,
      available,
      tiers: { core, important, secondary },
    },
  };
}

/**
 * Redistribute weights when stats are missing
 * 
 * Strategy:
 * - Core stats: Use baseline value (weight stays, but we'll use baseline in calculation)
 * - Important stats: Redistribute to core stats proportionally
 * - Secondary stats: Redistribute to core + important proportionally
 */
function redistributeWeights(
  baseWeights: Record<string, number>,
  missingStats: string[],
  tiers: { core: string[]; important: string[]; secondary: string[] }
): Record<string, number> {
  const weights = { ...baseWeights };
  
  // Calculate total weight to redistribute
  let totalToRedistribute = 0;
  const statsToRedistribute: string[] = [];
  
  for (const stat of missingStats) {
    const tier = tiers.core.includes(stat) ? 'core' :
                 tiers.important.includes(stat) ? 'important' : 'secondary';
    
    if (tier === 'important' || tier === 'secondary') {
      totalToRedistribute += Math.abs(weights[stat] || 0);
      statsToRedistribute.push(stat);
      weights[stat] = 0; // Remove from weights
    }
    // Core stats keep their weight (we'll use baseline values)
  }
  
  if (totalToRedistribute === 0) return weights;
  
  // Redistribute to available stats, prioritizing core
  const availableCore = tiers.core.filter(s => !missingStats.includes(s));
  const availableImportant = tiers.important.filter(s => !missingStats.includes(s));
  
  // 70% to core, 30% to important
  const coreWeight = totalToRedistribute * 0.7;
  const importantWeight = totalToRedistribute * 0.3;
  
  // Redistribute to core stats proportionally
  if (availableCore.length > 0) {
    const coreTotal = availableCore.reduce((sum, s) => sum + Math.abs(weights[s] || 0), 0);
    if (coreTotal > 0) {
      for (const stat of availableCore) {
        const proportion = Math.abs(weights[stat] || 0) / coreTotal;
        weights[stat] = (weights[stat] || 0) + (coreWeight * proportion * Math.sign(weights[stat] || 1));
      }
    } else {
      // Equal distribution if no existing weights
      const perStat = coreWeight / availableCore.length;
      for (const stat of availableCore) {
        weights[stat] = (weights[stat] || 0) + perStat;
      }
    }
  }
  
  // Redistribute to important stats proportionally
  if (availableImportant.length > 0) {
    const importantTotal = availableImportant.reduce((sum, s) => sum + Math.abs(weights[s] || 0), 0);
    if (importantTotal > 0) {
      for (const stat of availableImportant) {
        const proportion = Math.abs(weights[stat] || 0) / importantTotal;
        weights[stat] = (weights[stat] || 0) + (importantWeight * proportion * Math.sign(weights[stat] || 1));
      }
    } else {
      // Equal distribution
      const perStat = importantWeight / availableImportant.length;
      for (const stat of availableImportant) {
        weights[stat] = (weights[stat] || 0) + perStat;
      }
    }
  }
  
  return weights;
}

/**
 * Apply tactical adjustments to weights
 * 
 * More sophisticated than simple multipliers - considers:
 * - Role position on field
 * - Interaction between sliders
 * - Stat relationships
 */
function applyTacticalAdjustments(
  weights: Record<string, number>,
  sliders: Tactic['sliders'],
  roleId: string
): Record<string, number> {
  const adjusted = { ...weights };
  const normalizedRole = roleId.toLowerCase();
  
  // Press adjustments
  if (sliders.press > 0.6) {
    // High press: emphasize pressing stats more
    if (adjusted['pressures_att_3rd_per90']) {
      adjusted['pressures_att_3rd_per90'] *= (0.8 + 0.4 * sliders.press);
    }
    if (adjusted['pressures_per90']) {
      adjusted['pressures_per90'] *= (0.9 + 0.2 * sliders.press);
    }
    
    // For attacking roles, pressing becomes more important
    if (normalizedRole.includes('w') || normalizedRole.includes('cf') || normalizedRole.includes('st')) {
      if (adjusted['pressures_att_3rd_per90']) {
        adjusted['pressures_att_3rd_per90'] *= 1.2;
      }
    }
  }
  
  // Directness adjustments
  if (sliders.directness > 0.6) {
    // High directness: emphasize progressive actions
    if (adjusted['prog_passes_per90']) {
      adjusted['prog_passes_per90'] *= (0.8 + 0.4 * sliders.directness);
    }
    if (adjusted['prog_carries_per90']) {
      adjusted['prog_carries_per90'] *= (0.8 + 0.4 * sliders.directness);
    }
    
    // For midfielders, directness affects passing priorities
    if (normalizedRole.includes('cm') || normalizedRole.includes('dm') || normalizedRole === 'cam') {
      if (adjusted['key_passes_per90']) {
        adjusted['key_passes_per90'] *= (0.9 + 0.2 * sliders.directness);
      }
    }
  } else if (sliders.directness < 0.4) {
    // Low directness (possession): emphasize pass completion and retention
    // Note: We don't have pass completion in current weights, but we can de-emphasize progressive
    if (adjusted['prog_passes_per90']) {
      adjusted['prog_passes_per90'] *= (0.7 + 0.3 * (1 - sliders.directness));
    }
  }
  
  // Width adjustments
  if (sliders.width > 0.6) {
    // Wide play: emphasize wide stats
    if (adjusted['crosses_per90']) {
      adjusted['crosses_per90'] *= (0.8 + 0.4 * sliders.width);
    }
    if (adjusted['switches_per90']) {
      adjusted['switches_per90'] *= (0.8 + 0.4 * sliders.width);
    }
    
    // For wide players, width slider has bigger impact
    if (normalizedRole.includes('w') || normalizedRole.includes('wb') || normalizedRole.includes('b')) {
      if (adjusted['crosses_per90']) {
        adjusted['crosses_per90'] *= 1.3;
      }
    }
  }
  
  // Rest defense risk adjustments
  if (sliders.restDefenseRisk > 0.6) {
    // High risk: defensive roles need better awareness
    if (normalizedRole.includes('cb') || normalizedRole.includes('dm')) {
      if (adjusted['interceptions_per90']) {
        adjusted['interceptions_per90'] *= (0.9 + 0.2 * sliders.restDefenseRisk);
      }
      if (adjusted['errors_per90']) {
        // Errors are bad - penalize more when risk is higher
        adjusted['errors_per90'] *= (0.8 - 0.4 * sliders.restDefenseRisk);
      }
    }
  }
  
  return adjusted;
}

/**
 * Get available stats from player
 * Helper that uses statMapper
 */
export function getAvailableStatsFromPlayer(player: Player): string[] {
  const stats: string[] = [];
  const per90 = player.per90 || {};
  
  // Get from main per90 object
  for (const key of Object.keys(per90)) {
    if (key === 'additional' || key === 'goals' || key === 'assists') continue;
    if (typeof per90[key] === 'number' && Number.isFinite(per90[key])) {
      stats.push(key);
    }
  }
  
  // Get from additional object
  if (per90.additional && typeof per90.additional === 'object' && !Array.isArray(per90.additional)) {
    const additional = per90.additional as Record<string, any>;
    for (const key of Object.keys(additional)) {
      if (typeof additional[key] === 'number' && Number.isFinite(additional[key])) {
        stats.push(key);
      }
    }
  }
  
  return stats;
}




