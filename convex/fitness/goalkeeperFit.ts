/**
 * Goalkeeper Fit Calculator
 * 
 * Calculates how well a goalkeeper's attributes match a team's tactical style.
 * Unlike outfield players, goalkeepers are not assigned to formation roles.
 * Instead, their fit is calculated based on tactical slider alignment.
 */

import { Doc } from "../_generated/dataModel";

// ============================================================================
// Types
// ============================================================================

export interface GoalkeeperPer90Stats {
  prog_passes_per90?: number;
  passes_final_third_per90?: number;
  carry_prog_dist_per90?: number;
  touches_def_3rd_per90?: number;
  touches_mid_3rd_per90?: number;
  touches_att_3rd_per90?: number;
  clearances_per90?: number;
  pressures_per90?: number;
  switches_per90?: number;
  errors_per90?: number;
  carries_per90?: number;
  [key: string]: number | undefined;
}

export interface TacticSliders {
  directness: number;      // 0-1: Low (possession) to High (direct)
  press: number;           // 0-1: Low (sit back) to High (high press)
  width: number;           // 0-1: Narrow to Wide
  restDefenseRisk: number; // 0-1: Conservative to Aggressive
}

export interface GoalkeeperFitResult {
  totalFit: number;
  breakdown: {
    directnessFit: number;
    pressFit: number;
    widthFit: number;
    riskFit: number;
  };
  profile: string;
}

// ============================================================================
// Goalkeeper Fit Calculation
// ============================================================================

/**
 * Calculate how well a goalkeeper fits a team's tactical style
 */
export function calculateGoalkeeperFit(
  gkStats: GoalkeeperPer90Stats,
  tacticSliders: TacticSliders,
  minutes: number = 0
): GoalkeeperFitResult {
  // Calculate fit for each tactical dimension
  const directnessFit = calculateDirectnessFit(gkStats, tacticSliders.directness);
  const pressFit = calculatePressFit(gkStats, tacticSliders.press);
  const widthFit = calculateWidthFit(gkStats, tacticSliders.width);
  const riskFit = calculateRiskFit(gkStats, tacticSliders.restDefenseRisk);

  // Weighted average (all dimensions equally important for GK)
  const totalFit = (directnessFit + pressFit + widthFit + riskFit) / 4;

  // Apply minutes penalty (same as outfield players)
  const penalizedFit = applyMinutesPenalty(totalFit, minutes);

  // Determine GK profile
  const profile = determineGoalkeeperProfile(gkStats);

  return {
    totalFit: penalizedFit,
    breakdown: {
      directnessFit,
      pressFit,
      widthFit,
      riskFit,
    },
    profile,
  };
}

// ============================================================================
// Directness Fit
// ============================================================================

/**
 * Calculate fit based on distribution style (short passing vs long balls)
 */
function calculateDirectnessFit(
  stats: GoalkeeperPer90Stats,
  directness: number
): number {
  const progPasses = stats.prog_passes_per90 || 0;
  const passesToFinalThird = stats.passes_final_third_per90 || 0;
  const progCarryDist = stats.carry_prog_dist_per90 || 0;

  // Normalize stats (typical ranges for GKs)
  const normalizedProgPasses = Math.min(progPasses / 5, 1); // 0-5 progressive passes
  const normalizedFinalThird = Math.min(passesToFinalThird / 10, 1); // 0-10 passes to final third
  const normalizedCarryDist = Math.min(progCarryDist / 100, 1); // 0-100 progressive carry distance

  // Combined distribution score
  const distributionScore = (
    normalizedProgPasses * 0.4 +
    normalizedFinalThird * 0.4 +
    normalizedCarryDist * 0.2
  );

  // High directness → Reward high distribution
  // Low directness → Reward low distribution (short passing)
  if (directness > 0.5) {
    // Direct team: reward progressive distribution
    return distributionScore;
  } else {
    // Possession team: reward conservative distribution
    return 1 - (distributionScore * 0.5); // Less penalty for being too conservative
  }
}

// ============================================================================
// Press Fit
// ============================================================================

/**
 * Calculate fit based on sweeper-keeper activity (high line vs staying in box)
 */
function calculatePressFit(
  stats: GoalkeeperPer90Stats,
  press: number
): number {
  const touchesDefThird = stats.touches_def_3rd_per90 || 0;
  const touchesMidThird = stats.touches_mid_3rd_per90 || 0;
  const touchesAttThird = stats.touches_att_3rd_per90 || 0;
  const clearances = stats.clearances_per90 || 0;
  const pressures = stats.pressures_per90 || 0;

  // Calculate sweeper-keeper activity
  const totalTouches = touchesDefThird + touchesMidThird + touchesAttThird;
  const touchesOutsideBox = touchesMidThird + touchesAttThird;
  
  // Normalize (typical GK has 40-50 touches, mostly in def third)
  const sweeperRatio = totalTouches > 0 ? touchesOutsideBox / totalTouches : 0;
  const normalizedClearances = Math.min(clearances / 5, 1); // 0-5 clearances
  const normalizedPressures = Math.min(pressures / 2, 1); // 0-2 pressures

  // Combined sweeper-keeper score
  const sweeperScore = (
    sweeperRatio * 0.5 +
    normalizedClearances * 0.3 +
    normalizedPressures * 0.2
  );

  // High press → Reward sweeper-keeper activity
  // Low press → Reward staying in box
  if (press > 0.5) {
    // High press team: reward sweeper-keeper
    return sweeperScore;
  } else {
    // Low press team: reward traditional keeper
    return 1 - (sweeperScore * 0.5); // Less penalty for being too conservative
  }
}

// ============================================================================
// Width Fit
// ============================================================================

/**
 * Calculate fit based on distribution width (central vs wide)
 */
function calculateWidthFit(
  stats: GoalkeeperPer90Stats,
  width: number
): number {
  const switches = stats.switches_per90 || 0;
  const passesToFinalThird = stats.passes_final_third_per90 || 0;

  // Normalize
  const normalizedSwitches = Math.min(switches / 2, 1); // 0-2 switches
  const normalizedFinalThird = Math.min(passesToFinalThird / 10, 1); // 0-10 passes

  // Wide distribution score
  const wideDistributionScore = (
    normalizedSwitches * 0.6 +
    normalizedFinalThird * 0.4
  );

  // High width → Reward wide distribution
  // Low width → Reward central distribution
  if (width > 0.5) {
    // Wide team: reward switches and wide passes
    return wideDistributionScore;
  } else {
    // Narrow team: reward central distribution
    return 1 - (wideDistributionScore * 0.5); // Less penalty for being too conservative
  }
}

// ============================================================================
// Risk Fit
// ============================================================================

/**
 * Calculate fit based on risk-taking (aggressive vs conservative)
 */
function calculateRiskFit(
  stats: GoalkeeperPer90Stats,
  restDefenseRisk: number
): number {
  const errors = stats.errors_per90 || 0;
  const carries = stats.carries_per90 || 0;
  const progCarryDist = stats.carry_prog_dist_per90 || 0;

  // Normalize
  const normalizedErrors = Math.min(errors / 0.5, 1); // 0-0.5 errors (penalize heavily)
  const normalizedCarries = Math.min(carries / 30, 1); // 0-30 carries
  const normalizedProgCarryDist = Math.min(progCarryDist / 100, 1); // 0-100 prog carry dist

  // Risk-taking score (high carries = more risk)
  const riskScore = (
    normalizedCarries * 0.4 +
    normalizedProgCarryDist * 0.4 -
    normalizedErrors * 0.2 // Penalize errors
  );

  // High risk → Reward aggressive play
  // Low risk → Reward conservative play
  if (restDefenseRisk > 0.5) {
    // Aggressive team: reward risk-taking
    return Math.max(0, riskScore);
  } else {
    // Conservative team: reward safe play
    return 1 - (riskScore * 0.5); // Less penalty for being too conservative
  }
}

// ============================================================================
// Minutes Penalty
// ============================================================================

/**
 * Apply penalty for limited playing time (same as outfield players)
 */
function applyMinutesPenalty(fit: number, minutes: number): number {
  if (minutes >= 900) {
    return fit; // No penalty
  } else if (minutes >= 600) {
    return fit * 0.9; // 10% penalty
  } else if (minutes >= 300) {
    return fit * 0.8; // 20% penalty
  } else {
    return fit * 0.6; // 40% penalty
  }
}

// ============================================================================
// Goalkeeper Profile
// ============================================================================

/**
 * Determine goalkeeper profile based on stats
 */
function determineGoalkeeperProfile(stats: GoalkeeperPer90Stats): string {
  const progPasses = stats.prog_passes_per90 || 0;
  const touchesDefThird = stats.touches_def_3rd_per90 || 0;
  const touchesOutsideBox = (stats.touches_mid_3rd_per90 || 0) + (stats.touches_att_3rd_per90 || 0);
  const totalTouches = touchesDefThird + touchesOutsideBox;
  const sweeperRatio = totalTouches > 0 ? touchesOutsideBox / totalTouches : 0;

  // Determine profile
  if (sweeperRatio > 0.15 && progPasses > 2) {
    return "Sweeper-Keeper (Progressive)";
  } else if (sweeperRatio > 0.15) {
    return "Sweeper-Keeper (Traditional)";
  } else if (progPasses > 3) {
    return "Ball-Playing Goalkeeper";
  } else if (progPasses < 1) {
    return "Traditional Goalkeeper";
  } else {
    return "Balanced Goalkeeper";
  }
}

