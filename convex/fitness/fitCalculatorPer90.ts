/**
 * Per90-Based Fit Calculation Engine
 * 
 * Pure calculation logic for player-role fit using per90 stats.
 * Tactic-aware: Adjusts role requirements based on tactical sliders.
 * 
 * Key Features:
 * - No database access (pure functions)
 * - Formation-agnostic
 * - Real-time tactical slider adjustments
 * - Synergy calculation
 */

// ============================================================================
// Types
// ============================================================================

/**
 * Vector of per90 stats (e.g., { prog_passes_per90: 3.1, tackles_per90: 2.4 })
 */
export type Vec = Record<string, number>;

/**
 * Player with per90 stats
 */
export type Player = {
  id: string;
  name: string;
  team: string;
  minutes: number;
  per90: Vec; // per90 stats from profiles.metrics.per90
  foot?: 'L' | 'R' | 'B';
  positions?: string[];
};

/**
 * Role with base stat weights
 */
export type Role = {
  id: string;              // "cf", "lwb", "cb"
  label: string;           // "Center Forward"
  baseW: Vec;              // base role weights (feature -> importance)
  position?: string;       // "CF", "LWB", "CB"
  side?: 'L' | 'R' | 'C' | 'any';
};

/**
 * Tactical setup
 */
export type Tactic = {
  formation: string;       // "4-3-3", "3-4-3"
  sliders: { 
    press: number;           // 0-1
    directness: number;      // 0-1
    width: number;           // 0-1
    restDefenseRisk: number; // 0-1
  };
};

/**
 * Individual role fit result
 */
export interface RoleFit {
  roleId: string;
  playerId: string;
  playerName: string;
  fit: number; // 0-1
}

/**
 * Complete lineup fit result
 */
export interface LineupFitResult {
  roleFits: RoleFit[];
  synergy: number;   // 0-1
  teamScore: number; // 0-1
}

// ============================================================================
// Constants
// ============================================================================

const EPS = 1e-6; // Epsilon for division by zero prevention

// ----------------------------------------------------------------------------
// Stat key aliasing: remap legacy/variant keys to the canonical per90 keys
// ----------------------------------------------------------------------------
const STAT_ALIASES: Record<string, string> = {
  // Progressive passing
  progressive_passes: 'prog_passes_per90',
  progressive_passes_per90: 'prog_passes_per90',
  // Penalty area passing variants
  passes_into_pen_area_per90: 'passes_pen_area_per90',
  // Pressing mid-third typo variant
  press_mid_3rd_per90: 'pressures_mid_3rd_per90',
  // Blocks/clearances/tackles variants
  blocks: 'blocks_per90',
  clearances: 'clearances_per90',
  tackles: 'tackles_per90',
  interceptions: 'interceptions_per90',
  errors: 'errors_per90',
};

function remapWeightKeys(weights: Vec): Vec {
  const out: Vec = {};
  for (const key of Object.keys(weights)) {
    const canonical = STAT_ALIASES[key] ?? key;
    out[canonical] = (out[canonical] ?? 0) + (weights[key] ?? 0);
  }
  return out;
}

// ----------------------------------------------------------------------------
// Reverse stat key lookup: map weight keys to possible player data keys
// ----------------------------------------------------------------------------
/**
 * Get possible player data keys for a given weight key
 * Handles naming convention mismatches between role weights and stored data
 */
function getStatAliases(canonicalKey: string): string[] {
  const aliasMap: Record<string, string[]> = {
    // Defensive stats
    'tackles_per90': ['tackles'],
    'interceptions_per90': ['interceptions'],
    'clearances_per90': ['clearances'],
    'blocks_per90': ['blocks', 'blocked_shots'],
    'errors_per90': ['errors'],
    
    // Passing stats
    'prog_passes_per90': ['progressive_passes', 'prog_passes'],
    'prog_carries_per90': ['progressive_carries', 'prog_carries'],
    'key_passes_per90': ['assisted_shots', 'key_passes'],
    'passes_final_third_per90': ['passes_into_final_third', 'passes_final_third'],
    'passes_pen_area_per90': ['passes_into_penalty_area', 'passes_pen_area'],
    'crosses_per90': ['crosses'],
    'switches_per90': ['passes_switches', 'switches'],
    
    // Pressing stats
    'pressures_per90': ['pressures'],
    'pressures_att_3rd_per90': ['pressures_att_3rd', 'press_att_3rd_per90'],
    'pressures_mid_3rd_per90': ['pressures_mid_3rd', 'press_mid_3rd_per90'],
    'pressures_def_3rd_per90': ['pressures_def_3rd', 'press_def_3rd_per90'],
    
    // Attacking stats
    'shots_per90': ['shots'],
    'shots_on_target_per90': ['shots_on_target'],
    'goals_per90': ['goals'],
    'takeons_att_per90': ['take_ons', 'takeons_att', 'takeons'],
    
    // Touch stats
    'touches_att_pen_per90': ['touches_att_pen_area', 'touches_att_pen'],
    'touches_att_3rd_per90': ['touches_att_3rd'],
    'touches_mid_3rd_per90': ['touches_mid_3rd'],
    'touches_def_3rd_per90': ['touches_def_3rd'],
  };
  
  return aliasMap[canonicalKey] || [];
}

/**
 * Get player stat value, trying multiple key variants
 * Handles naming convention mismatches between stored data and role weights
 */
function getPlayerStat(player: Vec, canonicalKey: string): number {
  // Try exact match first (most common case)
  if (player[canonicalKey] !== undefined && Number.isFinite(player[canonicalKey])) {
    return player[canonicalKey];
  }
  
  // Try known aliases
  const aliases = getStatAliases(canonicalKey);
  for (const alias of aliases) {
    const value = player[alias];
    if (value !== undefined && Number.isFinite(value)) {
      return value;
    }
  }
  
  // Pattern-based fallback: remove _per90 suffix
  if (canonicalKey.endsWith('_per90')) {
    const baseKey = canonicalKey.replace('_per90', '');
    const value = player[baseKey];
    if (value !== undefined && Number.isFinite(value)) {
      return value;
    }
  }
  
  // Last resort: check if player data has nested 'additional' object
  // This handles the case where getFitData returns the whole per90Obj instead of just additional
  if (player.additional && typeof player.additional === 'object' && !Array.isArray(player.additional)) {
    const additional = player.additional as any;
    
    // Try exact key in additional
    if (additional[canonicalKey] !== undefined && Number.isFinite(additional[canonicalKey])) {
      return additional[canonicalKey];
    }
    
    // Try aliases in additional
    for (const alias of aliases) {
      const value = additional[alias];
      if (value !== undefined && Number.isFinite(value)) {
        return value;
      }
    }
    
    // Try pattern-based in additional
    if (canonicalKey.endsWith('_per90')) {
      const baseKey = canonicalKey.replace('_per90', '');
      const value = additional[baseKey];
      if (value !== undefined && Number.isFinite(value)) {
        return value;
      }
    }
  }
  
  return 0;
}

// ============================================================================
// Core Functions
// ============================================================================

/**
 * Adjust role weights based on tactical sliders
 * 
 * Higher slider values increase the importance of related stats.
 * 
 * @param baseW - Base role weights
 * @param sliders - Tactical slider values (0-1)
 * @param roleId - Role identifier (for position-specific adjustments)
 * @returns Adjusted weights
 */
function adjustWeights(
  baseW: Vec, 
  sliders: Tactic['sliders'], 
  roleId: string
): Vec {
  // Normalize/alias base keys before adjustment
  const out: Vec = { ...remapWeightKeys(baseW) };
  
  // Press slider → emphasize pressing stats
  // Higher press = more important to press in attacking third
  if ('pressures_att_3rd_per90' in out) {
    out['pressures_att_3rd_per90'] *= (0.7 + 0.6 * sliders.press);
  }
  if ('pressures_per90' in out) {
    out['pressures_per90'] *= (0.8 + 0.4 * sliders.press);
  }
  if ('pressures_mid_3rd_per90' in out) {
    out['pressures_mid_3rd_per90'] *= (0.75 + 0.5 * sliders.press);
  }
  
  // Directness slider → progressive passes/carries
  // Higher directness = more vertical play
  if ('prog_passes_per90' in out) {
    out['prog_passes_per90'] *= (0.7 + 0.6 * sliders.directness);
  }
  if ('prog_carries_per90' in out) {
    out['prog_carries_per90'] *= (0.7 + 0.6 * sliders.directness);
  }
  if ('key_passes_per90' in out) {
    out['key_passes_per90'] *= (0.8 + 0.4 * sliders.directness);
  }
  
  // Width slider → crosses, switches, wide play
  // Higher width = more emphasis on wide players
  if ('crosses_per90' in out) {
    out['crosses_per90'] *= (0.7 + 0.6 * sliders.width);
  }
  if ('switches_per90' in out) {
    out['switches_per90'] *= (0.7 + 0.6 * sliders.width);
  }
  if ('passes_pen_area_per90' in out) {
    out['passes_pen_area_per90'] *= (0.85 + 0.3 * sliders.width);
  }
  
  // RestDefenseRisk slider → defensive solidity
  // Higher risk = more aggressive, need better defensive awareness
  // Apply only to defensive roles (CB, CDM)
  const isDefensiveRole = roleId.toLowerCase().includes('cb') || 
                          roleId.toLowerCase().includes('dm') || 
                          roleId.toLowerCase().includes('6');
  
  if (isDefensiveRole) {
    if ('interceptions_per90' in out) {
      out['interceptions_per90'] *= (0.85 + 0.3 * sliders.restDefenseRisk);
    }
    if ('clearances_per90' in out) {
      out['clearances_per90'] *= (0.85 + 0.3 * sliders.restDefenseRisk);
    }
    if ('errors_per90' in out) {
      // Errors are bad - penalize more when risk is higher
      out['errors_per90'] *= (0.8 - 0.4 * sliders.restDefenseRisk);
    }
  }
  
  return out;
}

/**
 * Calculate cosine similarity between player stats and role weights
 * 
 * Returns a value between 0 (completely different) and 1 (perfect match).
 * Only considers stats that are in the role weights.
 * 
 * @param player - Player's per90 stats
 * @param weights - Role's stat weights
 * @returns Similarity score (0-1)
 */
function cosine(player: Vec, weights: Vec): number {
  const keys = Object.keys(weights);
  let dot = 0, nw = 0, np = 0;
  
  for (const k of keys) {
    const w = weights[k] ?? 0;
    const p = getPlayerStat(player, k);  // Use smart lookup instead of direct access
    dot += w * p;
    nw += w * w;
    np += p * p;
  }
  
  // Prevent division by zero
  const cos = dot / (Math.sqrt(nw) + EPS) / (Math.sqrt(np) + EPS);
  // Normalize to 0-1 range (cosine similarity is -1 to 1)
  const normalized = (cos + 1) / 2;

  // Compute feature-overlap ratio to guard against false midline scores
  // Use smart lookup to check if stat exists (value can be 0, that's still valid)
  const present = keys.filter(k => {
    const value = getPlayerStat(player, k);
    return Number.isFinite(value);
  }).length;
  const overlap = keys.length > 0 ? present / keys.length : 0;

  // Debug logging
  console.log(`[cosine] keys: ${keys.length}, present: ${present}, overlap: ${(overlap * 100).toFixed(1)}%, dot: ${dot.toFixed(3)}, cos: ${cos.toFixed(3)}, normalized: ${normalized.toFixed(3)}`);

  if (overlap < 0.3) {
    console.warn(`[cosine] ⚠️  Low stat overlap: ${(overlap * 100).toFixed(1)}% - applying overlap penalty`);
    // Damp the score when overlap is very low to avoid misleading ~0.5
    const penalized = normalized * overlap;
    console.log(`[cosine] Penalized score: ${normalized.toFixed(3)} × ${overlap.toFixed(3)} = ${penalized.toFixed(3)}`);
    return penalized;
  }

  return normalized;
}

/**
 * Calculate penalties for player-role fit
 * 
 * Penalizes:
 * - Low minutes played (sample size)
 * - Wrong foot for side-specific roles
 * - Position mismatch
 * 
 * @param player - Player data
 * @param role - Role requirements
 * @returns Penalty multiplier (0-1)
 */
function penalties(player: Player, role: Role): number {
  let mult = 1;
  
  // Minutes penalty - low sample size
  // Based on FBRef data, 600 minutes is our threshold
  if (player.minutes < 600) {
    mult *= 0.6; // Heavy penalty for very low minutes
  } else if (player.minutes < 1200) {
    mult *= 0.85; // Moderate penalty
  }
  // 1200+ minutes = no penalty (full multiplier of 1)
  
  // Foot/side penalty for wide roles
  // e.g., right-footed player on left wing
  if (role.side && role.side !== 'any' && player.foot && role.side !== 'C') {
    const wantsLeft = role.side === 'L';
    const hasCorrectFoot = wantsLeft ? 
      (player.foot === 'L' || player.foot === 'B') : 
      (player.foot === 'R' || player.foot === 'B');
    
    if (!hasCorrectFoot) {
      mult *= 0.92; // Small penalty for wrong foot
    }
  }
  
  // Position penalty
  // Player's natural positions don't include this role's position
  if (role.position && player.positions && player.positions.length > 0) {
    if (!player.positions.includes(role.position)) {
      mult *= 0.9; // Playing out of position
    }
  }
  
  return mult;
}

/**
 * Calculate passing complementarity between two players
 * 
 * Simple synergy metric: progressive passers complement ball carriers.
 * 
 * @param a - First player
 * @param b - Second player
 * @returns Synergy score (0-1)
 */
function passingComplementarity(a: Player, b: Player): number {
  // Player A's passing ability
  const aPassing = getPlayerStat(a.per90, 'prog_passes_per90') * 0.6 + 
                   getPlayerStat(a.per90, 'key_passes_per90') * 0.4;
  
  // Player B's movement/positioning
  const bMovement = getPlayerStat(b.per90, 'prog_carries_per90') * 0.5 + 
                    getPlayerStat(b.per90, 'touches_att_3rd_per90') * 0.5;
  
  // Synergy = how well A can pass to B
  // Use tanh to normalize to 0-1 range
  return Math.tanh((aPassing * bMovement) / 25);
}

/**
 * Calculate fit for an entire lineup
 * 
 * Main function that ties everything together.
 * 
 * Steps:
 * 1. Adjust role weights based on tactic sliders
 * 2. Calculate individual player-role fit (cosine + penalties)
 * 3. Calculate pairwise synergies
 * 4. Combine into overall team score
 * 
 * @param players - Array of { roleId, player } assignments
 * @param roles - Array of role definitions with weights
 * @param tactic - Tactical setup (formation + sliders)
 * @returns Lineup fit result
 */
export function lineupFit(
  players: Array<{ roleId: string; player: Player }>, 
  roles: Role[], 
  tactic: Tactic
): LineupFitResult {
  // Build role lookup map
  const roleMap = new Map(roles.map(r => [r.id, r]));
  
  // Calculate per-role fit
  const roleFits: RoleFit[] = players.map(({ roleId, player }) => {
    let role = roleMap.get(roleId);
    
    // Role not found - try common aliases first (cf <-> st, lw <-> lm, rw <-> rm, etc.)
    if (!role) {
      console.log(`[lineupFit] Role ${roleId} not found in roleMap, trying aliases...`);
      const aliasMap: Record<string, string> = {
        'cf': 'st',
        'st': 'cf',
        'lm': 'lw',
        'lw': 'lm',
        'rm': 'rw',
        'rw': 'rm',
      };
      
      const normalizedRoleId = roleId.toLowerCase();
      const alias = aliasMap[normalizedRoleId];
      console.log(`[lineupFit] Checking alias for ${normalizedRoleId}: ${alias || 'none'}`);
      
      if (alias) {
        role = roleMap.get(alias);
        if (role) {
          console.log(`[lineupFit] ✅ Mapped ${roleId} → ${alias} (role not in formation, using alias)`);
        } else {
          console.log(`[lineupFit] Alias ${alias} also not found in roleMap`);
        }
      }
      
      // If still no role, try to get role weights directly
      if (!role) {
        console.log(`[lineupFit] Trying to get role weights directly for ${roleId}...`);
        const { getRoleWeights } = require('./roleWeightsPer90');
        const roleWeights = getRoleWeights(roleId, tactic.formation);
        
        if (roleWeights) {
          // Create a role object from the weights
          role = {
            id: roleId,
            label: roleWeights.label,
            baseW: roleWeights.baseW,
            position: roleWeights.position,
          };
          console.log(`[lineupFit] ✅ Found role weights for ${roleId}, using them directly`);
        } else {
          console.log(`[lineupFit] No role weights found for ${roleId}`);
        }
      }
    }
    
    // Still no role found - return zero fit
    if (!role) {
      console.warn(`[lineupFit] Role ${roleId} not found in roleMap and no weights/alias found!`);
      return { 
        roleId, 
        playerId: player.id, 
        playerName: player.name, 
        fit: 0 
      };
    }
    
    console.log(`[lineupFit] Calculating fit for ${player.name} in role ${roleId}`);
    console.log(`[lineupFit] Player per90 stats keys: ${Object.keys(player.per90).length}`);
    console.log(`[lineupFit] Role base weights keys: ${Object.keys(role.baseW).length}`);
    
    // Adjust weights based on tactic
    const adjustedWeights = adjustWeights(role.baseW, tactic.sliders, roleId);
    
    // Calculate base fit (cosine similarity)
    const baseFit = cosine(player.per90, adjustedWeights);
    
    // Apply penalties
    const penaltyMult = penalties(player, role);
    
    console.log(`[lineupFit] ${player.name}: baseFit=${baseFit}, penalty=${penaltyMult}, final=${baseFit * penaltyMult}`);
    
    // Final fit score (clamped to 0-1)
    const fit = Math.max(0, Math.min(1, baseFit * penaltyMult));
    
    return { 
      roleId, 
      playerId: player.id, 
      playerName: player.name, 
      fit 
    };
  });
  
  // Calculate synergy (average pairwise complementarity)
  let synergySum = 0;
  let pairCount = 0;
  
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      synergySum += passingComplementarity(players[i].player, players[j].player);
      pairCount++;
    }
  }
  
  const synergy = pairCount > 0 ? synergySum / pairCount : 0;
  
  // Overall team score
  // 70% average individual fit + 30% synergy
  const avgFit = roleFits.length > 0 
    ? roleFits.reduce((sum, rf) => sum + rf.fit, 0) / roleFits.length 
    : 0;
  
  const teamScore = Math.max(0, Math.min(1, 0.7 * avgFit + 0.3 * synergy));
  
  return { 
    roleFits, 
    synergy, 
    teamScore 
  };
}

// ============================================================================
// Helper Functions (exported for testing)
// ============================================================================

/**
 * Export internal functions for unit testing
 */
export const _internal = {
  adjustWeights,
  cosine,
  penalties,
  passingComplementarity,
  getPlayerStat,
  getStatAliases,
};

