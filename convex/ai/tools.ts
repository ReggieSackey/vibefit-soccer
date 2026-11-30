/**
 * AI Tools for VibeFit Soccer
 * 
 * Tool definitions that the AI can call to answer user queries.
 */

import { action } from "../_generated/server";
import { v } from "convex/values";
import { api } from "../_generated/api";

/**
 * Search for players by vibe tags
 * 
 * Example: "Find me a pacy, clinical finisher"
 */
export const searchPlayersByVibe = action({
  args: {
    vibeQuery: v.string(), // e.g., "pacy clinical finisher"
    seasonId: v.optional(v.id("seasons")),
    minFit: v.optional(v.number()), // Minimum fit score (0-1)
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<any> => {
    // Search by vibe query (parsing happens in the query itself)
    // The query returns a large nested shape (player + profile + vibe breakdowns)
    // that trips TS2589 when instantiated through `api`. Route the FunctionReference
    // through `any` so the return type is not instantiated at this call site.
    const searchByVibeTags: any = api.vibes.searchByVibeTags;
    const results: any = await ctx.runQuery(searchByVibeTags, {
      query: args.vibeQuery,
      seasonId: args.seasonId,
      minScore: args.minFit,
      limit: args.limit || 10,
    });

    return {
      success: true,
      parsedTags: results.matchedTags,
      players: results.players,
      count: results.players.length,
    };
  },
});

/**
 * Find best players for a specific role in a tactic
 * 
 * Example: "Who are the best strikers for Amorim's system?"
 */
export const findPlayersForRole = action({
  args: {
    roleId: v.string(), // e.g., "cf", "lwb"
    tacticId: v.optional(v.id("tactics")),
    seasonId: v.id("seasons"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<any> => {
    const results: any = await ctx.runQuery(api.fitness.findBestPlayersForRoleInSeason, {
      roleId: args.roleId,
      seasonId: args.seasonId,
      limit: args.limit || 10,
    });

    return {
      success: true,
      roleId: args.roleId,
      roleExpectation: results.roleExpectation,
      players: results.fits.map((fit: any) => ({
        player: fit.player,
        profile: fit.profile,
        overallFit: fit.overallFit,
        positionFit: fit.positionFit,
        confidence: fit.confidence,
        vibeBreakdown: fit.vibeBreakdown,
      })),
      count: results.fits.length,
    };
  },
});

/**
 * Analyze a specific player's fit for a role or tactic
 * 
 * Example: "How does Gyökeres fit as a striker in Amorim's 3-4-3?"
 */
export const analyzePlayerFit = action({
  args: {
    playerName: v.string(),
    roleId: v.optional(v.string()),
    tacticId: v.optional(v.id("tactics")),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args): Promise<any> => {
    // Find player by name (fuzzy match)
    const allPlayers: any = await ctx.runQuery(api.players.list, {});
    const player: any = allPlayers.find((p: any) =>
      p.name.toLowerCase().includes(args.playerName.toLowerCase())
    );

    if (!player) {
      return {
        success: false,
        error: `Could not find player "${args.playerName}"`,
      };
    }

    // Get player's profile for the season
    const profiles: any = await ctx.runQuery(api.profiles.getByPlayer, {
      playerId: player._id,
    });
    const profile: any = profiles.find((p: any) => p.seasonId === args.seasonId);

    if (!profile || !profile.vibe) {
      return {
        success: false,
        error: `${player.name} doesn't have vibe data for this season`,
      };
    }

    // If tactic specified, get fit across all roles
    if (args.tacticId) {
      const tacticFit: any = await ctx.runQuery(api.fitness.calculatePlayerTacticFit, {
        profileId: profile._id,
        tacticId: args.tacticId,
      });

      return {
        success: true,
        player,
        profile,
        tacticFit: tacticFit.tacticFit,
        tactic: tacticFit.tactic,
      };
    }

    // If role specified, get fit for that role
    if (args.roleId) {
      const roleFit: any = await ctx.runQuery(api.fitness.calculatePlayerRoleFit, {
        profileId: profile._id,
        roleId: args.roleId,
      });

      return {
        success: true,
        player,
        profile,
        roleFit: roleFit.fit,
        roleExpectation: roleFit.roleExpectation,
      };
    }

    // Otherwise, just return vibe profile
    const vibeProfile: any = await ctx.runQuery(api.vibes.getVibeProfile, {
      profileId: profile._id,
    });

    return {
      success: true,
      player,
      profile,
      vibeProfile,
    };
  },
});

/**
 * Compare two players
 * 
 * Example: "Compare Gyökeres and Haaland as strikers"
 */
export const comparePlayers = action({
  args: {
    player1Name: v.string(),
    player2Name: v.string(),
    roleId: v.optional(v.string()),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args): Promise<any> => {
    // Find both players
    const allPlayers: any = await ctx.runQuery(api.players.list, {});
    const player1: any = allPlayers.find((p: any) =>
      p.name.toLowerCase().includes(args.player1Name.toLowerCase())
    );
    const player2: any = allPlayers.find((p: any) =>
      p.name.toLowerCase().includes(args.player2Name.toLowerCase())
    );

    if (!player1 || !player2) {
      return {
        success: false,
        error: `Could not find one or both players`,
      };
    }

    // Get profiles
    const profiles1: any = await ctx.runQuery(api.profiles.getByPlayer, {
      playerId: player1._id,
    });
    const profiles2: any = await ctx.runQuery(api.profiles.getByPlayer, {
      playerId: player2._id,
    });

    const profile1: any = profiles1.find((p: any) => p.seasonId === args.seasonId);
    const profile2: any = profiles2.find((p: any) => p.seasonId === args.seasonId);

    if (!profile1?.vibe || !profile2?.vibe) {
      return {
        success: false,
        error: "One or both players don't have vibe data for this season",
      };
    }

    // Get vibe profiles
    const vibe1: any = await ctx.runQuery(api.vibes.getVibeProfile, {
      profileId: profile1._id,
    });
    const vibe2: any = await ctx.runQuery(api.vibes.getVibeProfile, {
      profileId: profile2._id,
    });

    // If role specified, get fit comparison
    let fitComparison: any;
    if (args.roleId) {
      const fit1: any = await ctx.runQuery(api.fitness.calculatePlayerRoleFit, {
        profileId: profile1._id,
        roleId: args.roleId,
      });
      const fit2: any = await ctx.runQuery(api.fitness.calculatePlayerRoleFit, {
        profileId: profile2._id,
        roleId: args.roleId,
      });

      fitComparison = {
        roleId: args.roleId,
        player1Fit: fit1.fit.overallFit,
        player2Fit: fit2.fit.overallFit,
        winner: fit1.fit.overallFit > fit2.fit.overallFit ? player1.name : player2.name,
        difference: Math.abs(fit1.fit.overallFit - fit2.fit.overallFit),
      };
    }

    return {
      success: true,
      player1: { player: player1, profile: profile1, vibe: vibe1 },
      player2: { player: player2, profile: profile2, vibe: vibe2 },
      fitComparison,
    };
  },
});

/**
 * Get available tactics and formations
 */
export const listTactics = action({
  args: {},
  handler: async (ctx): Promise<any> => {
    const tactics: any = await ctx.runQuery(api.tactics.list, {});
    return {
      success: true,
      tactics: tactics.map((t: any) => ({
        id: t._id,
        name: t.name,
        formation: t.formation,
        managerId: t.managerId,
        roles: t.roles.map((r: any) => ({ id: r.id, label: r.label, position: r.position })),
      })),
    };
  },
});

/**
 * Get available seasons
 */
export const listSeasons = action({
  args: {},
  handler: async (ctx): Promise<any> => {
    const seasons: any = await ctx.runQuery(api.seasons.list, {});
    return {
      success: true,
      seasons: seasons.map((s: any) => ({
        id: s._id,
        year: s.year,
        competition: s.comp,
      })),
    };
  },
});

/**
 * Place a player on the canvas (AI-driven)
 * 
 * Example: User says "Put Haaland at CF"
 */
export const placePlayerOnCanvas = action({
  args: {
    canvasId: v.id("canvases"),
    playerName: v.string(),
    roleId: v.string(),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args): Promise<any> => {
    // Find player (fuzzy match)
    const allPlayers: any = await ctx.runQuery(api.players.list, {});
    const player: any = allPlayers.find((p: any) =>
      p.name.toLowerCase().includes(args.playerName.toLowerCase())
    );

    if (!player) {
      return {
        success: false,
        error: `Could not find player "${args.playerName}"`,
      };
    }

    // Get profile for season
    const profiles: any = await ctx.runQuery(api.profiles.getByPlayer, {
      playerId: player._id,
    });
    const profile: any = profiles.find((p: any) => p.seasonId === args.seasonId);

    if (!profile) {
      return {
        success: false,
        error: `${player.name} doesn't have data for this season`,
      };
    }

    // Get canvas to find the role
    const canvas: any = await ctx.runQuery(api.canvases.get, { id: args.canvasId });
    if (!canvas) {
      return {
        success: false,
        error: "Canvas not found",
      };
    }

    const role = canvas.tactic?.roles.find((r: any) => r.id === args.roleId);
    if (!role) {
      return {
        success: false,
        error: `Role "${args.roleId}" not found in this tactic`,
      };
    }

    // Place on canvas
    await ctx.runMutation(api.canvases.placePlayer, {
      canvasId: args.canvasId,
      roleId: args.roleId,
      playerId: player._id,
      profileId: profile._id,
    });

    // Calculate fit score if profile has vibe data
    let fitScore: number | undefined;
    if (profile.vibe && role.expectedVibe) {
      const fitResult: any = await ctx.runQuery(api.fitness.calculatePlayerRoleFit, {
        profileId: profile._id,
        roleId: args.roleId,
      });
      fitScore = fitResult?.fit?.overallFit;
    }

    return {
      success: true,
      message: `Placed ${player.name} at ${role.label}`,
      player: player.name,
      roleId: args.roleId,
      roleLabel: role.label,
      fitScore,
    };
  },
});

/**
 * Remove a player from the canvas (AI-driven)
 * 
 * Example: User says "Remove the striker" or "Clear CF"
 */
export const removePlayerFromCanvas = action({
  args: {
    canvasId: v.id("canvases"),
    roleId: v.string(),
  },
  handler: async (ctx, args): Promise<any> => {
    const canvas: any = await ctx.runQuery(api.canvases.get, { id: args.canvasId });
    if (!canvas) {
      return {
        success: false,
        error: "Canvas not found",
      };
    }

    const role = canvas.tactic?.roles.find((r: any) => r.id === args.roleId);
    if (!role) {
      return {
        success: false,
        error: `Role "${args.roleId}" not found`,
      };
    }

    // Find current placement
    const placement = canvas.placements.find((p: any) => p.roleId === args.roleId);
    if (!placement?.playerId) {
      return {
        success: false,
        error: `No player in ${role.label} position`,
      };
    }

    // Get player name before removing
    const player: any = await ctx.runQuery(api.players.get, { id: placement.playerId });

    await ctx.runMutation(api.canvases.removePlayer, {
      canvasId: args.canvasId,
      roleId: args.roleId,
    });

    return {
      success: true,
      message: `Removed ${player?.name || "player"} from ${role.label}`,
      roleId: args.roleId,
    };
  },
});

/**
 * Swap two players on the canvas (AI-driven)
 * 
 * Example: User says "Swap Rashford with Garnacho"
 */
export const swapPlayersOnCanvas = action({
  args: {
    canvasId: v.id("canvases"),
    roleId1: v.string(),
    roleId2: v.string(),
  },
  handler: async (ctx, args): Promise<any> => {
    const canvas: any = await ctx.runQuery(api.canvases.get, { id: args.canvasId });
    if (!canvas) {
      return {
        success: false,
        error: "Canvas not found",
      };
    }

    const placement1 = canvas.placements.find((p: any) => p.roleId === args.roleId1);
    const placement2 = canvas.placements.find((p: any) => p.roleId === args.roleId2);

    if (!placement1?.playerId || !placement2?.playerId) {
      return {
        success: false,
        error: "One or both positions are empty",
      };
    }

    // Get player names
    const player1: any = await ctx.runQuery(api.players.get, { id: placement1.playerId });
    const player2: any = await ctx.runQuery(api.players.get, { id: placement2.playerId });

    // Swap them
    await ctx.runMutation(api.canvases.placePlayer, {
      canvasId: args.canvasId,
      roleId: args.roleId1,
      playerId: placement2.playerId,
      profileId: placement2.profileId,
    });

    await ctx.runMutation(api.canvases.placePlayer, {
      canvasId: args.canvasId,
      roleId: args.roleId2,
      playerId: placement1.playerId,
      profileId: placement1.profileId,
    });

    return {
      success: true,
      message: `Swapped ${player1?.name || "player1"} with ${player2?.name || "player2"}`,
      roleId1: args.roleId1,
      roleId2: args.roleId2,
    };
  },
});

/**
 * Suggest lineup optimizations (AI-driven)
 * 
 * Example: User says "Optimize my lineup" or "Who should I start?"
 */
export const suggestLineupOptimizations = action({
  args: {
    canvasId: v.id("canvases"),
    seasonId: v.id("seasons"),
    squadOnly: v.optional(v.boolean()), // Only suggest from current squad
    minImprovement: v.optional(v.number()), // Minimum fit improvement threshold (default 0.05)
  },
  handler: async (ctx, args): Promise<any> => {
    const canvas: any = await ctx.runQuery(api.canvases.getWithPlayers, { 
      id: args.canvasId 
    });

    if (!canvas) {
      return {
        success: false,
        error: "Canvas not found",
      };
    }

    const suggestions = [];
    const minImprovement = args.minImprovement || 0.05;

    // For each role, find the best available player
    for (const role of canvas.tactic.roles) {
      const currentPlacement = canvas.placements.find((p: any) => p.roleId === role.id);
      
      // Find best players for this role
      const bestPlayers: any = await ctx.runQuery(api.fitness.findBestPlayersForRoleInSeason, {
        roleId: role.id,
        seasonId: args.seasonId,
        limit: 5,
      });

      if (bestPlayers.fits && bestPlayers.fits.length > 0) {
        const bestFit = bestPlayers.fits[0];
        
        // Suggest if no one is placed, or if there's a significant improvement
        if (!currentPlacement?.playerId) {
          suggestions.push({
            roleId: role.id,
            roleLabel: role.label,
            currentPlayer: null,
            currentFit: null,
            suggestedPlayer: bestFit.player.name,
            suggestedPlayerId: bestFit.player._id,
            suggestedProfileId: bestFit.profile._id,
            suggestedFit: bestFit.overallFit,
            improvement: bestFit.overallFit,
            priority: "high",
          });
        } else if (currentPlacement.fitScore && bestFit.overallFit > currentPlacement.fitScore + minImprovement) {
          suggestions.push({
            roleId: role.id,
            roleLabel: role.label,
            currentPlayer: currentPlacement.player?.name,
            currentFit: currentPlacement.fitScore,
            suggestedPlayer: bestFit.player.name,
            suggestedPlayerId: bestFit.player._id,
            suggestedProfileId: bestFit.profile._id,
            suggestedFit: bestFit.overallFit,
            improvement: bestFit.overallFit - currentPlacement.fitScore,
            priority: (bestFit.overallFit - currentPlacement.fitScore) > 0.15 ? "high" : "medium",
          });
        }
      }
    }

    // Sort by improvement (highest first)
    suggestions.sort((a, b) => b.improvement - a.improvement);

    return {
      success: true,
      suggestions,
      count: suggestions.length,
      summary: suggestions.length === 0 
        ? "Your lineup is well-optimized!"
        : `Found ${suggestions.length} potential improvement${suggestions.length > 1 ? "s" : ""}`,
    };
  },
});

// Note: Vibe query parsing is handled by api.vibes.searchByVibeTags
// which uses the findVibeTagsBySynonym function from the lexicon

