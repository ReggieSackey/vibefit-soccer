import {
  internalMutation,
  mutation,
  query,
} from "./_generated/server";
import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import {
  extractTotals,
  normalizeToCanonicalPer90,
} from "./lib/canonicalStats";

/**
 * Upsert typed season stats (canonical per90).
 */
export const upsert = mutation({
  args: {
    playerId: v.id("players"),
    seasonId: v.id("seasons"),
    teamId: v.optional(v.id("teams")),
    competition: v.string(),
    seasonYear: v.string(),
    positions: v.optional(v.array(v.string())),
    totals: v.object({
      minutes: v.number(),
      appearances: v.number(),
      goals: v.number(),
      assists: v.number(),
    }),
    per90: v.record(v.string(), v.number()),
    source: v.string(),
    sourceExternalId: v.optional(v.string()),
    legacyProfileId: v.optional(v.id("profiles")),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("playerSeasonStats")
      .withIndex("by_player_season", (q) =>
        q.eq("playerId", args.playerId).eq("seasonId", args.seasonId)
      )
      .collect();

    // Prefer same team+competition if multiple (rare during migration)
    const match =
      existing.find(
        (r) =>
          r.competition === args.competition &&
          (args.teamId ? r.teamId === args.teamId : true)
      ) ?? existing[0];

    const doc = {
      playerId: args.playerId,
      seasonId: args.seasonId,
      teamId: args.teamId,
      competition: args.competition,
      seasonYear: args.seasonYear,
      positions: args.positions,
      totals: args.totals,
      per90: args.per90,
      source: args.source,
      sourceExternalId: args.sourceExternalId,
      legacyProfileId: args.legacyProfileId,
      updatedAt: Date.now(),
    };

    if (match) {
      await ctx.db.patch(match._id, doc);
      return match._id;
    }
    return await ctx.db.insert("playerSeasonStats", doc);
  },
});

export const getByPlayerSeason = query({
  args: {
    playerId: v.id("players"),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, { playerId, seasonId }) => {
    return await ctx.db
      .query("playerSeasonStats")
      .withIndex("by_player_season", (q) =>
        q.eq("playerId", playerId).eq("seasonId", seasonId)
      )
      .collect();
  },
});

/**
 * A club's squad for a season, from the warehouse (`playerSeasonStats`).
 *
 * This is the modern replacement for `teams.getSquad`, which reads the legacy
 * `profiles` table. Each row is the player's season stats joined with the
 * player, so callers get identity (name, positions) and form (minutes, per90)
 * together.
 */
export const getSquad = query({
  args: {
    teamId: v.id("teams"),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, { teamId, seasonId }) => {
    const rows = await ctx.db
      .query("playerSeasonStats")
      .withIndex("by_team_season", (q) =>
        q.eq("teamId", teamId).eq("seasonId", seasonId)
      )
      .collect();

    // Most minutes first: a squad list reads best with the regulars on top.
    rows.sort((a, b) => (b.totals?.minutes ?? 0) - (a.totals?.minutes ?? 0));

    return await Promise.all(
      rows.map(async (row) => ({
        ...row,
        player: await ctx.db.get(row.playerId),
      }))
    );
  },
});

export const summarizeWarehouse = query({
  args: {},
  handler: async (ctx) => {
    const sample = await ctx.db.query("playerSeasonStats").take(500);
    const withKeys = sample.filter((r) => Object.keys(r.per90).length > 0);
    const keyCounts = withKeys.map((r) => Object.keys(r.per90).length);
    keyCounts.sort((a, b) => a - b);
    return {
      sampled: sample.length,
      withPer90: withKeys.length,
      medianKeys: keyCounts[Math.floor(keyCounts.length / 2)] ?? 0,
      maxKeys: keyCounts[keyCounts.length - 1] ?? 0,
    };
  },
});

/**
 * Migrate a page of legacy profiles → playerSeasonStats with canonical keys.
 */
export const migrateProfilesBatch = internalMutation({
  args: {
    cursor: v.union(v.string(), v.null()),
    limit: v.number(),
  },
  handler: async (ctx, { cursor, limit }) => {
    const page = await ctx.db.query("profiles").paginate({
      cursor: cursor ?? null,
      numItems: limit,
    });

    let upserted = 0;
    for (const profile of page.page) {
      const season = await ctx.db.get(profile.seasonId);
      const player = await ctx.db.get(profile.playerId);
      if (!season || !player) continue;

      const rawPer90 =
        (profile.metrics.per90 as Record<string, unknown>) ?? {};
      const totals = extractTotals(rawPer90, profile.metrics.totals);
      const per90 = normalizeToCanonicalPer90(rawPer90, totals.minutes);

      const existing = await ctx.db
        .query("playerSeasonStats")
        .withIndex("by_player_season", (q) =>
          q.eq("playerId", profile.playerId).eq("seasonId", profile.seasonId)
        )
        .first();

      const doc = {
        playerId: profile.playerId,
        seasonId: profile.seasonId,
        teamId: profile.teamId,
        competition: season.comp,
        seasonYear: season.year,
        positions: player.positions,
        totals,
        per90,
        source: "migration",
        legacyProfileId: profile._id,
        updatedAt: Date.now(),
      };

      if (existing) {
        await ctx.db.patch(existing._id, doc);
      } else {
        await ctx.db.insert("playerSeasonStats", doc);
      }
      upserted++;
    }

    return {
      upserted,
      isDone: page.isDone,
      continueCursor: page.continueCursor,
    };
  },
});

export const listPage = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    return await ctx.db.query("playerSeasonStats").paginate(args.paginationOpts);
  },
});
