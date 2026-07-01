/**
 * Role Weight Definitions (Per90-Based)
 * 
 * Defines base statistical requirements for each position.
 * These weights represent the importance of each stat for a role.
 * 
 * Weights are normalized (sum to ~1.0) and adjusted by tactical sliders.
 */

import type { Vec } from './fitCalculatorPer90';

// ============================================================================
// Types
// ============================================================================

export type RoleWeights = {
  id: string;
  label: string;
  baseW: Vec;              // Base stat weights
  position: string;        // Primary position (CB, CF, etc.)
  side?: 'L' | 'R' | 'C' | 'any';
};

// ============================================================================
// Position-Specific Role Weights
// ============================================================================

/**
 * GOALKEEPER
 * 
 * Note: GK stats are limited in our current FBRef dataset.
 * We don't have saves, distribution, sweeping stats.
 * This is a placeholder for future enhancement.
 */
export const GK_WEIGHTS: RoleWeights = {
  id: "gk",
  label: "Goalkeeper",
  position: "GK",
  baseW: {
    // Limited stats available
    // Future: Add saves_per90, distribution_accuracy, sweeper_actions, etc.
  }
};

/**
 * CENTER BACK
 * 
 * Priorities:
 * 1. Defensive actions (tackles, interceptions, clearances)
 * 2. Aerial dominance (not in current dataset, but important)
 * 3. Ball-playing ability (progressive passes)
 * 4. Mistake avoidance (errors penalized heavily)
 */
export const CB_WEIGHTS: RoleWeights = {
  id: "cb",
  label: "Center Back",
  position: "CB",
  baseW: {
    tackles_per90: 0.20,
    interceptions_per90: 0.25,
    clearances_per90: 0.20,
    blocks_per90: 0.15,
    prog_passes_per90: 0.15,
    errors_per90: -0.30,        // Negative = penalty
  }
};

/**
 * LEFT/RIGHT BACK (Fullback)
 * 
 * Modern fullbacks need:
 * 1. Defensive solidity (tackles, interceptions)
 * 2. Attacking contribution (crosses, progressive carries)
 * 3. Progressive passing
 */
export const LB_WEIGHTS: RoleWeights = {
  id: "lb",
  label: "Left Back",
  position: "LB",
  side: 'L',
  baseW: {
    tackles_per90: 0.20,
    interceptions_per90: 0.15,
    crosses_per90: 0.20,
    prog_carries_per90: 0.15,
    prog_passes_per90: 0.15,
    pressures_per90: 0.10,
    errors_per90: -0.25,
  }
};

export const RB_WEIGHTS: RoleWeights = {
  id: "rb",
  label: "Right Back",
  position: "RB",
  side: 'R',
  baseW: {
    tackles_per90: 0.20,
    interceptions_per90: 0.15,
    crosses_per90: 0.20,
    prog_carries_per90: 0.15,
    prog_passes_per90: 0.15,
    pressures_per90: 0.10,
    errors_per90: -0.25,
  }
};

/**
 * WING-BACK (LWB/RWB)
 * 
 * More attacking than fullbacks:
 * 1. Crossing and chance creation
 * 2. Progressive carries up the wing
 * 3. Stamina/work-rate (pressures)
 * 4. Still need defensive awareness
 */
export const LWB_WEIGHTS: RoleWeights = {
  id: "lwb",
  label: "Left Wing-Back",
  position: "LWB",
  side: 'L',
  baseW: {
    crosses_per90: 0.30,
    prog_carries_per90: 0.25,
    key_passes_per90: 0.15,
    tackles_per90: 0.15,
    prog_passes_per90: 0.10,
    pressures_per90: 0.05,
  }
};

export const RWB_WEIGHTS: RoleWeights = {
  id: "rwb",
  label: "Right Wing-Back",
  position: "RWB",
  side: 'R',
  baseW: {
    crosses_per90: 0.30,
    prog_carries_per90: 0.25,
    key_passes_per90: 0.15,
    tackles_per90: 0.15,
    prog_passes_per90: 0.10,
    pressures_per90: 0.05,
  }
};

/**
 * CENTRAL DEFENSIVE MIDFIELDER (CDM / No. 6)
 * 
 * The shield in front of defense:
 * 1. Ball-winning (tackles, interceptions)
 * 2. Progressive passing to start attacks
 * 3. Positional discipline (pressures)
 * 4. Mistake avoidance
 */
export const CDM_WEIGHTS: RoleWeights = {
  id: "cdm",
  label: "Defensive Midfielder",
  position: "CDM",
  baseW: {
    tackles_per90: 0.25,
    interceptions_per90: 0.25,
    prog_passes_per90: 0.20,
    passes_final_third_per90: 0.15,
    pressures_per90: 0.10,
    errors_per90: -0.20,
  }
};

/**
 * CENTRAL MIDFIELDER (CM / No. 8)
 * 
 * Box-to-box midfielder:
 * 1. Progressive passing
 * 2. Chance creation
 * 3. Ball carrying
 * 4. Defensive contribution
 */
export const CM_WEIGHTS: RoleWeights = {
  id: "cm",
  label: "Central Midfielder",
  position: "CM",
  baseW: {
    prog_passes_per90: 0.25,
    key_passes_per90: 0.20,
    prog_carries_per90: 0.20,
    tackles_per90: 0.15,
    passes_final_third_per90: 0.15,
    pressures_per90: 0.05,
  }
};

/**
 * ATTACKING MIDFIELDER (CAM / No. 10)
 * 
 * Creative hub:
 * 1. Chance creation (key passes, passes into box)
 * 2. Progressive carries
 * 3. Goal threat
 * 4. Progressive passing
 */
export const CAM_WEIGHTS: RoleWeights = {
  id: "cam",
  label: "Attacking Midfielder",
  position: "CAM",
  baseW: {
    key_passes_per90: 0.30,
    prog_carries_per90: 0.20,
    passes_pen_area_per90: 0.20,
    shots_per90: 0.15,
    prog_passes_per90: 0.10,
    takeons_att_per90: 0.05,
  }
};

/**
 * LEFT WINGER (LW)
 * 
 * Wide attacking threat:
 * 1. Dribbling (takeons)
 * 2. Chance creation
 * 3. Crossing
 * 4. Goal threat
 */
export const LW_WEIGHTS: RoleWeights = {
  id: "lw",
  label: "Left Winger",
  position: "LW",
  side: 'L',
  baseW: {
    takeons_att_per90: 0.25,
    key_passes_per90: 0.20,
    crosses_per90: 0.20,
    shots_per90: 0.15,
    prog_carries_per90: 0.15,
    pressures_att_3rd_per90: 0.05,
  }
};

/**
 * RIGHT WINGER (RW)
 * 
 * Mirror of LW
 */
export const RW_WEIGHTS: RoleWeights = {
  id: "rw",
  label: "Right Winger",
  position: "RW",
  side: 'R',
  baseW: {
    takeons_att_per90: 0.25,
    key_passes_per90: 0.20,
    crosses_per90: 0.20,
    shots_per90: 0.15,
    prog_carries_per90: 0.15,
    pressures_att_3rd_per90: 0.05,
  }
};

/**
 * CENTER FORWARD / STRIKER (CF / ST / No. 9)
 * 
 * Primary goal scorer:
 * 1. Goals (most important)
 * 2. Shot quality (shots on target)
 * 3. Shot volume
 * 4. Penalty box presence
 * 5. Hold-up play (key passes)
 * 6. Pressing
 */
export const CF_WEIGHTS: RoleWeights = {
  id: "cf",
  label: "Center Forward",
  position: "CF",
  baseW: {
    goals_per90: 0.40,
    shots_on_target_per90: 0.25,
    shots_per90: 0.15,
    touches_att_pen_per90: 0.10,
    key_passes_per90: 0.05,
    pressures_att_3rd_per90: 0.05,
  }
};

/**
 * STRIKER (Alternative to CF)
 * 
 * Slightly different emphasis - more poaching, less hold-up
 */
export const ST_WEIGHTS: RoleWeights = {
  id: "st",
  label: "Striker",
  position: "ST",
  baseW: {
    goals_per90: 0.45,
    shots_on_target_per90: 0.30,
    shots_per90: 0.15,
    touches_att_pen_per90: 0.10,
  }
};

// ============================================================================
// Role Weight Lookup
// ============================================================================

/**
 * Map of all defined role weights
 */
const ROLE_WEIGHTS_MAP: Record<string, RoleWeights> = {
  gk: GK_WEIGHTS,
  cb: CB_WEIGHTS,
  lcb: CB_WEIGHTS,  // Left center-back uses CB weights
  rcb: CB_WEIGHTS,  // Right center-back uses CB weights
  lb: LB_WEIGHTS,
  rb: RB_WEIGHTS,
  lwb: LWB_WEIGHTS,
  rwb: RWB_WEIGHTS,
  cdm: CDM_WEIGHTS,
  cm: CM_WEIGHTS,
  lcm: CM_WEIGHTS,  // Left CM uses CM weights
  rcm: CM_WEIGHTS,  // Right CM uses CM weights
  lm: CM_WEIGHTS,   // Left Midfielder uses CM weights
  rm: CM_WEIGHTS,   // Right Midfielder uses CM weights
  cam: CAM_WEIGHTS,
  lw: LW_WEIGHTS,
  rw: RW_WEIGHTS,
  cf: CF_WEIGHTS,
  st: ST_WEIGHTS,
};

/**
 * Get role weights by role ID
 * 
 * Handles common variations and aliases:
 * - "6" → CDM
 * - "8" → CM
 * - "10" → CAM
 * - "9" → CF
 * 
 * @param roleId - Role identifier (can be lowercase or mixed case)
 * @param formation - Formation string (for context, not currently used)
 * @returns Role weights or null if not found
 */
export function getRoleWeights(roleId: string, formation?: string): RoleWeights | null {
  const normalizedId = roleId.toLowerCase().trim();
  
  // Direct lookup
  if (ROLE_WEIGHTS_MAP[normalizedId]) {
    return { ...ROLE_WEIGHTS_MAP[normalizedId] };
  }
  
  // Number-based positions (common shorthand)
  if (normalizedId === '6') return { ...CDM_WEIGHTS };
  if (normalizedId === '8') return { ...CM_WEIGHTS };
  if (normalizedId === '10') return { ...CAM_WEIGHTS };
  if (normalizedId === '9') return { ...CF_WEIGHTS };
  
  // Partial matches (contains)
  if (normalizedId.includes('gk')) return { ...GK_WEIGHTS };
  if (normalizedId.includes('cb')) return { ...CB_WEIGHTS };
  if (normalizedId.includes('lb')) return { ...LB_WEIGHTS };
  if (normalizedId.includes('rb')) return { ...RB_WEIGHTS };
  if (normalizedId.includes('lwb')) return { ...LWB_WEIGHTS };
  if (normalizedId.includes('rwb')) return { ...RWB_WEIGHTS };
  if (normalizedId.includes('cdm') || normalizedId.includes('dm')) return { ...CDM_WEIGHTS };
  if (normalizedId.includes('cam') || normalizedId.includes('am')) return { ...CAM_WEIGHTS };
  if (normalizedId.includes('cm') || normalizedId.includes('lcm') || normalizedId.includes('rcm')) {
    return { ...CM_WEIGHTS };
  }
  if (normalizedId.includes('lw')) return { ...LW_WEIGHTS };
  if (normalizedId.includes('rw')) return { ...RW_WEIGHTS };
  if (normalizedId.includes('cf')) return { ...CF_WEIGHTS };
  if (normalizedId.includes('st')) return { ...ST_WEIGHTS };
  
  // Not found
  console.warn(`No role weights found for roleId: ${roleId}`);
  return null;
}

/**
 * Get all role weights for a formation
 * 
 * Takes a list of roles from a tactic and returns a map of role weights.
 * 
 * @param roles - Array of role objects from tactic
 * @param formation - Formation string (e.g., "4-3-3")
 * @returns Map of roleId → RoleWeights
 */
export function getFormationRoleWeights(
  roles: Array<{ id: string; position: string; label: string }>,
  formation: string
): Map<string, RoleWeights> {
  const weights = new Map<string, RoleWeights>();
  
  // Map of role aliases - if tactic has one, also add the other
  const roleAliases: Record<string, string[]> = {
    'cf': ['st'],
    'st': ['cf'],
    'lw': ['lm'],
    'rw': ['rm'],
    'lm': ['lw'],
    'rm': ['rw'],
  };
  
  for (const role of roles) {
    let weight = getRoleWeights(role.id, formation);
    
    // If not found by ID, try by position (e.g., if role.id is "fw" but position is "CF")
    if (!weight && role.position) {
      // Normalize position to role ID format
      const positionNormalized = role.position.toUpperCase();
      if (positionNormalized === 'FW' || positionNormalized === 'F') {
        // Try CF or ST
        weight = getRoleWeights('cf', formation) || getRoleWeights('st', formation);
      } else {
        // Try position as role ID
        weight = getRoleWeights(role.position.toLowerCase(), formation);
      }
    }
    
    if (weight) {
      // Use the actual role ID and label from the tactic
      weights.set(role.id, {
        ...weight,
        id: role.id,     // Preserve actual role ID
        label: role.label, // Preserve actual label
        position: role.position || weight.position, // Use tactic position if available
      });
      
      // Also add aliases (e.g., if tactic has 'st', also add 'cf' to the map)
      const aliases = roleAliases[role.id.toLowerCase()] || [];
      for (const alias of aliases) {
        if (!weights.has(alias)) {
          weights.set(alias, {
            ...weight,
            id: alias,
            label: role.label, // Use same label
            position: role.position || weight.position,
          });
          console.log(`[getFormationRoleWeights] Added alias: ${role.id} → ${alias}`);
        }
      }
    } else {
      console.warn(`Could not find weights for role ${role.id} (position: ${role.position}) in formation ${formation}`);
    }
  }
  
  return weights;
}

// ============================================================================
// Role Weight Statistics
// ============================================================================

/**
 * Get list of all supported positions
 */
export function getSupportedPositions(): string[] {
  return Object.keys(ROLE_WEIGHTS_MAP);
}

/**
 * Validate if a position has defined weights
 */
export function hasRoleWeights(roleId: string): boolean {
  return getRoleWeights(roleId) !== null;
}

/**
 * Get stat importance for a specific role
 * Useful for explaining why a player fits (or doesn't fit) a role
 */
export function getStatImportance(roleId: string, statName: string): number {
  const weights = getRoleWeights(roleId);
  if (!weights) return 0;
  return weights.baseW[statName] ?? 0;
}

// ============================================================================
// Export All Weights (for testing/debugging)
// ============================================================================

export const ALL_ROLE_WEIGHTS = {
  GK_WEIGHTS,
  CB_WEIGHTS,
  LB_WEIGHTS,
  RB_WEIGHTS,
  LWB_WEIGHTS,
  RWB_WEIGHTS,
  CDM_WEIGHTS,
  CM_WEIGHTS,
  CAM_WEIGHTS,
  LW_WEIGHTS,
  RW_WEIGHTS,
  CF_WEIGHTS,
  ST_WEIGHTS,
};

