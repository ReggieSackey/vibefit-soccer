/**
 * Enhanced Synergy System
 * 
 * Moves beyond simple passing complementarity to multi-dimensional synergy:
 * 1. Passing networks: Progressive passer + ball carrier
 * 2. Defensive partnerships: CB pairs, CDM-CB relationships
 * 3. Wide combinations: Fullback + winger synergy
 * 4. Pressing coordination: High press players working together
 * 5. Creative partnerships: CAM + striker link-up
 * 
 * Key Features:
 * - Role-pair specific calculations
 * - Multiple synergy types
 * - Formation-aware relationships
 * - Detailed breakdowns
 */

import type { Player, Role } from './fitCalculatorPer90';
import { getStatValue } from './statMapper';

// ============================================================================
// Types
// ============================================================================

export interface SynergyResult {
  synergyScore: number;          // -1 to +1 (negative = conflict, positive = complement)
  type: SynergyType;
  factors: Array<{
    factor: string;
    contribution: number;         // -1 to +1
    explanation: string;
  }>;
  breakdown: {
    passing: number;
    defensive: number;
    attacking: number;
    pressing: number;
    positioning: number;
  };
}

export type SynergyType = 
  | 'passing' 
  | 'defensive' 
  | 'attacking' 
  | 'pressing' 
  | 'positioning'
  | 'creative'
  | 'balanced'
  | 'conflicting';

export interface RolePair {
  role1: string;
  role2: string;
  relationship: 'adjacent' | 'partnership' | 'distant' | 'opposite';
}

// ============================================================================
// Main Synergy Calculation
// ============================================================================

/**
 * Calculate multi-dimensional synergy between two players
 */
export function calculateEnhancedSynergy(
  player1: Player,
  player2: Player,
  role1: Role,
  role2: Role,
  formation: string
): SynergyResult {
  const rolePair = getRolePair(role1.id, role2.id, formation);
  
  // Calculate different synergy dimensions
  const passing = calculatePassingSynergy(player1, player2, rolePair);
  const defensive = calculateDefensiveSynergy(player1, player2, rolePair);
  const attacking = calculateAttackingSynergy(player1, player2, rolePair);
  const pressing = calculatePressingSynergy(player1, player2, rolePair);
  const positioning = calculatePositioningSynergy(player1, player2, rolePair);
  
  // Determine synergy type based on role pair
  const type = determineSynergyType(rolePair, { passing, defensive, attacking, pressing, positioning });
  
  // Weighted combination based on role pair
  const weights = getSynergyWeights(rolePair);
  const synergyScore = (
    passing * weights.passing +
    defensive * weights.defensive +
    attacking * weights.attacking +
    pressing * weights.pressing +
    positioning * weights.positioning
  );
  
  // Build factors explanation
  const factors = buildSynergyFactors(
    player1, player2, rolePair,
    { passing, defensive, attacking, pressing, positioning }
  );
  
  return {
    synergyScore: Math.max(-1, Math.min(1, synergyScore)),
    type,
    factors,
    breakdown: {
      passing,
      defensive,
      attacking,
      pressing,
      positioning,
    },
  };
}

/**
 * Calculate role-pair specific synergy
 */
export function calculateRolePairSynergy(
  player1: Player,
  player2: Player,
  rolePair: RolePair
): number {
  const result = calculateEnhancedSynergy(
    player1, player2,
    { id: rolePair.role1 } as Role,
    { id: rolePair.role2 } as Role,
    '4-3-3' // Default formation
  );
  return result.synergyScore;
}

// ============================================================================
// Synergy Dimension Calculations
// ============================================================================

/**
 * Passing network synergy
 * Progressive passer complements ball carrier
 */
function calculatePassingSynergy(
  player1: Player,
  player2: Player,
  rolePair: RolePair
): number {
  const p1ProgPasses = getStatValue(player1, 'prog_passes_per90');
  const p1KeyPasses = getStatValue(player1, 'key_passes_per90');
  const p1Passing = p1ProgPasses * 0.6 + p1KeyPasses * 0.4;
  
  const p2ProgCarries = getStatValue(player2, 'prog_carries_per90');
  const p2TouchesAtt = getStatValue(player2, 'touches_att_3rd_per90');
  const p2Movement = p2ProgCarries * 0.5 + p2TouchesAtt * 0.5;
  
  // Synergy: passer can find mover
  const synergy = Math.tanh((p1Passing * p2Movement) / 25);
  
  // Reverse: player2 can pass to player1
  const p2Passing = getStatValue(player2, 'prog_passes_per90') * 0.6 + 
                    getStatValue(player2, 'key_passes_per90') * 0.4;
  const p1Movement = getStatValue(player1, 'prog_carries_per90') * 0.5 + 
                     getStatValue(player1, 'touches_att_3rd_per90') * 0.5;
  const reverseSynergy = Math.tanh((p2Passing * p1Movement) / 25);
  
  return (synergy + reverseSynergy) / 2;
}

/**
 * Defensive partnership synergy
 * CB pairs, CDM-CB relationships
 */
function calculateDefensiveSynergy(
  player1: Player,
  player2: Player,
  rolePair: RolePair
): number {
  // Only relevant for defensive role pairs
  const isDefensivePair = isDefensiveRolePair(rolePair);
  if (!isDefensivePair) return 0.5; // Neutral for non-defensive pairs
  
  const p1Tackles = getStatValue(player1, 'tackles_per90');
  const p1Interceptions = getStatValue(player1, 'interceptions_per90');
  const p1Defensive = p1Tackles * 0.5 + p1Interceptions * 0.5;
  
  const p2Tackles = getStatValue(player2, 'tackles_per90');
  const p2Interceptions = getStatValue(player2, 'interceptions_per90');
  const p2Defensive = p2Tackles * 0.5 + p2Interceptions * 0.5;
  
  // Complementary defensive styles: one aggressive (tackles), one positional (interceptions)
  const p1Style = p1Tackles / (p1Tackles + p1Interceptions + 0.1); // 0 = interceptor, 1 = tackler
  const p2Style = p2Tackles / (p2Tackles + p2Interceptions + 0.1);
  
  // Different styles complement each other
  const styleComplement = 1 - Math.abs(p1Style - p2Style);
  
  // Both need to be good defensively
  const bothGood = Math.min(p1Defensive / 3, p2Defensive / 3); // Normalize to 0-1
  
  return (styleComplement * 0.6 + bothGood * 0.4);
}

/**
 * Attacking synergy
 * Wide combinations, creative partnerships
 */
function calculateAttackingSynergy(
  player1: Player,
  player2: Player,
  rolePair: RolePair
): number {
  // Wide combinations: fullback + winger
  if (isWideCombination(rolePair)) {
    const p1Crosses = getStatValue(player1, 'crosses_per90');
    const p1KeyPasses = getStatValue(player1, 'key_passes_per90');
    const p1Creativity = p1Crosses * 0.4 + p1KeyPasses * 0.6;
    
    const p2TouchesPen = getStatValue(player2, 'touches_att_pen_per90');
    const p2Goals = getStatValue(player2, 'goals_per90');
    const p2Finishing = p2TouchesPen * 0.5 + p2Goals * 0.5;
    
    // Creator + finisher
    return Math.tanh((p1Creativity * p2Finishing) / 10);
  }
  
  // Creative partnerships: CAM + striker
  if (isCreativePartnership(rolePair)) {
    const p1KeyPasses = getStatValue(player1, 'key_passes_per90');
    const p1ProgCarries = getStatValue(player1, 'prog_carries_per90');
    const p1Creativity = p1KeyPasses * 0.6 + p1ProgCarries * 0.4;
    
    const p2TouchesPen = getStatValue(player2, 'touches_att_pen_per90');
    const p2Goals = getStatValue(player2, 'goals_per90');
    const p2Finishing = p2TouchesPen * 0.4 + p2Goals * 0.6;
    
    // Creative player + finisher
    return Math.tanh((p1Creativity * p2Finishing) / 8);
  }
  
  return 0.5; // Neutral for other pairs
}

/**
 * Pressing coordination
 * High press players working together
 */
function calculatePressingSynergy(
  player1: Player,
  player2: Player,
  rolePair: RolePair
): number {
  const p1Press = getStatValue(player1, 'pressures_att_3rd_per90');
  const p1PressSuccess = getStatValue(player1, 'pressures_success_per90');
  const p1Pressing = p1Press * 0.7 + p1PressSuccess * 0.3;
  
  const p2Press = getStatValue(player2, 'pressures_att_3rd_per90');
  const p2PressSuccess = getStatValue(player2, 'pressures_success_per90');
  const p2Pressing = p2Press * 0.7 + p2PressSuccess * 0.3;
  
  // Both need to press well for coordination
  const bothPress = Math.min(p1Pressing / 3, p2Pressing / 3);
  
  // Similar press intensity = better coordination
  const pressSimilarity = 1 - Math.abs(p1Pressing - p2Pressing) / 5;
  
  return (bothPress * 0.6 + pressSimilarity * 0.4);
}

/**
 * Positioning synergy
 * Players who occupy complementary spaces
 */
function calculatePositioningSynergy(
  player1: Player,
  player2: Player,
  rolePair: RolePair
): number {
  // For adjacent roles, check if they complement each other's positioning
  if (rolePair.relationship === 'adjacent' || rolePair.relationship === 'partnership') {
    // One player drops deep, one pushes forward
    const p1TouchesDef = getStatValue(player1, 'touches_def_3rd_per90');
    const p1TouchesAtt = getStatValue(player1, 'touches_att_3rd_per90');
    const p1Position = p1TouchesDef / (p1TouchesDef + p1TouchesAtt + 0.1); // 0 = forward, 1 = deep
    
    const p2TouchesDef = getStatValue(player2, 'touches_def_3rd_per90');
    const p2TouchesAtt = getStatValue(player2, 'touches_att_3rd_per90');
    const p2Position = p2TouchesDef / (p2TouchesDef + p2TouchesAtt + 0.1);
    
    // Different positions = complementarity
    const complementarity = 1 - Math.abs(p1Position - p2Position);
    
    return complementarity;
  }
  
  return 0.5; // Neutral for distant roles
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Get role pair information
 */
function getRolePair(role1Id: string, role2Id: string, formation: string): RolePair {
  const relationship = determineRelationship(role1Id, role2Id, formation);
  return {
    role1: role1Id,
    role2: role2Id,
    relationship,
  };
}

/**
 * Determine relationship between two roles
 */
function determineRelationship(
  role1Id: string,
  role2Id: string,
  formation: string
): 'adjacent' | 'partnership' | 'distant' | 'opposite' {
  const r1 = role1Id.toLowerCase();
  const r2 = role2Id.toLowerCase();
  
  // Defensive partnerships
  if ((r1.includes('cb') && r2.includes('cb')) ||
      (r1.includes('cb') && r2.includes('dm')) ||
      (r1.includes('dm') && r2.includes('cb'))) {
    return 'partnership';
  }
  
  // Wide combinations
  if ((r1.includes('wb') && r2.includes('w')) ||
      (r1.includes('w') && r2.includes('wb')) ||
      (r1.includes('b') && r2.includes('w'))) {
    return 'partnership';
  }
  
  // Creative partnerships
  if ((r1.includes('cam') && (r2.includes('cf') || r2.includes('st'))) ||
      ((r1.includes('cf') || r1.includes('st')) && r2.includes('cam'))) {
    return 'partnership';
  }
  
  // Adjacent roles (same line or close)
  if (areAdjacent(r1, r2)) {
    return 'adjacent';
  }
  
  // Opposite sides
  if ((r1.startsWith('l') && r2.startsWith('r')) ||
      (r1.startsWith('r') && r2.startsWith('l'))) {
    return 'opposite';
  }
  
  return 'distant';
}

/**
 * Check if two roles are adjacent
 */
function areAdjacent(role1: string, role2: string): boolean {
  // Same position type (both CBs, both CMs, etc.)
  if (role1.replace(/^[lr]/, '') === role2.replace(/^[lr]/, '')) {
    return true;
  }
  
  // Adjacent positions
  const adjacentPairs = [
    ['cb', 'dm'], ['dm', 'cm'], ['cm', 'cam'], ['cam', 'cf'],
    ['cb', 'b'], ['b', 'w'], ['w', 'cf'],
  ];
  
  for (const [a, b] of adjacentPairs) {
    if ((role1.includes(a) && role2.includes(b)) ||
        (role1.includes(b) && role2.includes(a))) {
      return true;
    }
  }
  
  return false;
}

/**
 * Check if role pair is defensive
 */
function isDefensiveRolePair(rolePair: RolePair): boolean {
  const r1 = rolePair.role1.toLowerCase();
  const r2 = rolePair.role2.toLowerCase();
  
  return (r1.includes('cb') || r1.includes('dm') || r1.includes('b')) &&
         (r2.includes('cb') || r2.includes('dm') || r2.includes('b'));
}

/**
 * Check if role pair is wide combination
 */
function isWideCombination(rolePair: RolePair): boolean {
  const r1 = rolePair.role1.toLowerCase();
  const r2 = rolePair.role2.toLowerCase();
  
  return ((r1.includes('wb') || r1.includes('b')) && r2.includes('w')) ||
         (r1.includes('w') && (r2.includes('wb') || r2.includes('b')));
}

/**
 * Check if role pair is creative partnership
 */
function isCreativePartnership(rolePair: RolePair): boolean {
  const r1 = rolePair.role1.toLowerCase();
  const r2 = rolePair.role2.toLowerCase();
  
  return (r1.includes('cam') && (r2.includes('cf') || r2.includes('st'))) ||
         ((r1.includes('cf') || r1.includes('st')) && r2.includes('cam'));
}

/**
 * Determine overall synergy type
 */
function determineSynergyType(
  rolePair: RolePair,
  breakdown: { passing: number; defensive: number; attacking: number; pressing: number; positioning: number }
): SynergyType {
  const scores = [
    { type: 'passing' as SynergyType, score: breakdown.passing },
    { type: 'defensive' as SynergyType, score: breakdown.defensive },
    { type: 'attacking' as SynergyType, score: breakdown.attacking },
    { type: 'pressing' as SynergyType, score: breakdown.pressing },
    { type: 'positioning' as SynergyType, score: breakdown.positioning },
  ];
  
  scores.sort((a, b) => b.score - a.score);
  
  const topScore = scores[0].score;
  const avgScore = scores.reduce((sum, s) => sum + s.score, 0) / scores.length;
  
  if (topScore < 0.3) return 'conflicting';
  if (topScore > 0.7 && avgScore > 0.6) return scores[0].type;
  if (avgScore > 0.5) return 'balanced';
  return 'conflicting';
}

/**
 * Get synergy weights based on role pair
 */
function getSynergyWeights(rolePair: RolePair): {
  passing: number;
  defensive: number;
  attacking: number;
  pressing: number;
  positioning: number;
} {
  if (isDefensiveRolePair(rolePair)) {
    return { passing: 0.2, defensive: 0.5, attacking: 0.1, pressing: 0.15, positioning: 0.05 };
  }
  
  if (isWideCombination(rolePair) || isCreativePartnership(rolePair)) {
    return { passing: 0.3, defensive: 0.1, attacking: 0.4, pressing: 0.1, positioning: 0.1 };
  }
  
  if (rolePair.relationship === 'adjacent') {
    return { passing: 0.4, defensive: 0.2, attacking: 0.2, pressing: 0.15, positioning: 0.05 };
  }
  
  // Default balanced weights
  return { passing: 0.3, defensive: 0.2, attacking: 0.2, pressing: 0.2, positioning: 0.1 };
}

/**
 * Build synergy factors explanation
 */
function buildSynergyFactors(
  player1: Player,
  player2: Player,
  rolePair: RolePair,
  breakdown: { passing: number; defensive: number; attacking: number; pressing: number; positioning: number }
): Array<{ factor: string; contribution: number; explanation: string }> {
  const factors: Array<{ factor: string; contribution: number; explanation: string }> = [];
  
  if (breakdown.passing > 0.6) {
    factors.push({
      factor: 'passing_network',
      contribution: breakdown.passing,
      explanation: `${player1.name} can find ${player2.name} with progressive passes`,
    });
  }
  
  if (breakdown.defensive > 0.6 && isDefensiveRolePair(rolePair)) {
    factors.push({
      factor: 'defensive_partnership',
      contribution: breakdown.defensive,
      explanation: 'Complementary defensive styles work well together',
    });
  }
  
  if (breakdown.attacking > 0.6) {
    if (isWideCombination(rolePair)) {
      factors.push({
        factor: 'wide_combination',
        contribution: breakdown.attacking,
        explanation: 'Wide player creates chances for attacker',
      });
    } else if (isCreativePartnership(rolePair)) {
      factors.push({
        factor: 'creative_partnership',
        contribution: breakdown.attacking,
        explanation: 'Creative player links with finisher',
      });
    }
  }
  
  if (breakdown.pressing > 0.6) {
    factors.push({
      factor: 'pressing_coordination',
      contribution: breakdown.pressing,
      explanation: 'Both players press effectively together',
    });
  }
  
  if (breakdown.positioning > 0.6) {
    factors.push({
      factor: 'positional_complement',
      contribution: breakdown.positioning,
      explanation: 'Players occupy complementary spaces',
    });
  }
  
  // Negative factors
  if (breakdown.passing < 0.3) {
    factors.push({
      factor: 'passing_mismatch',
      contribution: breakdown.passing - 0.5,
      explanation: 'Players struggle to link up',
    });
  }
  
  return factors;
}




