import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { computeFormTrend } from "./algo/form";

const matchValidator = v.object({
  date: v.string(),
  minutes: v.number(),
  goals: v.number(),
  assists: v.number(),
  shots: v.number(),
  shots_on_target: v.number(),
  crosses: v.number(),
  tackles_won: v.number(),
  interceptions: v.number(),
});

/**
 * Upsert match logs (written by Convex FBRef scrape jobs), then patch player model form.
 */
export const upsert = mutation({
  args: {
    playerId: v.id("players"),
    seasonYear: v.string(),
    competition: v.string(),
    matches: v.array(matchValidator),
    source: v.string(),
    sourceExternalId: v.optional(v.string()),
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("playerMatchLogs")
      .withIndex("by_player_season_comp", (q) =>
        q
          .eq("playerId", args.playerId)
          .eq("seasonYear", args.seasonYear)
          .eq("competition", args.competition)
      )
      .unique();

    const doc = {
      playerId: args.playerId,
      seasonYear: args.seasonYear,
      competition: args.competition,
      matches: args.matches,
      source: args.source,
      sourceExternalId: args.sourceExternalId,
      updatedAt: Date.now(),
    };

    let id;
    if (existing) {
      await ctx.db.patch(existing._id, doc);
      id = existing._id;
    } else {
      id = await ctx.db.insert("playerMatchLogs", doc);
    }

    const form = computeFormTrend(args.matches);
    await ctx.runMutation(internal.playerModels.patchForm, {
      playerId: args.playerId,
      seasonId: args.seasonId,
      formTrend: form.formTrend,
      seasonOutputPer90: form.seasonOutputPer90,
      recentOutputPer90: form.recentOutputPer90,
      matchCount: form.matchCount,
    });

    return { id, form };
  },
});

export const getForm = query({
  args: {
    playerId: v.id("players"),
    seasonYear: v.string(),
    competition: v.string(),
  },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("playerMatchLogs")
      .withIndex("by_player_season_comp", (q) =>
        q
          .eq("playerId", args.playerId)
          .eq("seasonYear", args.seasonYear)
          .eq("competition", args.competition)
      )
      .unique();
    if (!row) return null;
    return {
      ...computeFormTrend(row.matches),
      matchCountStored: row.matches.length,
      updatedAt: row.updatedAt,
    };
  },
});
