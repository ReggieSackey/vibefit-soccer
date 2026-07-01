/**
 * Canvases - CRUD operations
 * 
 * User workspaces for exploring player-tactic fits.
 * Stores player placements, custom positions, and synergy edges.
 * 
 * Used by: UI state management, sharing, saving/loading explorations
 */

import { v } from "convex/values";
import { query, mutation } from "./_generated/server";

/**
 * List all canvases
 * Optionally filter by tactic
 */
export const list = query({
  args: {
    tacticId: v.optional(v.id("tactics")),
    limit: v.optional(v.number()),
    sortBy: v.optional(v.union(v.literal("created"), v.literal("updated"))),
  },
  handler: async (ctx, args) => {
    let q;
    
    if (args.tacticId) {
      q = ctx.db
        .query("canvases")
        .withIndex("by_tactic", (q) => q.eq("tacticId", args.tacticId!));
    } else if (args.sortBy === "created") {
      q = ctx.db.query("canvases").withIndex("by_created");
    } else if (args.sortBy === "updated") {
      q = ctx.db.query("canvases").withIndex("by_updated");
    } else {
      q = ctx.db.query("canvases");
    }
    
    if (args.limit) {
      return await q.take(args.limit);
    }
    
    return await q.collect();
  },
});

/**
 * Get a canvas by ID
 * Enriched with tactic data
 */
export const get = query({
  args: { id: v.id("canvases") },
  handler: async (ctx, args) => {
    const canvas = await ctx.db.get(args.id);
    if (!canvas) return null;
    
    const tactic = await ctx.db.get(canvas.tacticId);
    
    return { ...canvas, tactic };
  },
});

/**
 * Get canvas with full player and profile data
 * Used for rendering the canvas with all necessary info
 */
export const getWithPlayers = query({
  args: { id: v.id("canvases") },
  handler: async (ctx, args) => {
    const canvas = await ctx.db.get(args.id);
    if (!canvas) return null;
    
    const tactic = await ctx.db.get(canvas.tacticId);
    
    // Enrich placements with player and profile data
    const enrichedPlacements = await Promise.all(
      canvas.placements.map(async (placement) => {
        if (!placement.playerId || !placement.profileId) {
          return { ...placement, player: null, profile: null };
        }
        
        const player = await ctx.db.get(placement.playerId);
        const profile = await ctx.db.get(placement.profileId);
        
        return { ...placement, player, profile };
      })
    );
    
    return {
      ...canvas,
      tactic,
      placements: enrichedPlacements,
    };
  },
});

/**
 * Get canvases by tactic
 */
export const getByTactic = query({
  args: { tacticId: v.id("tactics") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("canvases")
      .withIndex("by_tactic", (q) => q.eq("tacticId", args.tacticId))
      .collect();
  },
});

/**
 * Get recent canvases
 * Useful for "continue working" UI
 */
export const getRecent = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("canvases")
      .withIndex("by_updated")
      .order("desc")
      .take(args.limit || 10);
  },
});

/**
 * Create a new canvas
 */
export const create = mutation({
  args: {
    name: v.string(),
    tacticId: v.id("tactics"),
  },
  handler: async (ctx, args) => {
    // Get tactic to initialize placements with default positions
    const tactic = await ctx.db.get(args.tacticId);
    if (!tactic) {
      throw new Error(`Tactic ${args.tacticId} not found`);
    }
    
    // Initialize empty placements for each role
    const placements = tactic.roles.map((role) => ({
      roleId: role.id,
      playerId: undefined,
      profileId: undefined,
      x: role.defaultX,
      y: role.defaultY,
      fitScore: undefined,
    }));
    
    const now = Date.now();
    
    return await ctx.db.insert("canvases", {
      name: args.name,
      tacticId: args.tacticId,
      placements,
      edges: [],
      createdAt: now,
      updatedAt: now,
    });
  },
});

/**
 * Update canvas metadata
 */
export const updateMetadata = mutation({
  args: {
    id: v.id("canvases"),
    name: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const updates: any = {
      updatedAt: Date.now(),
    };
    
    if (args.name) {
      updates.name = args.name;
    }
    
    await ctx.db.patch(args.id, updates);
    return await ctx.db.get(args.id);
  },
});

/**
 * Place a player in a role
 * Updates a specific placement
 */
export const placePlayer = mutation({
  args: {
    canvasId: v.id("canvases"),
    roleId: v.string(),
    playerId: v.optional(v.id("players")),
    profileId: v.optional(v.id("profiles")),
    x: v.optional(v.number()),
    y: v.optional(v.number()),
    fitScore: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const canvas = await ctx.db.get(args.canvasId);
    if (!canvas) {
      throw new Error(`Canvas ${args.canvasId} not found`);
    }
    
    // Find and update the placement
    const updatedPlacements = canvas.placements.map((placement) => {
      if (placement.roleId === args.roleId) {
        return {
          ...placement,
          playerId: args.playerId ?? placement.playerId,
          profileId: args.profileId ?? placement.profileId,
          x: args.x ?? placement.x,
          y: args.y ?? placement.y,
          fitScore: args.fitScore ?? placement.fitScore,
        };
      }
      return placement;
    });
    
    await ctx.db.patch(args.canvasId, {
      placements: updatedPlacements,
      updatedAt: Date.now(),
    });
    
    return await ctx.db.get(args.canvasId);
  },
});

/**
 * Remove a player from a role
 */
export const removePlayer = mutation({
  args: {
    canvasId: v.id("canvases"),
    roleId: v.string(),
  },
  handler: async (ctx, args) => {
    const canvas = await ctx.db.get(args.canvasId);
    if (!canvas) {
      throw new Error(`Canvas ${args.canvasId} not found`);
    }
    
    // Clear the placement
    const updatedPlacements = canvas.placements.map((placement) => {
      if (placement.roleId === args.roleId) {
        return {
          ...placement,
          playerId: undefined,
          profileId: undefined,
          fitScore: undefined,
        };
      }
      return placement;
    });
    
    await ctx.db.patch(args.canvasId, {
      placements: updatedPlacements,
      updatedAt: Date.now(),
    });
    
    return await ctx.db.get(args.canvasId);
  },
});

/**
 * Update player position
 * For when user drags a player to a new position
 */
export const updatePosition = mutation({
  args: {
    canvasId: v.id("canvases"),
    roleId: v.string(),
    x: v.number(),
    y: v.number(),
  },
  handler: async (ctx, args) => {
    const canvas = await ctx.db.get(args.canvasId);
    if (!canvas) {
      throw new Error(`Canvas ${args.canvasId} not found`);
    }
    
    const updatedPlacements = canvas.placements.map((placement) => {
      if (placement.roleId === args.roleId) {
        return { ...placement, x: args.x, y: args.y };
      }
      return placement;
    });
    
    await ctx.db.patch(args.canvasId, {
      placements: updatedPlacements,
      updatedAt: Date.now(),
    });
    
    return await ctx.db.get(args.canvasId);
  },
});

/**
 * Update synergy edges
 * For visualizing player chemistry/connections
 */
export const updateEdges = mutation({
  args: {
    canvasId: v.id("canvases"),
    edges: v.array(
      v.object({
        fromRoleId: v.string(),
        toRoleId: v.string(),
        weight: v.number(),
        type: v.optional(v.string()),
      })
    ),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.canvasId, {
      edges: args.edges,
      updatedAt: Date.now(),
    });
    
    return await ctx.db.get(args.canvasId);
  },
});

/**
 * Delete a canvas
 */
export const remove = mutation({
  args: { id: v.id("canvases") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});

/**
 * Clone a canvas with a new name
 * Useful for creating variations
 */
export const clone = mutation({
  args: {
    id: v.id("canvases"),
    newName: v.string(),
  },
  handler: async (ctx, args) => {
    const original = await ctx.db.get(args.id);
    if (!original) {
      throw new Error(`Canvas ${args.id} not found`);
    }
    
    const { _id, _creationTime, ...canvasData } = original;
    const now = Date.now();
    
    return await ctx.db.insert("canvases", {
      ...canvasData,
      name: args.newName,
      createdAt: now,
      updatedAt: now,
    });
  },
});

