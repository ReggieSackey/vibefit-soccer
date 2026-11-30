/**
 * Players - CRUD operations
 * 
 * Core functions for managing player identity data.
 * Used by: Data imports, AI search, UI player lists
 */

import { v } from "convex/values";
import { query, mutation } from "./_generated/server";

/**
 * List all players
 * Optional pagination for large datasets
 */
export const list = query({
  args: {
    limit: v.optional(v.number()),
    offset: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    let q = ctx.db.query("players");
    
    if (args.offset) {
      // Note: Convex doesn't have built-in offset, so we'll use cursor-based pagination
      // For now, we'll just collect and slice (optimize later with cursor)
      const all = await q.collect();
      const start = args.offset || 0;
      const end = args.limit ? start + args.limit : undefined;
      return all.slice(start, end);
    }
    
    if (args.limit) {
      return await q.take(args.limit);
    }
    
    return await q.collect();
  },
});

/**
 * Get a player by ID
 */
export const get = query({
  args: { id: v.id("players") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

/**
 * Search players by name
 * Uses the search index defined in schema
 */
export const searchByName = query({
  args: {
    searchTerm: v.string(),
    positions: v.optional(v.array(v.string())), // Filter by position
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    let results = await ctx.db
      .query("players")
      .withSearchIndex("search_name", (q) => 
        q.search("name", args.searchTerm)
      );
    
    // Apply position filter if provided
    if (args.positions && args.positions.length > 0) {
      const collected = await results.collect();
      return collected.filter((player) =>
        args.positions!.some((pos) => player.positions.includes(pos))
      );
    }
    
    if (args.limit) {
      return await results.take(args.limit);
    }
    
    return await results.collect();
  },
});

/**
 * Get player by external ID
 * Critical for data import - prevents duplicate players
 */
export const getByExternalId = query({
  args: {
    source: v.string(),
    externalId: v.string(),
  },
  handler: async (ctx, args) => {
    // Since we can't directly query array elements with indexes efficiently,
    // we'll filter in-memory (this can be optimized with a separate junction table later)
    const allPlayers = await ctx.db.query("players").collect();
    
    return allPlayers.find((player) =>
      player.external.some(
        (ext) => ext.source === args.source && ext.externalId === args.externalId
      )
    );
  },
});

/**
 * Create a new player
 */
export const create = mutation({
  args: {
    name: v.string(),
    dob: v.optional(v.string()),
    height: v.optional(v.string()),
    weight: v.optional(v.string()),
    foot: v.union(v.literal("L"), v.literal("R"), v.literal("B")),
    positions: v.array(v.string()),
    imageUrl: v.optional(v.string()),
    external: v.array(
      v.object({
        source: v.string(),
        externalId: v.string(),
      })
    ),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("players", args);
  },
});

/**
 * Update an existing player
 */
export const update = mutation({
  args: {
    id: v.id("players"),
    name: v.optional(v.string()),
    dob: v.optional(v.string()),
    height: v.optional(v.string()),
    weight: v.optional(v.string()),
    foot: v.optional(v.union(v.literal("L"), v.literal("R"), v.literal("B"))),
    positions: v.optional(v.array(v.string())),
    imageUrl: v.optional(v.string()),
    external: v.optional(
      v.array(
        v.object({
          source: v.string(),
          externalId: v.string(),
        })
      )
    ),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    
    // Remove undefined fields
    const cleanUpdates = Object.fromEntries(
      Object.entries(updates).filter(([_, v]) => v !== undefined)
    );
    
    await ctx.db.patch(id, cleanUpdates);
    return await ctx.db.get(id);
  },
});

/**
 * Delete a player
 * Note: This should probably check for related profiles first
 * and either cascade delete or prevent deletion
 */
export const remove = mutation({
  args: { id: v.id("players") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});

/**
 * Soft upsert from FBRef squad scrape — create if missing, refresh name/positions.
 * Foot defaults to B (unknown) until a richer identity scrape fills it in.
 */
export const ensureFromFbref = mutation({
  args: {
    fbrefId: v.string(),
    name: v.string(),
    positions: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const allPlayers = await ctx.db.query("players").collect();
    const existing = allPlayers.find((player) =>
      player.external.some(
        (ext) => ext.source === "fbref" && ext.externalId === args.fbrefId
      )
    );
    if (existing) {
      await ctx.db.patch(existing._id, {
        name: args.name,
        positions:
          args.positions.length > 0 ? args.positions : existing.positions,
      });
      return existing._id;
    }
    return await ctx.db.insert("players", {
      name: args.name,
      foot: "B",
      positions: args.positions.length > 0 ? args.positions : ["MF"],
      external: [{ source: "fbref", externalId: args.fbrefId }],
    });
  },
});

/**
 * Upsert - create or update based on external ID
 * This is the key function for data imports
 */
export const upsertByExternalId = mutation({
  args: {
    source: v.string(),
    externalId: v.string(),
    name: v.string(),
    dob: v.optional(v.string()),
    height: v.optional(v.string()),
    weight: v.optional(v.string()),
    foot: v.union(v.literal("L"), v.literal("R"), v.literal("B")),
    positions: v.array(v.string()),
    imageUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Check if player exists
    const allPlayers = await ctx.db.query("players").collect();
    const existing = allPlayers.find((player) =>
      player.external.some(
        (ext) => ext.source === args.source && ext.externalId === args.externalId
      )
    );
    
    if (existing) {
      // Update existing player
      await ctx.db.patch(existing._id, {
        name: args.name,
        dob: args.dob,
        height: args.height,
        weight: args.weight,
        foot: args.foot,
        positions: args.positions,
        imageUrl: args.imageUrl,
      });
      return existing._id;
    } else {
      // Create new player
      return await ctx.db.insert("players", {
        name: args.name,
        dob: args.dob,
        height: args.height,
        weight: args.weight,
        foot: args.foot,
        positions: args.positions,
        imageUrl: args.imageUrl,
        external: [
          {
            source: args.source,
            externalId: args.externalId,
          },
        ],
      });
    }
  },
});

