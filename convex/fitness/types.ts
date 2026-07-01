/**
 * Fitness/Fit Calculation Types
 * 
 * Types for calculating how well players fit tactical roles.
 */

/**
 * Role expectation - what vibes does this role need?
 */
export interface RoleExpectation {
  roleId: string; // Matches role.id in tactics
  
  // Expected vibe scores (0-1)
  expectedVibes: {
    tagId: string;
    importance: number; // 0-1, how critical this vibe is
    minScore?: number; // Minimum acceptable score
    idealScore?: number; // Ideal score (for bonuses)
  }[];
  
  // Position-specific modifiers
  primaryPositions: string[]; // ["CF", "ST"]
  secondaryPositions?: string[]; // ["CAM"] - can play but not ideal
}

/**
 * Player-Role fit result
 */
export interface RoleFitResult {
  playerId: string;
  profileId: string;
  roleId: string;
  
  // Overall fit score (0-1)
  overallFit: number;
  
  // Breakdown by vibe tag
  vibeBreakdown: {
    tagId: string;
    tagName: string;
    playerScore: number;
    expectedScore: number;
    importance: number;
    contribution: number; // How much this vibe contributes to overall
  }[];
  
  // Position compatibility
  positionFit: number; // 1.0 = primary, 0.7 = secondary, 0.3 = can play
  
  // Confidence (based on data availability)
  confidence: number;
}

/**
 * Tactic-wide fit assessment
 */
export interface TacticFitResult {
  tacticId: string;
  playerId: string;
  profileId: string;
  
  // Fit by role
  roleFits: RoleFitResult[];
  
  // Best role for this player
  bestRole: {
    roleId: string;
    fit: number;
  };
  
  // Tactical style alignment
  styleAlignment: {
    press: number; // How well suited for pressing intensity
    directness: number; // Suits direct vs possession play
    width: number; // Suits wide vs narrow play
    overall: number; // Overall tactical fit
  };
}

/**
 * Player synergy (chemistry between two players)
 */
export interface PlayerSynergy {
  player1Id: string;
  player2Id: string;
  role1Id: string;
  role2Id: string;
  
  // Synergy score (-1 to +1)
  // Positive = complementary, Negative = conflicting
  synergyScore: number;
  
  // Why do they work well (or not)?
  factors: {
    factor: string; // e.g., "crossing_finishing", "press_coordination"
    contribution: number; // -1 to +1
    explanation: string;
  }[];
  
  // Type of synergy
  type: "passing" | "pressing" | "positioning" | "offensive" | "defensive";
}

/**
 * Canvas fit analysis (entire team)
 */
export interface CanvasFitAnalysis {
  canvasId: string;
  tacticId: string;
  
  // Overall team fit
  overallFit: number; // 0-1
  
  // Fit by position
  positionFits: {
    roleId: string;
    playerId?: string;
    fit: number;
    alternatives?: { // Suggested better fits
      playerId: string;
      fit: number;
    }[];
  }[];
  
  // Team synergies
  synergies: PlayerSynergy[];
  
  // Weaknesses
  weaknesses: {
    roleId: string;
    issue: string; // "poor_fit", "missing_player", "low_synergy"
    severity: number; // 0-1
    suggestion?: string;
  }[];
  
  // Strengths
  strengths: {
    area: string; // "pressing", "build_up", "aerial"
    score: number;
    players: string[]; // Player IDs contributing
  }[];
}

/**
 * Tactical requirement from sliders
 */
export interface TacticalRequirement {
  sliderId: "press" | "directness" | "width" | "restDefenseRisk";
  value: number; // 0-1
  
  // What vibes does this slider value require?
  requiredVibes: {
    tagId: string;
    minScore: number;
    positions?: string[]; // If only certain positions need this
  }[];
}

