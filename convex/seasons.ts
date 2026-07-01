/**
 * Seasons - CRUD operations
 * 
 * Functions for managing competition/time period context.
 * Used by: Data imports, profile queries, filtering
 */

import { v } from "convex/values";
import { query, mutation } from "./_generated/server";

/**
 * List all seasons
 * Optionally filter by year or competition
 */
export const list = query({
  args: {
    year: v.optional(v.string()),
    comp: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (args.year) {
      return await ctx.db
        .query("seasons")
        .withIndex("by_year", (q) => q.eq("year", args.year!))
        .collect();
    } else if (args.comp) {
      return await ctx.db
        .query("seasons")
        .withIndex("by_comp", (q) => q.eq("comp", args.comp!))
        .collect();
    }
    
    return await ctx.db.query("seasons").collect();
  },
});

/**
 * Get a season by ID
 */
export const get = query({
  args: { id: v.id("seasons") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

/**
 * Get season by year and competition
 * This combination should be unique
 */
export const getByYearComp = query({
  args: {
    year: v.string(),
    comp: v.string(),
  },
  handler: async (ctx, args) => {
    const results = await ctx.db
      .query("seasons")
      .withIndex("by_year_comp", (q) => 
        q.eq("year", args.year).eq("comp", args.comp)
      )
      .first();
    
    return results;
  },
});

/**
 * Get all years for a competition
 */
export const getYearsByComp = query({
  args: { comp: v.string() },
  handler: async (ctx, args) => {
    const seasons = await ctx.db
      .query("seasons")
      .withIndex("by_comp", (q) => q.eq("comp", args.comp))
      .collect();
    
    return seasons.map((s) => s.year).sort();
  },
});

/**
 * Get all competitions
 * Returns unique list of competition names
 */
export const listCompetitions = query({
  args: {},
  handler: async (ctx) => {
    const seasons = await ctx.db.query("seasons").collect();
    const comps = new Set(seasons.map((s) => s.comp));
    return Array.from(comps).sort();
  },
});

/**
 * Create a new season
 */
export const create = mutation({
  args: {
    year: v.string(),
    comp: v.string(),
  },
  handler: async (ctx, args) => {
    // Check for duplicate
    const existing = await ctx.db
      .query("seasons")
      .withIndex("by_year_comp", (q) =>
        q.eq("year", args.year).eq("comp", args.comp)
      )
      .first();
    
    if (existing) {
      throw new Error(
        `Season ${args.year} for ${args.comp} already exists`
      );
    }
    
    return await ctx.db.insert("seasons", args);
  },
});

/**
 * Update a season
 */
export const update = mutation({
  args: {
    id: v.id("seasons"),
    year: v.optional(v.string()),
    comp: v.optional(v.string()),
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
 * Delete a season
 * Note: Should check for related profiles and handle appropriately
 */
export const remove = mutation({
  args: { id: v.id("seasons") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});

/**
 * Upsert - get existing or create new season
 * Critical for data imports to avoid duplicates
 */
export const upsertByYearComp = mutation({
  args: {
    year: v.string(),
    comp: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("seasons")
      .withIndex("by_year_comp", (q) =>
        q.eq("year", args.year).eq("comp", args.comp)
      )
      .first();
    
    if (existing) {
      return existing._id;
    }
    
    return await ctx.db.insert("seasons", args);
  },
});

