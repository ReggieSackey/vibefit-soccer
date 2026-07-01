/**
 * Rich Lineup Fit Calculation
 * 
 * Uses the new multi-dimensional fit calculation system with:
 * - Percentile-based normalization
 * - Intelligent stat weighting
 * - Enhanced synergy
 * - Low-minute player handling
 * 
 * This replaces the old cosine similarity approach with a much richer system.
 */

import type { Player, Role, Tactic } from './fitCalculatorPer90';
import { calculateRichFit } from './richFitCalculator';
import { calculateEnhancedSynergy } from './enhancedSynergy';
import { calculatePercentiles } from './normalization';
import { getAdaptiveWeights, getAvailableStatsFromPlayer } from './intelligentWeights';
import { enhancePlayerData } from './lowMinutesHandler';
import type { BaselineStats } from './normalization';

// ============================================================================
// Types
// ============================================================================

export interface RichLineupFitResult {
  roleFits: Array<{
    roleId: string;
    playerId: string;
    playerName: string;
    fit: number; // 0-1, never zero
    dimensions?: {
      statistical: number;
      tactical: number;
      position: number;
      confidence: number;
    };
    breakdown?: {
      strengths: string[];
      weaknesses: string[];
    };
  }>;
  synergies: Array<{
    player1Id: string;
    player2Id: string;
    role1Id: string;
    role2Id: string;
    synergy: number;
    type: string;
  }>;
  teamSynergy: number; // 0-1
  teamScore: number; // 0-1
  metadata: {
    formation: string;
    playerCount: number;
    avgConfidence: number;
    calculatedAt: number;
  };
}

// ============================================================================
// Main Calculation
// ============================================================================

/**
 * Calculate rich fit for an entire lineup
 * 
 * @param players - Array of { roleId, player } assignments
 * @param roles - Array of role definitions with weights
 * @param tactic - Tactical setup
 * @param positionBaselines - Map of position -> baseline stats (optional, will fetch if not provided)
 * @param positionPlayersMap - Map of position -> all players in that position for percentile calculation
 * @returns Rich lineup fit result
 */
export async function calculateRichLineupFit(
  players: Array<{ roleId: string; player: Player }>,
  roles: Role[],
  tactic: Tactic,
  positionBaselines?: Map<string, BaselineStats>,
  positionPlayersMap?: Map<string, Array<{ stats: Record<string, number> }>>
): Promise<RichLineupFitResult> {
  if (players.length === 0) {
    return {
      roleFits: [],
      synergies: [],
      teamSynergy: 0,
      teamScore: 0,
      metadata: {
        formation: tactic.formation,
        playerCount: 0,
        avgConfidence: 0,
        calculatedAt: Date.now(),
      },
    };
  }
  
  // Build role map
  const roleMap = new Map(roles.map(r => [r.id, r]));
  
  // Use provided position players map or fallback to lineup-only players
  // (This is a fallback - should always provide positionPlayersMap from caller)
  const playersByPosition = positionPlayersMap || new Map<string, Array<{ stats: Record<string, number> }>>();
  if (!positionPlayersMap) {
    // Fallback: group players by position from lineup only
    for (const { player } of players) {
      const primaryPosition = player.positions?.[0] || 'Unknown';
      if (!playersByPosition.has(primaryPosition)) {
        playersByPosition.set(primaryPosition, []);
      }
      playersByPosition.get(primaryPosition)!.push({ stats: player.per90 || {} });
    }
  }
  
  // Use provided baselines or create empty ones
  const baselines = positionBaselines || new Map();
  
  // Calculate fit for each player-role combination
  const roleFits: Array<{
    roleId: string;
    playerId: string;
    playerName: string;
    fit: number;
    dimensions?: any;
    breakdown?: any;
  }> = [];
  
  let totalConfidence = 0;
  
  for (const { roleId, player } of players) {
    let role = roleMap.get(roleId);
    
    // If role not found, try to get it directly (fallback for missing role mappings)
    if (!role) {
      const { getRoleWeights } = await import('./roleWeightsPer90');
      const roleWeights = getRoleWeights(roleId, tactic.formation);
      
      if (roleWeights) {
        // Create role from weights
        role = {
          id: roleId,
          label: roleWeights.label,
          baseW: roleWeights.baseW,
          position: roleWeights.position,
        };
        // Add to map for future lookups
        roleMap.set(roleId, role);
      } else {
        // Still not found - return minimum floor
        roleFits.push({
          roleId,
          playerId: player.id,
          playerName: player.name,
          fit: 0.15, // Minimum floor
        });
        continue;
      }
    }
    
    try {
      // Enhance player data if needed (low minutes)
      const primaryPosition = player.positions?.[0] || 'Unknown';
      const baseline = baselines.get(primaryPosition);
      const enhancedPlayer = baseline
        ? enhancePlayerData(player, role, baseline, null) // TODO: Add historical data lookup
        : player;
      
      // Get available stats
      const availableStats = getAvailableStatsFromPlayer(enhancedPlayer);
      
      // Get adaptive weights
      const adaptiveWeights = getAdaptiveWeights(
        role.baseW,
        availableStats,
        tactic.sliders,
        roleId
      );
      
      // Update role with adaptive weights
      const adaptiveRole: Role = {
        ...role,
        baseW: adaptiveWeights.weights,
      };
      
      // Calculate percentiles for this player using ALL players in position (not just lineup)
      const positionPlayers = playersByPosition.get(primaryPosition) || [];
      const percentiles = calculatePercentiles(
        enhancedPlayer.per90 || {},
        primaryPosition,
        positionPlayers
      );
      
      // Calculate rich fit
      const baselineStats = baseline || {
        position: primaryPosition,
        stats: {},
        medians: {},
        distributions: {},
      };
      
      const fitResult = calculateRichFit(
        enhancedPlayer,
        adaptiveRole,
        tactic,
        percentiles,
        baselineStats
      );
      
      // Ensure minimum floor is applied (should already be in calculateRichFit, but double-check)
      const finalFit = Math.max(0.15, fitResult.overallFit);
      
      totalConfidence += fitResult.confidence;
      
      roleFits.push({
        roleId,
        playerId: player.id,
        playerName: player.name,
        fit: finalFit,
        dimensions: fitResult.dimensions,
        breakdown: {
          strengths: fitResult.breakdown.strengths,
          weaknesses: fitResult.breakdown.weaknesses,
        },
      });
    } catch (error: any) {
      console.error(`[richLineupFit] Error calculating fit for ${player.name} in ${roleId}:`, error);
      // Return minimum floor on error
      roleFits.push({
        roleId,
        playerId: player.id,
        playerName: player.name,
        fit: 0.15, // Minimum floor
      });
    }
  }
  
  // Calculate enhanced synergies
  const synergies: Array<{
    player1Id: string;
    player2Id: string;
    role1Id: string;
    role2Id: string;
    synergy: number;
    type: string;
  }> = [];
  
  let synergySum = 0;
  let synergyCount = 0;
  
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const { roleId: role1Id, player: player1 } = players[i];
      const { roleId: role2Id, player: player2 } = players[j];
      
      const role1 = roleMap.get(role1Id);
      const role2 = roleMap.get(role2Id);
      
      if (!role1 || !role2) continue;
      
      const synergyResult = calculateEnhancedSynergy(
        player1,
        player2,
        role1,
        role2,
        tactic.formation
      );
      
      // Convert -1 to +1 range to 0-1 range
      const normalizedSynergy = (synergyResult.synergyScore + 1) / 2;
      
      synergies.push({
        player1Id: player1.id,
        player2Id: player2.id,
        role1Id,
        role2Id,
        synergy: normalizedSynergy,
        type: synergyResult.type,
      });
      
      synergySum += normalizedSynergy;
      synergyCount++;
    }
  }
  
  const teamSynergy = synergyCount > 0 ? synergySum / synergyCount : 0;
  
  // Calculate team score
  const avgFit = roleFits.length > 0
    ? roleFits.reduce((sum, rf) => sum + rf.fit, 0) / roleFits.length
    : 0;
  
  // 70% average fit + 30% synergy
  const teamScore = Math.max(0.15, Math.min(1, 0.7 * avgFit + 0.3 * teamSynergy));
  
  const avgConfidence = roleFits.length > 0 ? totalConfidence / roleFits.length : 0;
  
  return {
    roleFits,
    synergies,
    teamSynergy,
    teamScore,
    metadata: {
      formation: tactic.formation,
      playerCount: players.length,
      avgConfidence,
      calculatedAt: Date.now(),
    },
  };
}




