/**
 * Goalkeeper Fit Calculation Queries
 * 
 * Convex queries and mutations for calculating goalkeeper fit to tactics
 */

import { query } from "../_generated/server";
import { v } from "convex/values";
import { api } from "../_generated/api";
import { calculateGoalkeeperFit, GoalkeeperPer90Stats, TacticSliders } from "./goalkeeperFit";

/**
 * Calculate a single goalkeeper's fit to a tactic
 */
export const calculateSingleGoalkeeperFit = query({
  args: {
    playerId: v.id("players"),
    tacticId: v.id("tactics"),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args) => {
    // Get player
    const player = await ctx.db.get(args.playerId);
    if (!player) {
      throw new Error(`Player ${args.playerId} not found`);
    }

    // Verify player is a goalkeeper
    const isGoalkeeper = player.positions?.includes("GK");
    if (!isGoalkeeper) {
      throw new Error(`Player ${player.name} is not a goalkeeper (positions: ${player.positions?.join(", ")})`);
    }

    // Get tactic
    const tactic = await ctx.db.get(args.tacticId);
    if (!tactic) {
      throw new Error(`Tactic ${args.tacticId} not found`);
    }

    // Get player profile for the season
    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_player_season", (q) =>
        q.eq("playerId", args.playerId).eq("seasonId", args.seasonId)
      )
      .first();

    if (!profile) {
      throw new Error(`No profile found for ${player.name} in season ${args.seasonId}`);
    }

    // Extract per90 stats
    const per90Stats: GoalkeeperPer90Stats = profile.metrics?.per90 || {};

    // Extract tactic sliders
    const tacticSliders: TacticSliders = {
      directness: tactic.sliders?.directness || 0.5,
      press: tactic.sliders?.press || 0.5,
      width: tactic.sliders?.width || 0.5,
      restDefenseRisk: tactic.sliders?.restDefenseRisk || 0.5,
    };

    // Get minutes played
    const minutes = profile.metrics?.totals?.minutes || 0;

    // Calculate fit
    const fitResult = calculateGoalkeeperFit(per90Stats, tacticSliders, minutes);

    return {
      playerId: args.playerId,
      playerName: player.name,
      tacticId: args.tacticId,
      tacticName: tactic.name,
      formation: tactic.formation,
      fit: fitResult.totalFit,
      breakdown: fitResult.breakdown,
      profile: fitResult.profile,
      minutes: minutes,
      per90Stats: {
        prog_passes_per90: per90Stats.prog_passes_per90 || 0,
        touches_def_3rd_per90: per90Stats.touches_def_3rd_per90 || 0,
        touches_outside_box: (per90Stats.touches_mid_3rd_per90 || 0) + (per90Stats.touches_att_3rd_per90 || 0),
        switches_per90: per90Stats.switches_per90 || 0,
        errors_per90: per90Stats.errors_per90 || 0,
      },
      tacticSliders,
    };
  },
});

/**
 * Calculate all goalkeepers' fit to a tactic
 */
export const calculateAllGoalkeepersFit = query({
  args: {
    tacticId: v.id("tactics"),
    seasonId: v.id("seasons"),
    teamId: v.optional(v.id("teams")),
  },
  handler: async (ctx, args) => {
    // Get tactic
    const tactic = await ctx.db.get(args.tacticId);
    if (!tactic) {
      throw new Error(`Tactic ${args.tacticId} not found`);
    }

    // Get all goalkeepers
    const allPlayers = await ctx.db.query("players").collect();
    let goalkeepers = allPlayers.filter((p) => p.positions?.includes("GK"));

    // Extract tactic sliders
    const tacticSliders: TacticSliders = {
      directness: tactic.sliders?.directness || 0.5,
      press: tactic.sliders?.press || 0.5,
      width: tactic.sliders?.width || 0.5,
      restDefenseRisk: tactic.sliders?.restDefenseRisk || 0.5,
    };

    // Calculate fit for each goalkeeper
    const results = [];
    for (const gk of goalkeepers) {
      // Get profile
      const profile = await ctx.db
        .query("profiles")
        .withIndex("by_player_season", (q) =>
          q.eq("playerId", gk._id).eq("seasonId", args.seasonId)
        )
        .first();

      if (!profile) {
        continue; // Skip if no profile
      }

      // Filter by team if specified
      if (args.teamId && profile.teamId !== args.teamId) {
        continue;
      }

      // Extract per90 stats
      const per90Stats: GoalkeeperPer90Stats = profile.metrics?.per90 || {};

      // Get minutes played
      const minutes = profile.metrics?.totals?.minutes || 0;

      // Calculate fit
      const fitResult = calculateGoalkeeperFit(per90Stats, tacticSliders, minutes);

      results.push({
        playerId: gk._id,
        playerName: gk.name,
        teamId: profile.teamId,
        fit: fitResult.totalFit,
        breakdown: fitResult.breakdown,
        profile: fitResult.profile,
        minutes: minutes,
      });
    }

    // Sort by fit (descending)
    results.sort((a, b) => b.fit - a.fit);

    return {
      tacticId: args.tacticId,
      tacticName: tactic.name,
      formation: tactic.formation,
      tacticSliders,
      goalkeepers: results,
    };
  },
});

/**
 * Get best goalkeeper for a tactic
 */
export const getBestGoalkeeperForTactic = query({
  args: {
    tacticId: v.id("tactics"),
    seasonId: v.id("seasons"),
    teamId: v.optional(v.id("teams")),
  },
  handler: async (ctx, args): Promise<{
    playerId: string;
    playerName: string;
    teamId?: string;
    fit: number;
    breakdown: any;
    profile: string;
    minutes: number;
  } | null> => {
    // @ts-ignore - Avoid deep type instantiation from generated API types
    const getGoalkeepersFn: any = (api as any).fitness.calculateGoalkeeperFit.calculateAllGoalkeepersFit;
    const allResults = await (ctx as any).runQuery(getGoalkeepersFn, args);
    
    if (allResults.goalkeepers.length === 0) {
      return null;
    }

    return allResults.goalkeepers[0]!; // Already sorted by fit
  },
});

