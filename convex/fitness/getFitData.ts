/**
 * Convex Queries for Fit Calculation
 * 
 * Fetches player per90 stats and tactic configuration from the database
 * in the format required by the fit calculator.
 */

import { query } from "../_generated/server";
import { v } from "convex/values";
import type { Id } from "../_generated/dataModel";

// ============================================================================
// Types (matching calculator expectations)
// ============================================================================

export type PlayerFitData = {
  id: string;
  name: string;
  team: string;
  minutes: number;
  per90: Record<string, number>;
  foot: 'L' | 'R' | 'B';
  positions: string[];
};

export type TacticFitData = {
  formation: string;
  sliders: {
    press: number;
    directness: number;
    width: number;
    restDefenseRisk: number;
  };
  roles: Array<{
    id: string;
    label: string;
    position: string;
  }>;
};

// ============================================================================
// Queries
// ============================================================================

/**
 * Get player fit data for lineup calculation
 * 
 * Fetches profiles with per90 stats for specified players.
 * Returns data in the format expected by the fit calculator.
 * 
 * @param playerIds - Array of player IDs
 * @param seasonId - Season ID
 * @returns Array of player fit data
 */
export const getPlayersForFit = query({
  args: {
    playerIds: v.array(v.id("players")),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args): Promise<PlayerFitData[]> => {
    const results: PlayerFitData[] = [];
    
    for (const playerId of args.playerIds) {
      // Get player metadata
      const player = await ctx.db.get(playerId);
      if (!player) {
        console.warn(`[getFitData] Player ${playerId} not found`);
        continue;
      }
      
      // Get profile with per90 stats
      const profile = await ctx.db
        .query("profiles")
        .withIndex("by_player_season", (q) => 
          q.eq("playerId", playerId).eq("seasonId", args.seasonId)
        )
        .first();
      
      if (!profile) {
        console.warn(`[getFitData] No profile for player ${playerId} in season ${args.seasonId}`);
        continue;
      }
      
      // Get per90 stats - the actual stats are in the additional object
      // The structure is: profile.metrics.per90.additional contains all the stat keys
      const per90Obj = profile.metrics?.per90;
      const additional = per90Obj && typeof per90Obj === 'object' ? (per90Obj as any).additional : undefined;
      
      // Use additional object directly if it exists and has stats
      // This is the canonical location for all per90 stats
      let per90Stats: Record<string, number>;
      
      if (additional && typeof additional === 'object' && !Array.isArray(additional) && additional !== null) {
        // Copy all numeric entries from additional
        per90Stats = Object.fromEntries(
          Object.entries(additional).filter(([_, v]) => typeof v === 'number' && Number.isFinite(v))
        ) as Record<string, number>;
      } else {
        // Fallback: if no additional, try per90 directly but exclude metadata
        const metadataKeys = ['additional', 'assists', 'goals'];
        per90Stats = Object.fromEntries(
          Object.entries(per90Obj || {}).filter(
            ([k, v]) => !metadataKeys.includes(k) && typeof v === 'number' && Number.isFinite(v)
          )
        ) as Record<string, number>;
      }
      
      if (!per90Stats || Object.keys(per90Stats).length === 0) {
        console.warn(`[getFitData] No per90 stats for player ${playerId} in season ${args.seasonId}`);
        continue;
      }
      
      // Get team name if available
      let teamName = "";
      if (profile.teamId) {
        const team = await ctx.db.get(profile.teamId);
        teamName = team?.name || "";
      }
      
      // Validate we have stats before returning
      const statsKeyCount = Object.keys(per90Stats).length;
      if (statsKeyCount === 0) {
        console.warn(`[getFitData] per90Stats is empty for ${player.name}, skipping`);
        continue;
      }
      
      // Ensure we're not accidentally returning the whole per90Obj
      if (statsKeyCount <= 5 && 'additional' in per90Stats) {
        console.warn(`[getFitData] ⚠️  ${player.name}: per90Stats looks like per90Obj (has 'additional' key), extracting from additional`);
        const nestedAdditional = (per90Stats as any).additional;
        if (nestedAdditional && typeof nestedAdditional === 'object') {
          per90Stats = Object.fromEntries(
            Object.entries(nestedAdditional).filter(([_, v]) => typeof v === 'number' && Number.isFinite(v))
          ) as Record<string, number>;
        }
      }
      
      // Build result object
      results.push({
        id: playerId,
        name: player.name,
        team: teamName,
        minutes: profile.metrics?.totals?.minutes || 0,
        per90: per90Stats,
        foot: player.foot,
        positions: player.positions,
      });
    }
    
    return results;
  },
});

/**
 * Get role definitions from a tactic
 * 
 * Fetches tactic configuration and extracts the information
 * needed for fit calculation.
 * 
 * @param tacticId - Tactic ID
 * @returns Tactic fit data
 */
export const getTacticRoles = query({
  args: {
    tacticId: v.id("tactics"),
  },
  handler: async (ctx, args): Promise<TacticFitData> => {
    const tactic = await ctx.db.get(args.tacticId);
    
    if (!tactic) {
      throw new Error(`Tactic ${args.tacticId} not found`);
    }
    
    return {
      formation: tactic.formation,
      sliders: tactic.sliders,
      roles: tactic.roles.map(r => ({
        id: r.id,
        label: r.label,
        position: r.position,
      })),
    };
  },
});

/**
 * Get all players with per90 stats for a season
 * 
 * Useful for populating the player market/bench.
 * 
 * @param seasonId - Season ID
 * @param teamId - Optional team ID to filter by squad
 * @param limit - Maximum number of results
 * @returns Array of player fit data
 */
export const getAllPlayersForSeason = query({
  args: {
    seasonId: v.id("seasons"),
    teamId: v.optional(v.id("teams")),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<PlayerFitData[]> => {
    const results: PlayerFitData[] = [];
    const maxResults = args.limit || 100;
    
    // Query profiles for the season
    const profiles = args.teamId
      ? await ctx.db
          .query("profiles")
          .withIndex("by_team_season", (q) =>
            q.eq("teamId", args.teamId).eq("seasonId", args.seasonId)
          )
          .take(maxResults)
      : await ctx.db
          .query("profiles")
          .withIndex("by_season", (q) => q.eq("seasonId", args.seasonId))
          .take(maxResults);
    
    for (const profile of profiles) {
      // Skip if no per90 stats
      if (!profile.metrics?.per90) {
        continue;
      }
      
      // Get player metadata
      const player = await ctx.db.get(profile.playerId);
      if (!player) {
        continue;
      }
      
      // Get team name if available
      let teamName = "";
      if (profile.teamId) {
        const team = await ctx.db.get(profile.teamId);
        teamName = team?.name || "";
      }
      
      results.push({
        id: profile.playerId,
        name: player.name,
        team: teamName,
        minutes: profile.metrics.totals.minutes,
        per90: profile.metrics.per90,
        foot: player.foot,
        positions: player.positions,
      });
    }
    
    return results;
  },
});

/**
 * Get player fit data by profile ID
 * 
 * Useful when you already have the profile ID from a canvas/assignment.
 * 
 * @param profileId - Profile ID
 * @returns Player fit data or null
 */
export const getPlayerForFitByProfile = query({
  args: {
    profileId: v.id("profiles"),
  },
  handler: async (ctx, args): Promise<PlayerFitData | null> => {
    const profile = await ctx.db.get(args.profileId);
    
    if (!profile) {
      console.warn(`[getFitData] Profile ${args.profileId} not found`);
      return null;
    }
    
    if (!profile.metrics?.per90) {
      console.warn(`[getFitData] No per90 stats for profile ${args.profileId}`);
      return null;
    }
    
    // Get player metadata
    const player = await ctx.db.get(profile.playerId);
    if (!player) {
      console.warn(`[getFitData] Player ${profile.playerId} not found for profile ${args.profileId}`);
      return null;
    }
    
    // Get team name if available
    let teamName = "";
    if (profile.teamId) {
      const team = await ctx.db.get(profile.teamId);
      teamName = team?.name || "";
    }
    
    return {
      id: profile.playerId,
      name: player.name,
      team: teamName,
      minutes: profile.metrics.totals.minutes,
      per90: profile.metrics.per90,
      foot: player.foot,
      positions: player.positions,
    };
  },
});

/**
 * Get team's default tactic
 * 
 * Fetches the tactic associated with a team.
 * 
 * @param teamId - Team ID
 * @returns Tactic fit data or null
 */
export const getTeamTactic = query({
  args: {
    teamId: v.id("teams"),
  },
  handler: async (ctx, args): Promise<TacticFitData | null> => {
    const team = await ctx.db.get(args.teamId);
    
    if (!team) {
      throw new Error(`Team ${args.teamId} not found`);
    }
    
    if (!team.tacticId) {
      console.warn(`[getFitData] Team ${team.name} has no tactic assigned`);
      return null;
    }
    
    const tactic = await ctx.db.get(team.tacticId);
    
    if (!tactic) {
      console.warn(`[getFitData] Tactic ${team.tacticId} not found for team ${team.name}`);
      return null;
    }
    
    return {
      formation: tactic.formation,
      sliders: tactic.sliders,
      roles: tactic.roles.map(r => ({
        id: r.id,
        label: r.label,
        position: r.position,
      })),
    };
  },
});

/**
 * Get position baseline stats
 * 
 * Calculates average, median, and distribution stats for all players in a position.
 * Used for percentile calculation and missing data estimation.
 * 
 * @param position - Position to get baseline for (e.g., "CB", "CM", "CF")
 * @param seasonId - Season ID
 * @returns Position baseline stats
 */
export const getPositionBaseline = query({
  args: {
    position: v.string(),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args): Promise<{
    position: string;
    stats: Record<string, number>;
    medians: Record<string, number>;
    distributions: Record<string, {
      min: number;
      max: number;
      p25: number;
      p50: number;
      p75: number;
      p90: number;
    }>;
    playerCount: number;
  }> => {
    // Get all players with this position
    const allPlayers = await ctx.db.query("players").collect();
    const playersInPosition = allPlayers.filter(p => 
      p.positions?.includes(args.position)
    );
    
    if (playersInPosition.length === 0) {
      return {
        position: args.position,
        stats: {},
        medians: {},
        distributions: {},
        playerCount: 0,
      };
    }
    
    // Get profiles for these players
    const playerStats: Array<{ stats: Record<string, number> }> = [];
    
    for (const player of playersInPosition) {
      const profile = await ctx.db
        .query("profiles")
        .withIndex("by_player_season", (q) =>
          q.eq("playerId", player._id).eq("seasonId", args.seasonId)
        )
        .first();
      
      if (!profile?.metrics?.per90) continue;
      
      // Extract per90 stats (same logic as getPlayersForFit)
      const per90Obj = profile.metrics.per90;
      const additional = per90Obj && typeof per90Obj === 'object' ? (per90Obj as any).additional : undefined;
      
      let per90Stats: Record<string, number>;
      if (additional && typeof additional === 'object' && !Array.isArray(additional) && additional !== null) {
        per90Stats = Object.fromEntries(
          Object.entries(additional).filter(([_, v]) => typeof v === 'number' && Number.isFinite(v))
        ) as Record<string, number>;
      } else {
        const metadataKeys = ['additional', 'assists', 'goals'];
        per90Stats = Object.fromEntries(
          Object.entries(per90Obj || {}).filter(
            ([k, v]) => !metadataKeys.includes(k) && typeof v === 'number' && Number.isFinite(v)
          )
        ) as Record<string, number>;
      }
      
      // Add direct stats (goals, assists)
      if (per90Obj.goals !== undefined) per90Stats['goals'] = per90Obj.goals;
      if (per90Obj.assists !== undefined) per90Stats['assists'] = per90Obj.assists;
      
      playerStats.push({ stats: per90Stats });
    }
    
    if (playerStats.length === 0) {
      return {
        position: args.position,
        stats: {},
        medians: {},
        distributions: {},
        playerCount: 0,
      };
    }
    
    // Calculate baseline stats
    const allStatKeys = new Set<string>();
    for (const player of playerStats) {
      Object.keys(player.stats).forEach(key => allStatKeys.add(key));
    }
    
    const stats: Record<string, number> = {};
    const medians: Record<string, number> = {};
    const distributions: Record<string, any> = {};
    
    for (const statKey of allStatKeys) {
      const values = playerStats
        .map(p => p.stats[statKey])
        .filter(v => v !== undefined && Number.isFinite(v))
        .sort((a, b) => a - b);
      
      if (values.length === 0) continue;
      
      // Average
      const sum = values.reduce((a, b) => a + b, 0);
      stats[statKey] = sum / values.length;
      
      // Median
      const mid = Math.floor(values.length / 2);
      medians[statKey] = values.length % 2 === 0
        ? (values[mid - 1] + values[mid]) / 2
        : values[mid];
      
      // Distribution percentiles
      distributions[statKey] = {
        min: values[0],
        max: values[values.length - 1],
        p25: values[Math.floor(values.length * 0.25)],
        p50: medians[statKey],
        p75: values[Math.floor(values.length * 0.75)],
        p90: values[Math.floor(values.length * 0.90)],
      };
    }
    
    return {
      position: args.position,
      stats,
      medians,
      distributions,
      playerCount: playerStats.length,
    };
  },
});

/**
 * Get position baseline stats (simplified version for quick lookup)
 * Returns just the stats object for use in calculations
 */
/**
 * Get position baseline stats (simplified version for quick lookup)
 * Returns just the stats object for use in calculations
 * 
 * Note: This is a simplified version that just returns the stats from getPositionBaseline
 */
export const getPositionBaselineStats = query({
  args: {
    position: v.string(),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args): Promise<Record<string, number>> => {
    // Use the same implementation as getPositionBaseline but just return stats
    const allPlayers = await ctx.db.query("players").collect();
    const playersInPosition = allPlayers.filter(p => 
      p.positions?.includes(args.position)
    );
    
    if (playersInPosition.length === 0) {
      return {};
    }
    
    const playerStats: Array<{ stats: Record<string, number> }> = [];
    
    for (const player of playersInPosition) {
      const profile = await ctx.db
        .query("profiles")
        .withIndex("by_player_season", (q) =>
          q.eq("playerId", player._id).eq("seasonId", args.seasonId)
        )
        .first();
      
      if (!profile?.metrics?.per90) continue;
      
      const per90Obj = profile.metrics.per90;
      const additional = per90Obj && typeof per90Obj === 'object' ? (per90Obj as any).additional : undefined;
      
      let per90Stats: Record<string, number>;
      if (additional && typeof additional === 'object' && !Array.isArray(additional) && additional !== null) {
        per90Stats = Object.fromEntries(
          Object.entries(additional).filter(([_, v]) => typeof v === 'number' && Number.isFinite(v))
        ) as Record<string, number>;
      } else {
        const metadataKeys = ['additional', 'assists', 'goals'];
        per90Stats = Object.fromEntries(
          Object.entries(per90Obj || {}).filter(
            ([k, v]) => !metadataKeys.includes(k) && typeof v === 'number' && Number.isFinite(v)
          )
        ) as Record<string, number>;
      }
      
      if (per90Obj.goals !== undefined) per90Stats['goals'] = per90Obj.goals;
      if (per90Obj.assists !== undefined) per90Stats['assists'] = per90Obj.assists;
      
      playerStats.push({ stats: per90Stats });
    }
    
    if (playerStats.length === 0) {
      return {};
    }
    
    const allStatKeys = new Set<string>();
    for (const player of playerStats) {
      Object.keys(player.stats).forEach(key => allStatKeys.add(key));
    }
    
    const stats: Record<string, number> = {};
    
    for (const statKey of allStatKeys) {
      const values = playerStats
        .map(p => p.stats[statKey])
        .filter(v => v !== undefined && Number.isFinite(v))
        .sort((a, b) => a - b);
      
      if (values.length === 0) continue;
      
      const sum = values.reduce((a, b) => a + b, 0);
      stats[statKey] = sum / values.length;
    }
    
    return stats;
  },
});

/**
 * Get players for percentile calculation
 * 
 * Returns all players in a position with their stats for percentile calculation.
 * 
 * @param position - Position to get players for
 * @param seasonId - Season ID
 * @returns Array of players with their stats
 */
export const getPlayersForPercentiles = query({
  args: {
    position: v.string(),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args): Promise<Array<{ stats: Record<string, number> }>> => {
    // Get all players with this position
    const allPlayers = await ctx.db.query("players").collect();
    const playersInPosition = allPlayers.filter(p => 
      p.positions?.includes(args.position)
    );
    
    const results: Array<{ stats: Record<string, number> }> = [];
    
    for (const player of playersInPosition) {
      const profile = await ctx.db
        .query("profiles")
        .withIndex("by_player_season", (q) =>
          q.eq("playerId", player._id).eq("seasonId", args.seasonId)
        )
        .first();
      
      if (!profile?.metrics?.per90) continue;
      
      // Extract per90 stats
      const per90Obj = profile.metrics.per90;
      const additional = per90Obj && typeof per90Obj === 'object' ? (per90Obj as any).additional : undefined;
      
      let per90Stats: Record<string, number>;
      if (additional && typeof additional === 'object' && !Array.isArray(additional) && additional !== null) {
        per90Stats = Object.fromEntries(
          Object.entries(additional).filter(([_, v]) => typeof v === 'number' && Number.isFinite(v))
        ) as Record<string, number>;
      } else {
        const metadataKeys = ['additional', 'assists', 'goals'];
        per90Stats = Object.fromEntries(
          Object.entries(per90Obj || {}).filter(
            ([k, v]) => !metadataKeys.includes(k) && typeof v === 'number' && Number.isFinite(v)
          )
        ) as Record<string, number>;
      }
      
      // Add direct stats
      if (per90Obj.goals !== undefined) per90Stats['goals'] = per90Obj.goals;
      if (per90Obj.assists !== undefined) per90Stats['assists'] = per90Obj.assists;
      
      results.push({ stats: per90Stats });
    }
    
    return results;
  },
});

