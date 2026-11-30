/**
 * Profiles - CRUD operations
 * 
 * Core of the vibe system - player performance data for specific seasons.
 * Contains metrics, vibe vectors, and archetype weights.
 * 
 * Used by: Fit calculations, AI prompts, data imports, vibe computation
 */

import { v } from "convex/values";
import { query, mutation } from "./_generated/server";

/**
 * Get a profile by ID
 */
export const get = query({
  args: { id: v.id("profiles") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

/**
 * Get all profiles for a player
 * Returns all seasons for this player, useful for tracking development
 */
export const getByPlayer = query({
  args: { playerId: v.id("players") },
  handler: async (ctx, args) => {
    const profiles = await ctx.db
      .query("profiles")
      .withIndex("by_player", (q) => q.eq("playerId", args.playerId))
      .collect();
    
    // Enrich with season data
    return await Promise.all(
      profiles.map(async (profile) => {
        const season = await ctx.db.get(profile.seasonId);
        return { ...profile, season };
      })
    );
  },
});

/**
 * Get all profiles for a season
 * Returns all players in this season, useful for league-wide analysis
 */
export const getBySeason = query({
  args: { 
    seasonId: v.id("seasons"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const q = ctx.db
      .query("profiles")
      .withIndex("by_season", (q) => q.eq("seasonId", args.seasonId));
    
    if (args.limit) {
      return await q.take(args.limit);
    }
    
    return await q.collect();
  },
});

/**
 * Get a specific profile by player and season
 * This is the most common lookup - "get player X's stats for season Y"
 */
export const getByPlayerSeason = query({
  args: {
    playerId: v.id("players"),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("profiles")
      .withIndex("by_player_season", (q) =>
        q.eq("playerId", args.playerId).eq("seasonId", args.seasonId)
      )
      .first();
  },
});

/**
 * Get profiles with vibe vectors computed
 * Useful for filtering to only "ready" profiles for fit calculations
 */
export const getWithVibes = query({
  args: {
    seasonId: v.optional(v.id("seasons")),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    let profiles;
    
    if (args.seasonId) {
      const q = ctx.db
        .query("profiles")
        .withIndex("by_season", (q) => q.eq("seasonId", args.seasonId!));
      profiles = args.limit ? await q.take(args.limit) : await q.collect();
    } else {
      const q = ctx.db.query("profiles");
      profiles = args.limit ? await q.take(args.limit) : await q.collect();
    }
    
    // Filter to profiles with vibe vectors
    return profiles.filter((p) => p.vibe && p.vibe.vector && p.vibe.vector.length > 0);
  },
});

/**
 * Search profiles by player name
 * Combines player search with profile lookup
 */
export const searchByPlayerName = query({
  args: {
    searchTerm: v.string(),
    seasonId: v.optional(v.id("seasons")),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    // Search players first
    const players = await ctx.db
      .query("players")
      .withSearchIndex("search_name", (q) => 
        q.search("name", args.searchTerm)
      )
      .take(args.limit || 20);
    
    // Get profiles for these players
    const profiles = await Promise.all(
      players.map(async (player) => {
        let q = ctx.db
          .query("profiles")
          .withIndex("by_player", (q) => q.eq("playerId", player._id));
        
        if (args.seasonId) {
          // Get specific season
          return await q
            .filter((q) => q.eq(q.field("seasonId"), args.seasonId))
            .first();
        } else {
          // Get most recent season
          const allProfiles = await q.collect();
          return allProfiles.length > 0 ? allProfiles[0] : null;
        }
      })
    );
    
    // Filter out nulls and enrich with player data
    return await Promise.all(
      profiles
        .filter((p) => p !== null)
        .map(async (profile) => {
          const player = await ctx.db.get(profile!.playerId);
          return { ...profile, player };
        })
    );
  },
});

/**
 * Create a new profile
 * Used by data import pipeline
 */
export const create = mutation({
  args: {
    playerId: v.id("players"),
    seasonId: v.id("seasons"),
    teamId: v.optional(v.id("teams")), // Optional team assignment
    metrics: v.object({
      totals: v.object({
        minutes: v.number(),
        appearances: v.number(),
        goals: v.number(),
        assists: v.number(),
        additional: v.optional(v.any()),
      }),
      per90: v.any(), // Flexible schema for different stat sources
      zScores: v.optional(v.any()),
    }),
    // Note: vibe is computed separately via vibes:computeVibeForProfile
  },
  handler: async (ctx, args) => {
    // Check for duplicate
    const existing = await ctx.db
      .query("profiles")
      .withIndex("by_player_season", (q) =>
        q.eq("playerId", args.playerId).eq("seasonId", args.seasonId)
      )
      .first();
    
    if (existing) {
      throw new Error(
        `Profile for player ${args.playerId} in season ${args.seasonId} already exists`
      );
    }
    
    return await ctx.db.insert("profiles", args);
  },
});

/**
 * Update profile metrics
 * Used when reimporting or correcting data
 */
export const updateMetrics = mutation({
  args: {
    id: v.id("profiles"),
    metrics: v.object({
      totals: v.optional(v.any()),
      per90: v.optional(v.any()),
      zScores: v.optional(v.any()),
    }),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) {
      throw new Error(`Profile ${args.id} not found`);
    }
    
    // Merge metrics
    const updatedMetrics = {
      ...existing.metrics,
      ...args.metrics,
    };
    
    await ctx.db.patch(args.id, {
      metrics: updatedMetrics,
    });
    
    return await ctx.db.get(args.id);
  },
});

/**
 * Update vibe vector
 * Used by vibe computation pipeline (Phase 2)
 */
export const updateVibe = mutation({
  args: {
    id: v.id("profiles"),
    vector: v.array(v.number()),
    archetypes: v.any(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      vibe: {
        vector: args.vector,
        vibeScores: [], // Deprecated - use vibes:computeVibeForProfile instead
        archetypes: args.archetypes,
        computed: { computedAt: Date.now() },
      },
    });
    
    return await ctx.db.get(args.id);
  },
});

/**
 * Ensure a season profile exists and is linked to the current club (squad sync).
 * Creates a zeroed shell if the player is new to the season.
 */
export const ensureTeamLink = mutation({
  args: {
    playerId: v.id("players"),
    seasonId: v.id("seasons"),
    teamId: v.id("teams"),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("profiles")
      .withIndex("by_player_season", (q) =>
        q.eq("playerId", args.playerId).eq("seasonId", args.seasonId)
      )
      .first();
    if (existing) {
      if (existing.teamId !== args.teamId) {
        await ctx.db.patch(existing._id, { teamId: args.teamId });
      }
      return existing._id;
    }
    return await ctx.db.insert("profiles", {
      playerId: args.playerId,
      seasonId: args.seasonId,
      teamId: args.teamId,
      metrics: {
        totals: { minutes: 0, appearances: 0, goals: 0, assists: 0 },
        per90: {},
      },
    });
  },
});

/**
 * Upsert profile by player and season
 * Critical for data imports - create or update
 */
export const upsertByPlayerSeason = mutation({
  args: {
    playerId: v.id("players"),
    seasonId: v.id("seasons"),
    teamId: v.optional(v.id("teams")),
    metrics: v.object({
      totals: v.object({
        minutes: v.number(),
        appearances: v.number(),
        goals: v.number(),
        assists: v.number(),
        additional: v.optional(v.any()),
      }),
      per90: v.any(),
      zScores: v.optional(v.any()),
    }),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("profiles")
      .withIndex("by_player_season", (q) =>
        q.eq("playerId", args.playerId).eq("seasonId", args.seasonId)
      )
      .first();
    
    if (existing) {
      // Update metrics and teamId, preserve vibe if it exists
      await ctx.db.patch(existing._id, {
        metrics: args.metrics,
        ...(args.teamId && { teamId: args.teamId }),
      });
      return existing._id;
    } else {
      // Create new
      return await ctx.db.insert("profiles", {
        playerId: args.playerId,
        seasonId: args.seasonId,
        ...(args.teamId && { teamId: args.teamId }),
        metrics: args.metrics,
      });
    }
  },
});

/**
 * Delete a profile
 */
export const remove = mutation({
  args: { id: v.id("profiles") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});

/**
 * Batch get profiles by IDs
 * Useful for canvas rendering with multiple players
 */
export const batchGet = query({
  args: {
    ids: v.array(v.id("profiles")),
  },
  handler: async (ctx, args) => {
    return await Promise.all(
      args.ids.map((id) => ctx.db.get(id))
    );
  },
});

/**
 * List all profiles for a season with player data joined
 * Used by FBRef importer for matching
 */
export const listBySeason = query({
  args: {
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args) => {
    const profiles = await ctx.db
      .query("profiles")
      .withIndex("by_season", (q) => q.eq("seasonId", args.seasonId))
      .collect();
    
    // Enrich with player data
    return await Promise.all(
      profiles.map(async (profile) => {
        const player = await ctx.db.get(profile.playerId);
        return { ...profile, player };
      })
    );
  },
});

/**
 * Update per90 stats for a profile
 * Used by FBRef importer
 */
export const updatePer90Stats = mutation({
  args: {
    playerId: v.id("players"),
    seasonId: v.id("seasons"),
    per90Stats: v.any(),
    mode: v.optional(v.union(v.literal("safe"), v.literal("force"))),
  },
  handler: async (ctx, args) => {
    const mode = args.mode || "safe";

    // Find existing profile
    const existing = await ctx.db
      .query("profiles")
      .withIndex("by_player_season", (q) =>
        q.eq("playerId", args.playerId).eq("seasonId", args.seasonId)
      )
      .first();

    if (!existing) {
      throw new Error(
        `No profile found for player ${args.playerId} in season ${args.seasonId}`
      );
    }

    // Merge or replace per90 stats
    let updatedPer90;
    if (mode === "safe" && existing.metrics.per90) {
      // Safe mode: merge with existing per90 data
      updatedPer90 = {
        ...existing.metrics.per90,
        ...args.per90Stats,
      };
    } else {
      // Force mode or no existing per90: replace completely
      updatedPer90 = args.per90Stats;
    }

    // Update profile
    await ctx.db.patch(existing._id, {
      metrics: {
        ...existing.metrics,
        per90: updatedPer90,
      },
    });

    return existing._id;
  },
});

