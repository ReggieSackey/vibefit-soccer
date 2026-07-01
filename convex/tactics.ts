/**
 * Tactics - CRUD operations
 * 
 * Manager tactical setups with role definitions and style sliders.
 * Used by: Canvas creation, fit calculations, manager presets, AI prompts
 */

import { v } from "convex/values";
import { query, mutation } from "./_generated/server";

/**
 * List all tactics
 * Optionally filter by formation or manager
 */
export const list = query({
  args: {
    formation: v.optional(v.string()),
    managerId: v.optional(v.id("managers")),
  },
  handler: async (ctx, args) => {
    if (args.managerId) {
      return await ctx.db
        .query("tactics")
        .withIndex("by_manager", (q) => q.eq("managerId", args.managerId!))
        .collect();
    } else if (args.formation) {
      const all = await ctx.db.query("tactics").collect();
      return all.filter((t) => t.formation === args.formation);
    }
    
    return await ctx.db.query("tactics").collect();
  },
});

/**
 * Get a tactic by ID
 */
export const get = query({
  args: { id: v.id("tactics") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

/**
 * Get tactics by team
 */
export const getByTeam = query({
  args: { teamId: v.id("teams") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("tactics")
      .withIndex("by_team", (q) => q.eq("teamId", args.teamId))
      .collect();
  },
});

/**
 * Search tactics by name or manager
 */
export const search = query({
  args: {
    searchTerm: v.string(),
    formation: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    let results = await ctx.db
      .query("tactics")
      .withSearchIndex("search_tactics", (q) => 
        q.search("name", args.searchTerm)
      );
    
    if (args.limit) {
      return await results.take(args.limit);
    }
    
    return await results.collect();
  },
});

/**
 * Get tactics by manager
 * Returns all tactical variations for a specific manager
 */
export const getByManager = query({
  args: { managerId: v.id("managers") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("tactics")
      .withIndex("by_manager", (q) => q.eq("managerId", args.managerId))
      .collect();
  },
});

/**
 * Get tactics by formation
 * Returns all tactical setups using this formation
 */
export const getByFormation = query({
  args: { formation: v.string() },
  handler: async (ctx, args) => {
    const all = await ctx.db.query("tactics").collect();
    return all.filter((t) => t.formation === args.formation);
  },
});

/**
 * Create a new tactic
 */
export const create = mutation({
  args: {
    name: v.string(),
    managerId: v.optional(v.id("managers")),
    teamId: v.optional(v.id("teams")),
    formation: v.string(),
    sliders: v.any(), // Support both simple and detailed tactical data
    inPossessionShape: v.optional(v.string()),
    outOfPossessionShape: v.optional(v.string()),
    roles: v.array(
      v.object({
        id: v.string(),
        position: v.string(),
        label: v.string(),
        expectedVibe: v.optional(v.array(v.number())),
        keyAttributes: v.array(v.string()),
        defaultX: v.number(),
        defaultY: v.number(),
      })
    ),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Validate sliders (support both simple and detailed formats)
    const validateSlider = (obj: any, path: string = "") => {
      Object.entries(obj).forEach(([key, value]) => {
        if (typeof value === "number") {
          if (value < 0 || value > 1) {
            throw new Error(`Slider ${path}${key} must be between 0 and 1`);
          }
        } else if (typeof value === "object" && value !== null) {
          validateSlider(value, `${path}${key}.`);
        }
      });
    };
    
    // Validate _meta field separately (raw stats, not normalized)
    const validateMeta = (meta: any) => {
      if (!meta) return;
      
      // Validate structure exists
      if (meta.competitionBreakdown) {
        if (typeof meta.competitionBreakdown !== 'object') {
          throw new Error("_meta.competitionBreakdown must be an object");
        }
      }
      
      if (meta.inferenceRatios) {
        if (typeof meta.inferenceRatios !== 'object') {
          throw new Error("_meta.inferenceRatios must be an object");
        }
      }
      
      if (meta.composite) {
        if (typeof meta.composite !== 'object') {
          throw new Error("_meta.composite must be an object");
        }
      }
    };
    
    if (args.sliders) {
      // Validate normalized sliders (excluding _meta)
      const { _meta, ...normalizedSliders } = args.sliders;
      validateSlider(normalizedSliders);
      
      // Validate _meta structure if present
      if (_meta) {
        validateMeta(_meta);
      }
    }
    
    // Validate role positions are in range [0, 1]
    args.roles.forEach((role) => {
      if (role.defaultX < 0 || role.defaultX > 1) {
        throw new Error(`Role ${role.id} defaultX must be between 0 and 1`);
      }
      if (role.defaultY < 0 || role.defaultY > 1) {
        throw new Error(`Role ${role.id} defaultY must be between 0 and 1`);
      }
    });
    
    return await ctx.db.insert("tactics", args);
  },
});

/**
 * Update a tactic
 */
export const update = mutation({
  args: {
    id: v.id("tactics"),
    name: v.optional(v.string()),
    managerId: v.optional(v.id("managers")),
    teamId: v.optional(v.id("teams")),
    formation: v.optional(v.string()),
    sliders: v.optional(v.any()), // Support both simple and detailed tactical data
    inPossessionShape: v.optional(v.string()),
    outOfPossessionShape: v.optional(v.string()),
    roles: v.optional(
      v.array(
        v.object({
          id: v.string(),
          position: v.string(),
          label: v.string(),
          expectedVibe: v.optional(v.array(v.number())),
          keyAttributes: v.array(v.string()),
          defaultX: v.number(),
          defaultY: v.number(),
        })
      )
    ),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    
    // Remove undefined fields
    const cleanUpdates = Object.fromEntries(
      Object.entries(updates).filter(([_, v]) => v !== undefined)
    );
    
    // Validate sliders if provided
    if (cleanUpdates.sliders) {
      Object.entries(cleanUpdates.sliders).forEach(([key, value]) => {
        if (typeof value === "number" && (value < 0 || value > 1)) {
          throw new Error(`Slider ${key} must be between 0 and 1`);
        }
      });
    }
    
    await ctx.db.patch(id, cleanUpdates);
    return await ctx.db.get(id);
  },
});

/**
 * Delete a tactic
 * Note: Should check if any canvases reference this tactic
 */
export const remove = mutation({
  args: { id: v.id("tactics") },
  handler: async (ctx, args) => {
    // Check for dependent canvases
    const canvases = await ctx.db
      .query("canvases")
      .withIndex("by_tactic", (q) => q.eq("tacticId", args.id))
      .first();
    
    if (canvases) {
      throw new Error(
        "Cannot delete tactic that is used by canvases. Delete canvases first."
      );
    }
    
    await ctx.db.delete(args.id);
  },
});

/**
 * Clone a tactic with a new name
 * Useful for creating variations
 */
export const clone = mutation({
  args: {
    id: v.id("tactics"),
    newName: v.string(),
  },
  handler: async (ctx, args) => {
    const original = await ctx.db.get(args.id);
    if (!original) {
      throw new Error(`Tactic ${args.id} not found`);
    }
    
    const { _id, _creationTime, ...tacticData } = original;
    
    return await ctx.db.insert("tactics", {
      ...tacticData,
      name: args.newName,
    });
  },
});

