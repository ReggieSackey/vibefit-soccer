/**
 * Role Definitions with Expected Vibes
 * 
 * Defines what vibe profile each tactical role expects.
 */

import type { RoleExpectation, TacticalRequirement } from "./types";

/**
 * Amorim 3-4-3 Role Expectations
 */
export const AMORIM_ROLE_EXPECTATIONS: Record<string, RoleExpectation> = {
  // ====================================
  // BACK THREE
  // ====================================
  lcb: {
    roleId: "lcb",
    primaryPositions: ["CB"],
    secondaryPositions: ["LCB"],
    expectedVibes: [
      { tagId: "good_in_air", importance: 0.25, minScore: 0.5 },
      { tagId: "defensive_awareness", importance: 0.25, minScore: 0.5 },
      { tagId: "progressive_passer", importance: 0.20, idealScore: 0.6 },
      { tagId: "ball_retention", importance: 0.15 },
      { tagId: "physical_presence", importance: 0.15 },
    ],
  },
  
  cb: {
    roleId: "cb",
    primaryPositions: ["CB"],
    expectedVibes: [
      { tagId: "good_in_air", importance: 0.30, minScore: 0.6 },
      { tagId: "defensive_awareness", importance: 0.30, minScore: 0.6 },
      { tagId: "physical_presence", importance: 0.20, minScore: 0.5 },
      { tagId: "ball_retention", importance: 0.10 },
      { tagId: "progressive_passer", importance: 0.10 },
    ],
  },
  
  rcb: {
    roleId: "rcb",
    primaryPositions: ["CB"],
    secondaryPositions: ["RCB"],
    expectedVibes: [
      { tagId: "good_in_air", importance: 0.25, minScore: 0.5 },
      { tagId: "defensive_awareness", importance: 0.25, minScore: 0.5 },
      { tagId: "progressive_passer", importance: 0.20, idealScore: 0.6 },
      { tagId: "ball_retention", importance: 0.15 },
      { tagId: "physical_presence", importance: 0.15 },
    ],
  },
  
  // ====================================
  // WING-BACKS (Key to Amorim system!)
  // ====================================
  lwb: {
    roleId: "lwb",
    primaryPositions: ["LWB", "LB"],
    secondaryPositions: ["LM", "LW"],
    expectedVibes: [
      { tagId: "pacy", importance: 0.25, minScore: 0.6, idealScore: 0.75 },
      { tagId: "high_work_rate", importance: 0.25, minScore: 0.6 },
      { tagId: "chance_creator", importance: 0.20, minScore: 0.5 },
      { tagId: "progressive_passer", importance: 0.15 },
      { tagId: "ball_winner", importance: 0.15 },
    ],
  },
  
  rwb: {
    roleId: "rwb",
    primaryPositions: ["RWB", "RB"],
    secondaryPositions: ["RM", "RW"],
    expectedVibes: [
      { tagId: "pacy", importance: 0.25, minScore: 0.6, idealScore: 0.75 },
      { tagId: "high_work_rate", importance: 0.25, minScore: 0.6 },
      { tagId: "chance_creator", importance: 0.20, minScore: 0.5 },
      { tagId: "progressive_passer", importance: 0.15 },
      { tagId: "ball_winner", importance: 0.15 },
    ],
  },
  
  // ====================================
  // CENTRAL MIDFIELD PAIR
  // ====================================
  lcm: {
    roleId: "lcm",
    primaryPositions: ["CM", "CDM"],
    secondaryPositions: ["CAM"],
    expectedVibes: [
      { tagId: "progressive_passer", importance: 0.25, minScore: 0.6 },
      { tagId: "press_resistant", importance: 0.20, minScore: 0.5 },
      { tagId: "ball_winner", importance: 0.20, minScore: 0.5 },
      { tagId: "high_work_rate", importance: 0.20, idealScore: 0.6 },
      { tagId: "ball_retention", importance: 0.15 },
    ],
  },
  
  rcm: {
    roleId: "rcm",
    primaryPositions: ["CM", "CDM"],
    secondaryPositions: ["CAM"],
    expectedVibes: [
      { tagId: "progressive_passer", importance: 0.25, minScore: 0.6 },
      { tagId: "ball_winner", importance: 0.20, minScore: 0.5 },
      { tagId: "high_work_rate", importance: 0.20, minScore: 0.5 },
      { tagId: "press_resistant", importance: 0.20, idealScore: 0.6 },
      { tagId: "defensive_awareness", importance: 0.15 },
    ],
  },
  
  // ====================================
  // FRONT THREE
  // ====================================
  lw: {
    roleId: "lw",
    primaryPositions: ["LW"],
    secondaryPositions: ["LM", "CF"],
    expectedVibes: [
      { tagId: "dribbler", importance: 0.25, minScore: 0.6 },
      { tagId: "pacy", importance: 0.25, minScore: 0.55 },
      { tagId: "chance_creator", importance: 0.20, idealScore: 0.6 },
      { tagId: "ruthless_finisher", importance: 0.20, minScore: 0.4 },
      { tagId: "aggressive_presser", importance: 0.10 },
    ],
  },
  
  cf: {
    roleId: "cf",
    primaryPositions: ["CF", "ST"],
    expectedVibes: [
      { tagId: "ruthless_finisher", importance: 0.30, minScore: 0.6, idealScore: 0.75 },
      { tagId: "good_in_air", importance: 0.25, minScore: 0.55, idealScore: 0.7 },
      { tagId: "physical_presence", importance: 0.20, minScore: 0.5 },
      { tagId: "aggressive_presser", importance: 0.15, idealScore: 0.6 },
      { tagId: "chance_creator", importance: 0.10 }, // Hold-up/link play
    ],
  },
  
  rw: {
    roleId: "rw",
    primaryPositions: ["RW"],
    secondaryPositions: ["RM", "CF"],
    expectedVibes: [
      { tagId: "dribbler", importance: 0.25, minScore: 0.6 },
      { tagId: "pacy", importance: 0.25, minScore: 0.55 },
      { tagId: "chance_creator", importance: 0.20, idealScore: 0.6 },
      { tagId: "ruthless_finisher", importance: 0.20, minScore: 0.4 },
      { tagId: "aggressive_presser", importance: 0.10 },
    ],
  },
};

/**
 * Tactical slider requirements
 * Maps tactical slider values to vibe requirements
 */
export const TACTICAL_REQUIREMENTS: TacticalRequirement[] = [
  {
    sliderId: "press",
    value: 0.7, // High press (Amorim's 0.72)
    requiredVibes: [
      { tagId: "aggressive_presser", minScore: 0.5, positions: ["CF", "LW", "RW", "CM"] },
      { tagId: "high_work_rate", minScore: 0.55, positions: ["LWB", "RWB", "CM"] },
    ],
  },
  
  {
    sliderId: "directness",
    value: 0.65, // Fairly direct (Amorim's 0.65)
    requiredVibes: [
      { tagId: "pacy", minScore: 0.5, positions: ["CF", "LW", "RW", "LWB", "RWB"] },
      { tagId: "physical_presence", minScore: 0.5, positions: ["CF"] },
      { tagId: "progressive_passer", minScore: 0.5, positions: ["CM", "CB"] },
    ],
  },
  
  {
    sliderId: "width",
    value: 0.7, // Wide play (Amorim's 0.70)
    requiredVibes: [
      { tagId: "chance_creator", minScore: 0.5, positions: ["LWB", "RWB", "LW", "RW"] },
      { tagId: "pacy", minScore: 0.6, positions: ["LWB", "RWB"] },
      { tagId: "good_in_air", minScore: 0.6, positions: ["CF"] }, // To receive crosses
    ],
  },
  
  {
    sliderId: "restDefenseRisk",
    value: 0.6, // Moderate risk (Amorim's 0.60)
    requiredVibes: [
      { tagId: "defensive_awareness", minScore: 0.55, positions: ["CB", "CM"] },
      { tagId: "ball_winner", minScore: 0.5, positions: ["CM"] },
      { tagId: "high_work_rate", minScore: 0.5, positions: ["LWB", "RWB", "CM"] },
    ],
  },
];

/**
 * Get role expectation by role ID
 */
export function getRoleExpectation(roleId: string): RoleExpectation | undefined {
  return AMORIM_ROLE_EXPECTATIONS[roleId];
}

/**
 * Get tactical requirements for a set of sliders
 */
export function getTacticalRequirements(sliders: {
  press: number;
  directness: number;
  width: number;
  restDefenseRisk: number;
}): TacticalRequirement[] {
  // For now, return static Amorim requirements
  // In future, could interpolate based on actual slider values
  return TACTICAL_REQUIREMENTS;
}

/**
 * Check if a position matches role's accepted positions
 */
export function isPositionCompatible(
  playerPosition: string,
  roleExpectation: RoleExpectation
): { compatible: boolean; fit: number } {
  if (roleExpectation.primaryPositions.includes(playerPosition)) {
    return { compatible: true, fit: 1.0 };
  }
  
  if (roleExpectation.secondaryPositions?.includes(playerPosition)) {
    return { compatible: true, fit: 0.7 };
  }
  
  // Check if similar position (e.g., ST for CF)
  const similarPositions: Record<string, string[]> = {
    CF: ["ST"],
    ST: ["CF"],
    LW: ["LWB", "LM"],
    RW: ["RWB", "RM"],
    CAM: ["CM"],
    CDM: ["CM"],
  };
  
  const similar = similarPositions[playerPosition] || [];
  for (const simPos of similar) {
    if (roleExpectation.primaryPositions.includes(simPos)) {
      return { compatible: true, fit: 0.5 };
    }
    if (roleExpectation.secondaryPositions?.includes(simPos)) {
      return { compatible: true, fit: 0.4 };
    }
  }
  
  return { compatible: false, fit: 0.2 }; // Can technically play, but not suited
}

