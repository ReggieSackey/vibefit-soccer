/**
 * Teams - CRUD operations
 * 
 * Football clubs/teams that players belong to.
 * Used by: Club picker, squad management, canvas initialization
 */

import { v } from "convex/values";
import { query, mutation } from "./_generated/server";

/**
 * List all teams
 * Optional filtering by league
 */
export const list = query({
  args: {
    league: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    if (args.league) {
      const teams = await ctx.db
        .query("teams")
        .withIndex("by_league", (q) => q.eq("league", args.league!))
        .collect();
      
      return args.limit ? teams.slice(0, args.limit) : teams;
    }
    
    if (args.limit) {
      return await ctx.db.query("teams").take(args.limit);
    }
    
    return await ctx.db.query("teams").collect();
  },
});

/**
 * Get a team by ID
 */
export const get = query({
  args: { id: v.id("teams") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

/**
 * Get a team with its tactic
 * Enriched version for UI
 */
export const getWithTactic = query({
  args: { id: v.id("teams") },
  handler: async (ctx, args) => {
    const team = await ctx.db.get(args.id);
    if (!team) return null;
    
    const tactic = team.tacticId 
      ? await ctx.db.get(team.tacticId)
      : null;
    
    return { ...team, tactic };
  },
});

/**
 * Get team's current squad
 * Returns all profiles for a team in a specific season
 */
export const getSquad = query({
  args: {
    teamId: v.id("teams"),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args) => {
    const profiles = await ctx.db
      .query("profiles")
      .withIndex("by_team_season", (q) => 
        q.eq("teamId", args.teamId).eq("seasonId", args.seasonId)
      )
      .collect();
    
    // Enrich with player data
    const squad = await Promise.all(
      profiles.map(async (profile) => {
        const player = await ctx.db.get(profile.playerId);
        return { ...profile, player };
      })
    );
    
    return squad;
  },
});

/**
 * List all leagues (unique)
 * Useful for league selector UI
 */
export const listLeagues = query({
  args: {},
  handler: async (ctx) => {
    const teams = await ctx.db.query("teams").collect();
    
    // Group teams by league
    const leagueMap = new Map<string, { name: string; country: string; count: number }>();
    
    teams.forEach((team) => {
      if (leagueMap.has(team.league)) {
        const league = leagueMap.get(team.league)!;
        league.count++;
      } else {
        leagueMap.set(team.league, {
          name: team.league,
          country: team.country,
          count: 1,
        });
      }
    });
    
    return Array.from(leagueMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  },
});

/**
 * Search teams by name
 */
export const search = query({
  args: {
    query: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const results = await ctx.db
      .query("teams")
      .withSearchIndex("search_name", (q) => q.search("name", args.query))
      .take(args.limit || 20);
    
    return results;
  },
});

/**
 * Get teams by manager
 * Useful for finding teams using a specific manager's system
 */
export const getByManager = query({
  args: { managerId: v.id("managers") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("teams")
      .withIndex("by_manager", (q) => q.eq("managerId", args.managerId))
      .collect();
  },
});

/**
 * Create a team
 */
export const create = mutation({
  args: {
    name: v.string(),
    shortName: v.optional(v.string()),
    league: v.string(),
    country: v.string(),
    managerId: v.optional(v.id("managers")),
    tacticId: v.optional(v.id("tactics")),
    logoUrl: v.optional(v.string()),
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
    return await ctx.db.insert("teams", args);
  },
});

/**
 * Update a team
 */
export const update = mutation({
  args: {
    id: v.id("teams"),
    name: v.optional(v.string()),
    shortName: v.optional(v.string()),
    league: v.optional(v.string()),
    country: v.optional(v.string()),
    managerId: v.optional(v.id("managers")),
    tacticId: v.optional(v.id("tactics")),
    logoUrl: v.optional(v.string()),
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
 * Delete a team
 * Note: Should check if any profiles reference this team
 */
export const remove = mutation({
  args: { id: v.id("teams") },
  handler: async (ctx, args) => {
    // Check if any profiles reference this team
    const profiles = await ctx.db
      .query("profiles")
      .withIndex("by_team_season", (q) => q.eq("teamId", args.id))
      .first();
    
    if (profiles) {
      throw new Error("Cannot delete team that has squad members. Remove players first.");
    }
    
    await ctx.db.delete(args.id);
  },
});

/**
 * Upsert team by external ID
 * Critical for data imports to avoid duplicates
 */
export const upsertByExternalId = mutation({
  args: {
    source: v.string(),
    externalId: v.string(),
    name: v.string(),
    shortName: v.optional(v.string()),
    league: v.string(),
    country: v.string(),
    managerId: v.optional(v.id("managers")),
    tacticId: v.optional(v.id("tactics")),
    logoUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { source, externalId, ...teamData } = args;
    
    // Find existing team by external ID
    const allTeams = await ctx.db.query("teams").collect();
    const existing = allTeams.find((team) =>
      team.external?.some(
        (ext) => ext.source === source && ext.externalId === externalId
      )
    );
    
    if (existing) {
      // Update existing team
      await ctx.db.patch(existing._id, teamData);
      return existing._id;
    } else {
      // Create new team
      return await ctx.db.insert("teams", {
        ...teamData,
        external: [{ source, externalId }],
      });
    }
  },
});

