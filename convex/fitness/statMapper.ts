/**
 * Stat Mapper - Comprehensive mapping between role weight keys and actual data keys
 * 
 * CRITICAL: Handles the mismatch between:
 * - Role weights expecting: `prog_passes_per90`
 * - Actual data having: `progressive_passes` in `per90.additional`
 * 
 * This module provides intelligent stat lookup that handles:
 * 1. Naming variations (prog_passes_per90 vs progressive_passes)
 * 2. Nested structure (per90.additional)
 * 3. Multiple alias attempts
 * 4. Position-specific stat expectations
 */

import type { Player } from './fitCalculatorPer90';

// ============================================================================
// Comprehensive Stat Mapping
// ============================================================================

/**
 * Maps role weight keys to all possible data keys
 * This is the master mapping that handles all naming variations
 */
const STAT_KEY_MAP: Record<string, string[]> = {
  // Progressive passing
  'prog_passes_per90': [
    'progressive_passes',
    'prog_passes_per90',
    'progressive_passes_per90',
    'prog_passes',
    'passes_progressive',
  ],
  
  // Progressive carries
  'prog_carries_per90': [
    'progressive_carries',
    'prog_carries_per90',
    'progressive_carries_per90',
    'prog_carries',
  ],
  
  // Key passes
  'key_passes_per90': [
    'key_passes',
    'key_passes_per90',
    'assisted_shots',
    'assisted_shots_per90',
  ],
  
  // Passing zones
  'passes_final_third_per90': [
    'passes_into_final_third',
    'passes_final_third_per90',
    'passes_into_final_third_per90',
    'passes_final_third',
  ],
  
  'passes_pen_area_per90': [
    'passes_into_penalty_area',
    'passes_pen_area_per90',
    'passes_into_penalty_area_per90',
    'passes_pen_area',
    'passes_into_pen_area',
  ],
  
  // Crosses
  'crosses_per90': [
    'crosses',
    'crosses_per90',
  ],
  
  // Switches
  'switches_per90': [
    'switches',
    'switches_per90',
    'passes_switches',
    'passes_switches_per90',
  ],
  
  // Through balls
  'through_balls_per90': [
    'through_balls',
    'through_balls_per90',
  ],
  
  // Defensive stats
  'tackles_per90': [
    'tackles',
    'tackles_per90',
  ],
  
  'tackles_won_per90': [
    'tackles_won',
    'tackles_won_per90',
  ],
  
  'interceptions_per90': [
    'interceptions',
    'interceptions_per90',
  ],
  
  'blocks_per90': [
    'blocks',
    'blocks_per90',
    'blocked_shots',
    'blocked_shots_per90',
  ],
  
  'clearances_per90': [
    'clearances',
    'clearances_per90',
  ],
  
  'errors_per90': [
    'errors',
    'errors_per90',
  ],
  
  // Pressing stats
  'pressures_per90': [
    'pressures',
    'pressures_per90',
  ],
  
  'pressures_att_3rd_per90': [
    'pressures_att_3rd',
    'pressures_att_3rd_per90',
    'press_att_3rd_per90',
    'pressures_att_third',
  ],
  
  'pressures_mid_3rd_per90': [
    'pressures_mid_3rd',
    'pressures_mid_3rd_per90',
    'press_mid_3rd_per90',
    'pressures_mid_third',
  ],
  
  'pressures_def_3rd_per90': [
    'pressures_def_3rd',
    'pressures_def_3rd_per90',
    'press_def_3rd_per90',
    'pressures_def_third',
  ],
  
  'pressures_success_per90': [
    'pressures_success',
    'pressures_success_per90',
    'successful_pressures',
    'successful_pressures_per90',
  ],
  
  // Attacking stats
  'goals_per90': [
    'goals',
    'goals_per90',
  ],
  
  'assists_per90': [
    'assists',
    'assists_per90',
  ],
  
  'shots_per90': [
    'shots',
    'shots_per90',
  ],
  
  'shots_on_target_per90': [
    'shots_on_target',
    'shots_on_target_per90',
    'shotsOnTarget',
  ],
  
  // Dribbling
  'takeons_att_per90': [
    'take_ons',
    'takeons_att_per90',
    'takeons_att',
    'takeons',
    'take_ons_won',
    'dribbles',
  ],
  
  'takeons_succ_per90': [
    'take_ons_won',
    'takeons_succ_per90',
    'takeons_succ',
    'dribbles_won',
  ],
  
  // Touch stats
  'touches_total_per90': [
    'touches',
    'touches_total_per90',
    'touches_total',
  ],
  
  'touches_att_pen_per90': [
    'touches_att_pen_area',
    'touches_att_pen_per90',
    'touches_att_pen',
    'touches_in_box',
    'touches_att_penalty_area',
  ],
  
  'touches_att_3rd_per90': [
    'touches_att_3rd',
    'touches_att_3rd_per90',
    'touches_att_third',
  ],
  
  'touches_mid_3rd_per90': [
    'touches_mid_3rd',
    'touches_mid_3rd_per90',
    'touches_mid_third',
  ],
  
  'touches_def_3rd_per90': [
    'touches_def_3rd',
    'touches_def_3rd_per90',
    'touches_def_third',
  ],
  
  // Carries
  'carries_per90': [
    'carries',
    'carries_per90',
  ],
  
  'carry_total_dist_per90': [
    'carry_total_dist',
    'carry_total_dist_per90',
    'carry_total_distance',
  ],
  
  'carry_prog_dist_per90': [
    'carry_prog_dist',
    'carry_prog_dist_per90',
    'carry_prog_distance',
    'progressive_carry_distance',
  ],
  
  // xG
  'xg_per90': [
    'xg',
    'xg_per90',
    'xG',
    'xG_per90',
  ],
  
  'npxg_per90': [
    'npxg',
    'npxg_per90',
    'npxG',
    'npxG_per90',
  ],
  
  // SCA/GCA
  'sca_per90': [
    'sca',
    'sca_per90',
  ],
  
  'gca_per90': [
    'gca',
    'gca_per90',
  ],
};

/**
 * Get all possible data keys for a given role weight key
 * Returns array of keys to try in order of preference
 */
export function mapStatKey(weightKey: string): string[] {
  // Direct lookup
  if (STAT_KEY_MAP[weightKey]) {
    return STAT_KEY_MAP[weightKey];
  }
  
  // Pattern-based fallback: remove _per90 suffix
  if (weightKey.endsWith('_per90')) {
    const baseKey = weightKey.replace('_per90', '');
    return [baseKey, weightKey];
  }
  
  // Last resort: return as-is
  return [weightKey];
}

/**
 * Normalize stat name (remove _per90 suffix, handle variations)
 */
export function normalizeStatName(statName: string): string {
  // Remove _per90 suffix if present
  if (statName.endsWith('_per90')) {
    return statName.replace('_per90', '');
  }
  return statName;
}

/**
 * Get stat value from player data
 * Handles nested structure (per90.additional) and multiple naming variations
 */
export function getStatValue(player: Player, statKey: string): number {
  const per90 = player.per90;
  if (!per90 || typeof per90 !== 'object') {
    return 0;
  }
  
  // Get all possible keys to try
  const possibleKeys = mapStatKey(statKey);
  
  // Try each possible key
  for (const key of possibleKeys) {
    // Direct lookup
    if (per90[key] !== undefined && Number.isFinite(per90[key])) {
      return per90[key] as number;
    }
    
    // Try with _per90 suffix if not already present
    if (!key.endsWith('_per90')) {
      const withSuffix = `${key}_per90`;
      if (per90[withSuffix] !== undefined && Number.isFinite(per90[withSuffix])) {
        return per90[withSuffix] as number;
      }
    }
  }
  
  // Check if there's an 'additional' object (nested structure)
  if (per90.additional && typeof per90.additional === 'object' && !Array.isArray(per90.additional)) {
    const additional = per90.additional as Record<string, any>;
    
    for (const key of possibleKeys) {
      if (additional[key] !== undefined && Number.isFinite(additional[key])) {
        return additional[key] as number;
      }
      
      // Try with _per90 suffix
      if (!key.endsWith('_per90')) {
        const withSuffix = `${key}_per90`;
        if (additional[withSuffix] !== undefined && Number.isFinite(additional[withSuffix])) {
          return additional[withSuffix] as number;
        }
      }
    }
  }
  
  return 0;
}

/**
 * Get all available stats from player
 * Returns array of stat keys that exist in the player's data
 */
export function getAvailableStats(player: Player): string[] {
  const per90 = player.per90;
  if (!per90 || typeof per90 !== 'object') {
    return [];
  }
  
  const stats: string[] = [];
  
  // Get stats from main per90 object
  for (const key of Object.keys(per90)) {
    if (key === 'additional' || key === 'goals' || key === 'assists') {
      continue; // Skip metadata
    }
    if (typeof per90[key] === 'number' && Number.isFinite(per90[key])) {
      stats.push(key);
    }
  }
  
  // Get stats from additional object if it exists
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

/**
 * Check if a stat exists in player data
 */
export function hasStat(player: Player, statKey: string): boolean {
  return getStatValue(player, statKey) !== 0 || 
         getAvailableStats(player).some(s => mapStatKey(statKey).includes(s));
}

/**
 * Get stat value with fallback to position baseline
 * Returns the stat value, or baseline value if stat is missing
 */
export function getStatValueWithFallback(
  player: Player,
  statKey: string,
  positionBaseline?: Record<string, number>
): number {
  const value = getStatValue(player, statKey);
  
  // If we have a value (even if 0), return it
  // Only use baseline if stat is truly missing
  if (value !== 0 || hasStat(player, statKey)) {
    return value;
  }
  
  // Try baseline
  if (positionBaseline) {
    const possibleKeys = mapStatKey(statKey);
    for (const key of possibleKeys) {
      if (positionBaseline[key] !== undefined) {
        return positionBaseline[key];
      }
    }
  }
  
  return 0;
}




