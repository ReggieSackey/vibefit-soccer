import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const upsert = mutation({
  args: {
    teamId: v.id("teams"),
    seasonId: v.id("seasons"),
    managerId: v.optional(v.id("managers")),
    primaryFormation: v.string(),
    formationFreq: v.record(v.string(), v.number()),
    style: v.record(v.string(), v.number()),
    metrics: v.optional(v.record(v.string(), v.number())),
    source: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("teamSeasonStyles")
      .withIndex("by_team_season", (q) =>
        q.eq("teamId", args.teamId).eq("seasonId", args.seasonId)
      )
      .unique();

    const doc = {
      teamId: args.teamId,
      seasonId: args.seasonId,
      managerId: args.managerId,
      primaryFormation: args.primaryFormation,
      formationFreq: args.formationFreq,
      style: args.style,
      metrics: args.metrics,
      source: args.source,
      updatedAt: Date.now(),
    };

    if (existing) {
      await ctx.db.patch(existing._id, doc);
      return existing._id;
    }
    return await ctx.db.insert("teamSeasonStyles", doc);
  },
});

export const getByTeamSeason = query({
  args: {
    teamId: v.id("teams"),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("teamSeasonStyles")
      .withIndex("by_team_season", (q) =>
        q.eq("teamId", args.teamId).eq("seasonId", args.seasonId)
      )
      .unique();
  },
});

/** All style rows for a season (with their observed shapes, where present). */
export const listForSeason = query({
  args: { seasonId: v.id("seasons") },
  handler: async (ctx, args) =>
    await ctx.db
      .query("teamSeasonStyles")
      .withIndex("by_season", (q) => q.eq("seasonId", args.seasonId))
      .collect(),
});
