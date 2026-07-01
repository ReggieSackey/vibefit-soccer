/**
 * Fit Calculation Engine
 * 
 * Core algorithms for calculating player-role fit scores.
 */

import type { VibeScore } from "../vibes/types";
import type { 
  RoleExpectation, 
  RoleFitResult, 
  TacticFitResult,
  PlayerSynergy
} from "./types";
import { getRoleExpectation, isPositionCompatible, getTacticalRequirements } from "./roles";
import { getVibeTag } from "../vibes/lexicon";

/**
 * Calculate how well a player fits a specific role
 */
export function calculateRoleFit(
  playerId: string,
  profileId: string,
  playerVibeScores: VibeScore[],
  playerPosition: string,
  roleExpectation: RoleExpectation
): RoleFitResult {
  const vibeMap = new Map(playerVibeScores.map((v) => [v.tagId, v]));
  
  // 1. Position compatibility
  const positionCheck = isPositionCompatible(playerPosition, roleExpectation);
  if (!positionCheck.compatible) {
    // Very poor fit if position doesn't match at all
    return {
      playerId,
      profileId,
      roleId: roleExpectation.roleId,
      overallFit: 0.1,
      vibeBreakdown: [],
      positionFit: positionCheck.fit,
      confidence: 0.3,
    };
  }
  
  // 2. Calculate vibe alignment
  const vibeBreakdown = roleExpectation.expectedVibes.map((expected) => {
    const playerVibe = vibeMap.get(expected.tagId);
    const tag = getVibeTag(expected.tagId);
    
    if (!playerVibe || playerVibe.confidence < 0.3) {
      // Missing data - assume neutral
      return {
        tagId: expected.tagId,
        tagName: tag?.name || expected.tagId,
        playerScore: 0.5,
        expectedScore: expected.minScore || 0.5,
        importance: expected.importance,
        contribution: 0, // No contribution if no data
      };
    }
    
    const playerScore = playerVibe.score;
    const expectedScore = expected.idealScore || expected.minScore || 0.5;
    
    // Calculate how well player meets expectation
    let matchScore: number;
    
    if (expected.minScore && playerScore < expected.minScore) {
      // Below minimum - penalize
      const deficit = expected.minScore - playerScore;
      matchScore = Math.max(0, 1 - (deficit * 2)); // Heavy penalty for missing minimums
    } else if (expected.idealScore) {
      // Has ideal score - bonus for exceeding it
      if (playerScore >= expected.idealScore) {
        matchScore = 1 + (playerScore - expected.idealScore) * 0.5; // Bonus up to 1.5
      } else {
        matchScore = playerScore / expected.idealScore; // Scale to ideal
      }
    } else {
      // Just compare to expected (or use player score if no expectation)
      matchScore = Math.min(1.5, playerScore / Math.max(0.3, expectedScore));
    }
    
    // Weight by importance
    const contribution = matchScore * expected.importance * playerVibe.confidence;
    
    return {
      tagId: expected.tagId,
      tagName: tag?.name || expected.tagId,
      playerScore,
      expectedScore,
      importance: expected.importance,
      contribution: Math.min(contribution, expected.importance * 1.2), // Cap bonuses
    };
  });
  
  // 3. Calculate overall fit
  const totalContribution = vibeBreakdown.reduce((sum, v) => sum + v.contribution, 0);
  const totalImportance = roleExpectation.expectedVibes.reduce((sum, v) => sum + v.importance, 0);
  
  const vibeFit = totalContribution / totalImportance;
  
  // 4. Combine with position fit
  // Position is important but not everything
  const overallFit = (vibeFit * 0.75) + (positionCheck.fit * 0.25);
  
  // 5. Confidence based on data availability
  const avgConfidence = playerVibeScores
    .filter((v) => roleExpectation.expectedVibes.some((e) => e.tagId === v.tagId))
    .reduce((sum, v) => sum + v.confidence, 0) / roleExpectation.expectedVibes.length;
  
  return {
    playerId,
    profileId,
    roleId: roleExpectation.roleId,
    overallFit: Math.min(1, Math.max(0, overallFit)),
    vibeBreakdown,
    positionFit: positionCheck.fit,
    confidence: avgConfidence || 0.5,
  };
}

/**
 * Calculate how well a player fits an entire tactic
 * Returns fit for all roles
 */
export function calculateTacticFit(
  playerId: string,
  profileId: string,
  playerVibeScores: VibeScore[],
  playerPosition: string,
  tacticSliders: {
    press: number;
    directness: number;
    width: number;
    restDefenseRisk: number;
  },
  roleIds: string[]
): TacticFitResult {
  // Calculate fit for each role
  const roleFits: RoleFitResult[] = [];
  
  for (const roleId of roleIds) {
    const roleExpectation = getRoleExpectation(roleId);
    if (!roleExpectation) continue;
    
    const fit = calculateRoleFit(
      playerId,
      profileId,
      playerVibeScores,
      playerPosition,
      roleExpectation
    );
    
    roleFits.push(fit);
  }
  
  // Find best role
  const sortedFits = [...roleFits].sort((a, b) => b.overallFit - a.overallFit);
  const bestRole = sortedFits[0]
    ? { roleId: sortedFits[0].roleId, fit: sortedFits[0].overallFit }
    : { roleId: "", fit: 0 };
  
  // Calculate tactical style alignment
  const vibeMap = new Map(playerVibeScores.map((v) => [v.tagId, v]));
  const requirements = getTacticalRequirements(tacticSliders);
  
  const styleAlignment = {
    press: calculateSliderFit(requirements[0], vibeMap, playerPosition),
    directness: calculateSliderFit(requirements[1], vibeMap, playerPosition),
    width: calculateSliderFit(requirements[2], vibeMap, playerPosition),
    overall: 0,
  };
  
  styleAlignment.overall = (
    styleAlignment.press + 
    styleAlignment.directness + 
    styleAlignment.width
  ) / 3;
  
  return {
    tacticId: "", // Filled in by caller
    playerId,
    profileId,
    roleFits,
    bestRole,
    styleAlignment,
  };
}

/**
 * Helper: Calculate fit for a specific tactical slider requirement
 */
function calculateSliderFit(
  requirement: { 
    requiredVibes: { tagId: string; minScore: number; positions?: string[] }[] 
  },
  vibeMap: Map<string, VibeScore>,
  playerPosition: string
): number {
  let totalFit = 0;
  let count = 0;
  
  for (const req of requirement.requiredVibes) {
    // Check if this requirement applies to player's position
    if (req.positions && !req.positions.includes(playerPosition)) {
      continue;
    }
    
    const playerVibe = vibeMap.get(req.tagId);
    if (!playerVibe || playerVibe.confidence < 0.3) {
      totalFit += 0.5; // Assume neutral if no data
      count++;
      continue;
    }
    
    // How well does player meet minimum?
    if (playerVibe.score >= req.minScore) {
      totalFit += 1.0; // Meets requirement
    } else {
      const deficit = req.minScore - playerVibe.score;
      totalFit += Math.max(0, 1 - (deficit * 2)); // Penalize deficit
    }
    count++;
  }
  
  return count > 0 ? totalFit / count : 0.5;
}

/**
 * Calculate synergy between two players
 * Positive synergy = complementary styles, Negative = conflicts
 */
export function calculateSynergy(
  player1Vibes: VibeScore[],
  player2Vibes: VibeScore[],
  role1Id: string,
  role2Id: string
): number {
  const vibeMap1 = new Map(player1Vibes.map((v) => [v.tagId, v.score]));
  const vibeMap2 = new Map(player2Vibes.map((v) => [v.tagId, v.score]));
  
  // Define synergy patterns based on role pairs
  const synergies = getSynergyPatterns(role1Id, role2Id);
  
  let totalSynergy = 0;
  let count = 0;
  
  for (const pattern of synergies) {
    const score1 = vibeMap1.get(pattern.vibe1) || 0.5;
    const score2 = vibeMap2.get(pattern.vibe2) || 0.5;
    
    // Both players strong in these vibes = good synergy
    const combinedScore = (score1 + score2) / 2;
    totalSynergy += (combinedScore - 0.5) * 2 * pattern.weight; // Scale to -1 to +1
    count++;
  }
  
  return count > 0 ? totalSynergy / count : 0;
}

/**
 * Get synergy patterns for role pairs
 */
function getSynergyPatterns(
  role1Id: string,
  role2Id: string
): Array<{ vibe1: string; vibe2: string; weight: number }> {
  // Wing-back to striker: crossing to aerial
  if ((role1Id === "lwb" || role1Id === "rwb") && role2Id === "cf") {
    return [
      { vibe1: "chance_creator", vibe2: "good_in_air", weight: 1.0 },
      { vibe1: "pacy", vibe2: "ruthless_finisher", weight: 0.7 },
    ];
  }
  
  // Midfielder to striker: creation to finishing
  if ((role1Id === "lcm" || role1Id === "rcm") && role2Id === "cf") {
    return [
      { vibe1: "progressive_passer", vibe2: "ruthless_finisher", weight: 1.0 },
      { vibe1: "chance_creator", vibe2: "good_in_air", weight: 0.7 },
    ];
  }
  
  // Winger to striker: dribbling to finishing
  if ((role1Id === "lw" || role1Id === "rw") && role2Id === "cf") {
    return [
      { vibe1: "dribbler", vibe2: "ruthless_finisher", weight: 0.9 },
      { vibe1: "chance_creator", vibe2: "physical_presence", weight: 0.6 },
    ];
  }
  
  // Defender to midfielder: defensive to progressive
  if (role1Id.includes("cb") && (role2Id === "lcm" || role2Id === "rcm")) {
    return [
      { vibe1: "progressive_passer", vibe2: "press_resistant", weight: 0.8 },
      { vibe1: "ball_retention", vibe2: "progressive_passer", weight: 0.7 },
    ];
  }
  
  // Central midfield pair: balance
  if (role1Id === "lcm" && role2Id === "rcm") {
    return [
      { vibe1: "ball_winner", vibe2: "progressive_passer", weight: 0.8 },
      { vibe1: "defensive_awareness", vibe2: "chance_creator", weight: 0.6 },
    ];
  }
  
  // Pressing coordination (any attacking pair)
  if (["cf", "lw", "rw"].includes(role1Id) && ["cf", "lw", "rw"].includes(role2Id)) {
    return [
      { vibe1: "aggressive_presser", vibe2: "aggressive_presser", weight: 0.7 },
      { vibe1: "high_work_rate", vibe2: "high_work_rate", weight: 0.5 },
    ];
  }
  
  // Default: minimal synergy calculation
  return [
    { vibe1: "high_work_rate", vibe2: "high_work_rate", weight: 0.3 },
  ];
}

/**
 * Find best players for a specific role from a pool
 */
export function findBestPlayersForRole(
  roleId: string,
  playerProfiles: Array<{
    playerId: string;
    profileId: string;
    position: string;
    vibeScores: VibeScore[];
  }>,
  limit: number = 10
): RoleFitResult[] {
  const roleExpectation = getRoleExpectation(roleId);
  if (!roleExpectation) {
    return [];
  }
  
  const fits = playerProfiles.map((profile) =>
    calculateRoleFit(
      profile.playerId,
      profile.profileId,
      profile.vibeScores,
      profile.position,
      roleExpectation
    )
  );
  
  // Sort by overall fit (descending) and confidence
  return fits
    .sort((a, b) => {
      // Prefer higher fit
      if (Math.abs(a.overallFit - b.overallFit) > 0.05) {
        return b.overallFit - a.overallFit;
      }
      // If similar fit, prefer higher confidence
      return b.confidence - a.confidence;
    })
    .slice(0, limit);
}

