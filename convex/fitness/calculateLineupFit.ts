/**
 * Convex Action: Calculate Lineup Fit
 * 
 * Main API endpoint for calculating player-role fit and team scores.
 * 
 * This action:
 * 1. Fetches tactic configuration (formation, sliders, roles)
 * 2. Fetches player per90 stats
 * 3. Gets role weights for the formation
 * 4. Calculates individual player-role fits
 * 5. Calculates team synergy and overall score
 * 
 * Returns fit scores ready for display in the UI.
 */

import { action } from "../_generated/server";
import { v } from "convex/values";
import { api } from "../_generated/api";
import { lineupFit, type Player, type Role, _internal } from "./fitCalculatorPer90";
import type { TacticFitData } from "./getFitData";
import { getFormationRoleWeights } from "./roleWeightsPer90";
import { calculateRichLineupFit } from "./richLineupFit";
import { getPositionBaseline } from "./getFitData";
import type { BaselineStats } from "./normalization";

// ============================================================================
// Types
// ============================================================================

export interface CalculateFitResult {
  roleFits: Array<{
    roleId: string;
    playerId: string;
    playerName: string;
    fit: number; // 0-1, never zero (minimum 0.15)
    dimensions?: {
      statistical: number;
      tactical: number;
      position: number;
      confidence: number;
    };
    breakdown?: {
      strengths: string[];
      weaknesses: string[];
      statContributions?: Array<{ stat: string; contribution: number; percentile?: number }>;
      tacticalAlignment?: {
        press: number;
        directness: number;
        width: number;
        restDefenseRisk: number;
      };
    };
  }>;
  synergy: number; // 0-1
  teamScore: number; // 0-1
  metadata: {
    formation: string;
    tacticName?: string;
    playerCount: number;
    outfieldCount?: number;
    goalkeeperCount?: number;
    outfieldFit?: number;
    goalkeeperFit?: number;
    avgOverlap?: number;
    overlapWarnings?: string[];
    avgConfidence?: number;
    calculatedAt: number;
  };
}

// ============================================================================
// Main Action
// ============================================================================

/**
 * Calculate fit for a lineup
 * 
 * @param lineup - Array of role-player assignments
 * @param tacticId - Tactic ID (defines formation, sliders, roles)
 * @param seasonId - Season ID (for fetching player stats)
 * @returns Fit calculation results
 */
export const calculateFit = action({
  args: {
    lineup: v.array(v.object({
      roleId: v.string(),
      playerId: v.id("players"),
    })),
    tacticId: v.id("tactics"),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args): Promise<CalculateFitResult> => {
    // Validate inputs
    if (args.lineup.length === 0) {
      return {
        roleFits: [],
        synergy: 0,
        teamScore: 0,
        metadata: {
          formation: "unknown",
          playerCount: 0,
          calculatedAt: Date.now(),
        },
      };
    }

    // Step 1: Separate goalkeepers from outfield players
    const outfieldPlayers = args.lineup.filter(p => p.roleId !== 'gk');
    const goalkeeper = args.lineup.find(p => p.roleId === 'gk');

    console.log(`[calculateFit] Processing ${outfieldPlayers.length} outfield players${goalkeeper ? ' + 1 goalkeeper' : ''}...`);

    // Step 2: Get tactic data (formation, sliders, roles)
    console.log(`[calculateFit] Fetching tactic ${args.tacticId}...`);
    // @ts-ignore - Avoid deep type instantiation from generated API types
    const getTacticRolesFn: any = (api as any).fitness.getFitData.getTacticRoles;
    const tacticData = await (ctx as any).runQuery(getTacticRolesFn, {
      tacticId: args.tacticId,
    }) as TacticFitData;

    // Step 3: Calculate outfield player fit using NEW RICH CALCULATOR
    let outfieldResult: any = { roleFits: [], synergy: 0, teamScore: 0 };
    const overlapWarnings: string[] = [];
    let overlapSum = 0;
    let overlapCount = 0;
    let builtLineup: Array<{ roleId: string; player: Player }> = [];
    let richResultForMetadata: any = null;
    
    if (outfieldPlayers.length > 0) {
      // Get player per90 data for outfield players
      const playerIds = outfieldPlayers.map(l => l.playerId);
      console.log(`[calculateFit] Fetching ${playerIds.length} outfield players...`);
      const playersData = await ctx.runQuery(api.fitness.getFitData.getPlayersForFit, {
        playerIds,
        seasonId: args.seasonId,
      });

      if (playersData.length === 0) {
        throw new Error("No outfield player data found. Ensure players have per90 stats for this season.");
      }

      // Create a map for quick player lookup
      const playerMap = new Map(playersData.map((p: any) => [p.id, p]));

      // Build role weights map
      console.log(`[calculateFit] Building role weights for ${tacticData.formation}...`);
      const roleWeightsMap = getFormationRoleWeights(
        tacticData.roles,
        tacticData.formation
      );
      console.log(`[calculateFit] Role weights map keys:`, Array.from(roleWeightsMap.keys()));

      // Map players to roles with weights
      const lineup = outfieldPlayers
        .map(({ roleId, playerId }) => {
          const playerData = playerMap.get(playerId);
          if (!playerData) {
            console.warn(`[calculateFit] Player ${playerId} not found in fetched data`);
            return null;
          }

          // Convert to calculator format
          const player: Player = {
            id: (playerData as any).id,
            name: (playerData as any).name,
            team: (playerData as any).team,
            minutes: (playerData as any).minutes,
            per90: (playerData as any).per90,
            foot: (playerData as any).foot,
            positions: (playerData as any).positions,
          };

          return { roleId, player };
        })
        .filter((item): item is { roleId: string; player: Player } => item !== null);

      builtLineup = lineup;

      // Get role objects with weights
      const roles = Array.from(roleWeightsMap.values());

      if (roles.length === 0) {
        console.error(`[calculateFit] No role weights found for formation ${tacticData.formation}`);
        throw new Error(`No role weights defined for formation ${tacticData.formation}`);
      }

      // NEW: Use rich calculator instead of old cosine similarity
      console.log(`[calculateFit] Using RICH CALCULATOR for ${lineup.length} players...`);
      
      // Get position baselines and all players for percentile calculation
      const uniquePositions = new Set<string>();
      for (const { player } of lineup) {
        const primaryPosition = player.positions?.[0];
        if (primaryPosition) uniquePositions.add(primaryPosition);
      }
      
      const positionBaselines = new Map<string, BaselineStats>();
      const positionPlayersMap = new Map<string, Array<{ stats: Record<string, number> }>>();
      
      for (const position of uniquePositions) {
        try {
          // Get baseline
          const baseline = await ctx.runQuery(api.fitness.getFitData.getPositionBaseline, {
            position,
            seasonId: args.seasonId,
          });
          if (baseline && baseline.playerCount > 0) {
            positionBaselines.set(position, baseline);
          }
          
          // Get all players in position for percentile calculation
          const positionPlayers = await ctx.runQuery(api.fitness.getFitData.getPlayersForPercentiles, {
            position,
            seasonId: args.seasonId,
          });
          if (positionPlayers.length > 0) {
            positionPlayersMap.set(position, positionPlayers);
          }
        } catch (error) {
          console.warn(`[calculateFit] Could not get data for ${position}: ${error}`);
        }
      }
      
      // Calculate rich fit
      let richResult;
      try {
        richResult = await calculateRichLineupFit(
          lineup,
          roles,
          {
            formation: tacticData.formation,
            sliders: tacticData.sliders,
          },
          positionBaselines,
          positionPlayersMap
        );
        
        // Store rich result for later use
        richResultForMetadata = richResult;
        
        // Convert to format with optional dimensions/breakdown
        outfieldResult = {
          roleFits: richResult.roleFits.map(rf => ({
            roleId: rf.roleId,
            playerId: rf.playerId,
            playerName: rf.playerName,
            fit: Math.max(0.15, rf.fit), // Ensure minimum floor even if calculation returned lower
            dimensions: rf.dimensions,
            breakdown: rf.breakdown,
          })),
          synergy: richResult.teamSynergy,
          teamScore: richResult.teamScore,
        };
      } catch (error: any) {
        console.error(`[calculateFit] Error in calculateRichLineupFit:`, error);
        console.error(`[calculateFit] Error stack:`, error?.stack);
        console.error(`[calculateFit] Error message:`, error?.message);
        // If rich calculator fails, fall back to old method
        console.log(`[calculateFit] Falling back to old lineupFit method...`);
        const oldResult = lineupFit(lineup, roles, {
          formation: tacticData.formation,
          sliders: tacticData.sliders,
        });
        
        outfieldResult = {
          roleFits: oldResult.roleFits.map(rf => ({
            roleId: rf.roleId,
            playerId: rf.playerId,
            playerName: rf.playerName,
            fit: Math.max(0.15, rf.fit), // Ensure minimum floor
          })),
          synergy: oldResult.synergy,
          teamScore: oldResult.teamScore,
        };
        
        richResultForMetadata = null;
      }
      
      console.log(`[calculateFit] Rich calculator returned:`, {
        avgFit: outfieldResult.roleFits.reduce((s: number, r: any) => s + r.fit, 0) / outfieldResult.roleFits.length,
        synergy: outfieldResult.synergy,
        teamScore: outfieldResult.teamScore,
      });

      // Legacy overlap diagnostics (for debugging)
      if (richResult) {
        for (const { roleId, player } of lineup) {
          const role = roles.find(r => r.id === roleId);
          if (!role) continue;
          const roleFit = richResult.roleFits.find((rf: any) => rf.roleId === roleId && rf.playerId === player.id);
          if (roleFit && roleFit.fit < 0.3) {
            overlapWarnings.push(`${player.name} in ${roleId}: Low fit score ${(roleFit.fit * 100).toFixed(0)}%`);
          }
        }
      }
    }

    // Step 4: Calculate goalkeeper fit (separate logic)
    let goalkeeperFit = 0;
    let goalkeeperRoleFit: any = null;
    
    if (goalkeeper) {
      console.log(`[calculateFit] Calculating goalkeeper fit...`);
      try {
        const gkResult = await ctx.runQuery(api.fitness.calculateGoalkeeperFit.calculateSingleGoalkeeperFit, {
          playerId: goalkeeper.playerId,
          tacticId: args.tacticId,
          seasonId: args.seasonId,
        });
        
        goalkeeperFit = gkResult.fit;
        goalkeeperRoleFit = {
          roleId: 'gk',
          playerId: goalkeeper.playerId,
          playerName: gkResult.playerName,
          fit: goalkeeperFit,
        };
        
        console.log(`[calculateFit] ✅ Goalkeeper fit: ${(goalkeeperFit * 100).toFixed(1)}%`);
      } catch (error) {
        console.warn(`[calculateFit] ⚠️ Goalkeeper fit calculation failed: ${error}`);
        goalkeeperFit = 0.5; // Default to 50% if calculation fails
        goalkeeperRoleFit = {
          roleId: 'gk',
          playerId: goalkeeper.playerId,
          playerName: 'Unknown',
          fit: goalkeeperFit,
        };
      }
    }

    // Step 5: Combine scores using hybrid approach
    // First, minutes-weighted outfield average before 70/30 blend with synergy
    let outfieldWeightedAvg = 0;
    let minutesSum = 0;
    if (outfieldResult.roleFits.length > 0) {
      // Build playerId -> minutes map from saved lineup
      const minutesByPlayer = new Map<string, number>();
      for (const item of builtLineup) {
        minutesByPlayer.set(item.player.id, item.player.minutes ?? 0);
      }
      for (const rf of outfieldResult.roleFits) {
        const mins = minutesByPlayer.get(rf.playerId) ?? 0;
        outfieldWeightedAvg += rf.fit * mins;
        minutesSum += mins;
      }
      if (minutesSum > 0) {
        outfieldWeightedAvg /= minutesSum;
      } else {
        // Fallback to simple average if no minutes
        outfieldWeightedAvg = outfieldResult.roleFits.reduce((s: number, r: any) => s + r.fit, 0) / outfieldResult.roleFits.length;
      }
    }

    const outfieldTeamScore = Math.max(0, Math.min(1, 0.7 * outfieldWeightedAvg + 0.3 * (outfieldResult.synergy ?? 0)));

    // GK is 1/11th of the team (realistic weighting)
    const totalPlayers = outfieldPlayers.length + (goalkeeper ? 1 : 0);
    const teamScore = totalPlayers > 0 
      ? (outfieldTeamScore * outfieldPlayers.length + goalkeeperFit * (goalkeeper ? 1 : 0)) / totalPlayers
      : 0;

    console.log(`[calculateFit] ✅ Team score: ${(teamScore * 100).toFixed(1)}% (Outfield: ${(outfieldTeamScore * 100).toFixed(1)}%, GK: ${(goalkeeperFit * 100).toFixed(1)}%)`);

    // Step 6: Combine role fits
    const allRoleFits = [
      ...outfieldResult.roleFits,
      ...(goalkeeperRoleFit ? [goalkeeperRoleFit] : [])
    ];

      // Get rich result metadata - we already calculated it above
      let avgConfidence: number | undefined;
      if (outfieldPlayers.length > 0 && richResultForMetadata) {
        avgConfidence = richResultForMetadata.metadata.avgConfidence;
      }
    
    // Return result with metadata
    return {
      roleFits: allRoleFits,
      synergy: outfieldResult.synergy, // Synergy only applies to outfield players
      teamScore,
      metadata: {
        formation: tacticData.formation,
        playerCount: totalPlayers,
        outfieldCount: outfieldPlayers.length,
        goalkeeperCount: goalkeeper ? 1 : 0,
        outfieldFit: outfieldTeamScore,
        goalkeeperFit,
        avgOverlap: overlapCount > 0 ? overlapSum / overlapCount : undefined,
        overlapWarnings: overlapWarnings.length ? overlapWarnings : undefined,
        avgConfidence,
        calculatedAt: Date.now(),
      },
    };
  },
});

/**
 * Calculate fit for a single player in a specific role
 * 
 * Useful for showing fit when hovering/selecting a player.
 * 
 * @param playerId - Player ID
 * @param roleId - Role ID
 * @param tacticId - Tactic ID
 * @param seasonId - Season ID
 * @returns Single player fit score
 */
export const calculateSinglePlayerFit = action({
  args: {
    playerId: v.id("players"),
    roleId: v.string(),
    tacticId: v.id("tactics"),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args): Promise<{
    fit: number;
    playerName: string;
    roleName: string;
  }> => {
    // Get tactic data
    const tacticData = await ctx.runQuery(api.fitness.getFitData.getTacticRoles, {
      tacticId: args.tacticId,
    });

    // Get player data
    const playersData = await ctx.runQuery(api.fitness.getFitData.getPlayersForFit, {
      playerIds: [args.playerId],
      seasonId: args.seasonId,
    });

    if (playersData.length === 0) {
      throw new Error(`Player ${args.playerId} not found or has no per90 stats`);
    }

    const playerData = playersData[0];

    // Build role weights
    const roleWeightsMap = getFormationRoleWeights(
      tacticData.roles,
      tacticData.formation
    );

    const role = roleWeightsMap.get(args.roleId);
    if (!role) {
      throw new Error(`Role ${args.roleId} not found in formation ${tacticData.formation}`);
    }

    // Convert to calculator format
    const player: Player = {
      id: playerData.id,
      name: playerData.name,
      team: playerData.team,
      minutes: playerData.minutes,
      per90: playerData.per90,
      foot: playerData.foot,
      positions: playerData.positions,
    };

    // NEW: Use rich calculator for single player fit
    try {
      // Get position baseline
      const primaryPosition = player.positions?.[0] || 'Unknown';
      let baseline: BaselineStats | undefined;
      try {
        const baselineData = await ctx.runQuery(api.fitness.getFitData.getPositionBaseline, {
          position: primaryPosition,
          seasonId: args.seasonId,
        });
        if (baselineData && baselineData.playerCount > 0) {
          baseline = baselineData;
        }
      } catch (error) {
        console.warn(`[calculateSinglePlayerFit] Could not get baseline: ${error}`);
      }
      
      // Get players for percentile calculation
      const positionPlayers = await ctx.runQuery(api.fitness.getFitData.getPlayersForPercentiles, {
        position: primaryPosition,
        seasonId: args.seasonId,
      });
      
      // Calculate percentiles
      const { calculatePercentiles } = await import('./normalization');
      const percentiles = calculatePercentiles(
        player.per90 || {},
        primaryPosition,
        positionPlayers
      );
      
      // Calculate rich fit
      const { calculateRichFit } = await import('./richFitCalculator');
      const { getAdaptiveWeights, getAvailableStatsFromPlayer } = await import('./intelligentWeights');
      const { enhancePlayerData } = await import('./lowMinutesHandler');
      
      const availableStats = getAvailableStatsFromPlayer(player);
      const adaptiveWeights = getAdaptiveWeights(
        role.baseW,
        availableStats,
        tacticData.sliders,
        args.roleId
      );
      
      const adaptiveRole = {
        ...role,
        baseW: adaptiveWeights.weights,
      };
      
      const baselineStats = baseline || {
        position: primaryPosition,
        stats: {},
        medians: {},
        distributions: {},
      };
      
      const enhancedPlayer = enhancePlayerData(player, adaptiveRole, baselineStats, null);
      
      const fitResult = calculateRichFit(
        enhancedPlayer,
        adaptiveRole,
        {
          formation: tacticData.formation,
          sliders: tacticData.sliders,
        },
        percentiles,
        baselineStats
      );
      
      return {
        fit: fitResult.overallFit,
        playerName: player.name,
        roleName: role.label,
      };
    } catch (error) {
      console.warn(`[calculateSinglePlayerFit] Rich calculator failed, using fallback: ${error}`);
      
      // Fallback to old method
      const adjustedWeights = _internal.adjustWeights(role.baseW, tacticData.sliders, args.roleId);
      const baseFit = _internal.cosine(player.per90, adjustedWeights);
      const penaltyMult = _internal.penalties(player, role);
      const finalFit = Math.max(0.15, Math.min(1, baseFit * penaltyMult)); // Minimum 15%

      return {
        fit: finalFit,
        playerName: player.name,
        roleName: role.label,
      };
    }
  },
});

/**
 * Compare multiple players for the same role
 * 
 * Useful for showing which player is best suited for a position.
 * 
 * @param playerIds - Array of player IDs to compare
 * @param roleId - Role ID
 * @param tacticId - Tactic ID
 * @param seasonId - Season ID
 * @returns Ranked list of players by fit
 */
export const comparePlayersForRole = action({
  args: {
    playerIds: v.array(v.id("players")),
    roleId: v.string(),
    tacticId: v.id("tactics"),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args): Promise<Array<{
    playerId: string;
    playerName: string;
    fit: number;
    rank: number;
  }>> => {
    if (args.playerIds.length === 0) {
      return [];
    }

    // Get tactic data
    const tacticData = await ctx.runQuery(api.fitness.getFitData.getTacticRoles, {
      tacticId: args.tacticId,
    });

    // Get players data
    const playersData = await ctx.runQuery(api.fitness.getFitData.getPlayersForFit, {
      playerIds: args.playerIds,
      seasonId: args.seasonId,
    });

    if (playersData.length === 0) {
      return [];
    }

    // Build role weights
    const roleWeightsMap = getFormationRoleWeights(
      tacticData.roles,
      tacticData.formation
    );

    const role = roleWeightsMap.get(args.roleId);
    if (!role) {
      throw new Error(`Role ${args.roleId} not found in formation ${tacticData.formation}`);
    }

    // Calculate fit for each player using rich calculator
    const results = await Promise.all(playersData.map(async (playerData: any) => {
      const player: Player = {
        id: playerData.id,
        name: playerData.name,
        team: playerData.team,
        minutes: playerData.minutes,
        per90: playerData.per90,
        foot: playerData.foot,
        positions: playerData.positions,
      };

      try {
        // Use rich calculator
        const primaryPosition = player.positions?.[0] || 'Unknown';
        
        // Get baseline and percentiles
        let baseline: BaselineStats | undefined;
        try {
          const baselineData = await ctx.runQuery(api.fitness.getFitData.getPositionBaseline, {
            position: primaryPosition,
            seasonId: args.seasonId,
          });
          if (baselineData && baselineData.playerCount > 0) {
            baseline = baselineData;
          }
        } catch (error) {
          console.warn(`[comparePlayersForRole] Could not get baseline: ${error}`);
        }
        
        const positionPlayers = await ctx.runQuery(api.fitness.getFitData.getPlayersForPercentiles, {
          position: primaryPosition,
          seasonId: args.seasonId,
        });
        
        const { calculatePercentiles } = await import('./normalization');
        const { calculateRichFit } = await import('./richFitCalculator');
        const { getAdaptiveWeights, getAvailableStatsFromPlayer } = await import('./intelligentWeights');
        const { enhancePlayerData } = await import('./lowMinutesHandler');
        
        const percentiles = calculatePercentiles(
          player.per90 || {},
          primaryPosition,
          positionPlayers
        );
        
        const availableStats = getAvailableStatsFromPlayer(player);
        const adaptiveWeights = getAdaptiveWeights(
          role.baseW,
          availableStats,
          tacticData.sliders,
          args.roleId
        );
        
        const adaptiveRole = {
          ...role,
          baseW: adaptiveWeights.weights,
        };
        
        const baselineStats = baseline || {
          position: primaryPosition,
          stats: {},
          medians: {},
          distributions: {},
        };
        
        const enhancedPlayer = enhancePlayerData(player, adaptiveRole, baselineStats, null);
        
        const fitResult = calculateRichFit(
          enhancedPlayer,
          adaptiveRole,
          {
            formation: tacticData.formation,
            sliders: tacticData.sliders,
          },
          percentiles,
          baselineStats
        );
        
        return {
          playerId: player.id,
          playerName: player.name,
          fit: fitResult.overallFit,
        };
      } catch (error) {
        console.warn(`[comparePlayersForRole] Rich calculator failed for ${player.name}, using fallback: ${error}`);
        
        // Fallback to old method
        const fitResult = lineupFit(
          [{ roleId: args.roleId, player }],
          [role],
          {
            formation: tacticData.formation,
            sliders: tacticData.sliders,
          }
        );
        
        return {
          playerId: player.id,
          playerName: player.name,
          fit: Math.max(0.15, fitResult.roleFits[0]?.fit ?? 0.15), // Minimum 15%
        };
      }
    }));

    // Sort by fit (descending) and add rank
    results.sort((a: any, b: any) => b.fit - a.fit);
    
    return results.map((r: any, index: number) => ({
      ...r,
      rank: index + 1,
    }));
  },
});

