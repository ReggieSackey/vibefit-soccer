/**
 * Managers - CRUD operations for football managers/coaches
 */

import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

/**
 * Create a new manager
 */
export const create = mutation({
  args: {
    name: v.string(),
    nationality: v.optional(v.string()),
    dob: v.optional(v.string()),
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
    return await ctx.db.insert("managers", args);
  },
});

/**
 * Get manager by ID
 */
export const get = query({
  args: { id: v.id("managers") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

/**
 * Search managers by name
 */
export const searchByName = query({
  args: {
    searchTerm: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const results = await ctx.db
      .query("managers")
      .withSearchIndex("search_name", (q) => 
        q.search("name", args.searchTerm)
      )
      .take(args.limit || 20);
    
    return results;
  },
});

/**
 * Upsert manager by external ID
 */
export const upsertByExternalId = mutation({
  args: {
    source: v.string(),
    externalId: v.string(),
    name: v.string(),
    nationality: v.optional(v.string()),
    dob: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { source, externalId, ...managerData } = args;
    
    // Find existing manager by external ID
    const allManagers = await ctx.db.query("managers").collect();
    const existing = allManagers.find((manager) =>
      manager.external?.some(
        (ext) => ext.source === source && ext.externalId === externalId
      )
    );
    
    if (existing) {
      // Update existing manager
      await ctx.db.patch(existing._id, managerData);
      return existing._id;
    } else {
      // Create new manager
      return await ctx.db.insert("managers", {
        ...managerData,
        external: [{ source, externalId }],
      });
    }
  },
});

/**
 * Upsert manager by name (simpler version for when we don't have external IDs)
 */
export const upsertByName = mutation({
  args: {
    name: v.string(),
    nationality: v.optional(v.string()),
    dob: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Find existing manager by name
    const existing = await ctx.db
      .query("managers")
      .filter((q) => q.eq(q.field("name"), args.name))
      .first();
    
    if (existing) {
      // Update existing manager if new data provided
      const updates: any = {};
      if (args.nationality) updates.nationality = args.nationality;
      if (args.dob) updates.dob = args.dob;
      
      if (Object.keys(updates).length > 0) {
        await ctx.db.patch(existing._id, updates);
      }
      return existing._id;
    } else {
      // Create new manager
      return await ctx.db.insert("managers", args);
    }
  },
});

/**
 * List all managers
 */
export const list = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("managers").collect();
  },
});

