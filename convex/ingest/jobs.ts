import { mutation } from "../_generated/server";
import { v } from "convex/values";
import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";

/**
 * High-level job builders. Scraping runs inside Convex via the ingest worker —
 * never from the local agent session.
 */

/** Enqueue FBRef match-log scrapes for a list of players (form pipeline). */
export const enqueuePlayerMatchLogs = mutation({
  args: {
    seasonYear: v.string(), // "2025-2026"
    competition: v.optional(v.string()),
    players: v.array(
      v.object({
        playerId: v.id("players"),
        fbrefId: v.string(),
        seasonId: v.optional(v.id("seasons")),
      })
    ),
    priority: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<Id<"ingestJobs">> => {
    const jobId = await ctx.runMutation(api.ingest.queue.createJob, {
      kind: "fbref_player_matchlogs",
      priority: args.priority ?? 50,
      payload: {
        seasonYear: args.seasonYear,
        competition: args.competition ?? "Premier League",
      },
      tasks: args.players.map((p) => ({
        source: "fbref" as const,
        taskType: "fbref_player_matchlogs",
        payload: {
          playerId: p.playerId,
          fbrefId: p.fbrefId,
          seasonYear: args.seasonYear,
          competition: args.competition ?? "Premier League",
          seasonId: p.seasonId,
        },
      })),
    });
    await ctx.scheduler.runAfter(0, internal.ingest.worker.processNext, {});
    return jobId;
  },
});

/** Enqueue FBRef season-stat scrapes into playerSeasonStats. */
export const enqueuePlayerSeasonStats = mutation({
  args: {
    seasonYear: v.string(),
    competition: v.optional(v.string()),
    seasonId: v.id("seasons"),
    players: v.array(
      v.object({
        playerId: v.id("players"),
        fbrefId: v.string(),
        teamId: v.optional(v.id("teams")),
      })
    ),
    priority: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<Id<"ingestJobs">> => {
    const jobId = await ctx.runMutation(api.ingest.queue.createJob, {
      kind: "fbref_player_season_stats",
      priority: args.priority ?? 40,
      payload: {
        seasonYear: args.seasonYear,
        competition: args.competition ?? "Premier League",
        seasonId: args.seasonId,
      },
      tasks: args.players.map((p) => ({
        source: "fbref" as const,
        taskType: "fbref_player_season_stats",
        payload: {
          playerId: p.playerId,
          fbrefId: p.fbrefId,
          teamId: p.teamId,
          seasonId: args.seasonId,
          seasonYear: args.seasonYear,
          competition: args.competition ?? "Premier League",
        },
      })),
    });
    await ctx.scheduler.runAfter(0, internal.ingest.worker.processNext, {});
    return jobId;
  },
});

/** Enqueue team style scrape then system rebuild. */
export const enqueueTeamStyleAndSystem = mutation({
  args: {
    teamId: v.id("teams"),
    seasonId: v.id("seasons"),
    fbrefSquadId: v.string(),
    seasonYear: v.string(),
    priority: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<Id<"ingestJobs">> => {
    const jobId = await ctx.runMutation(api.ingest.queue.createJob, {
      kind: "fbref_team_style_system",
      priority: args.priority ?? 30,
      payload: args,
      tasks: [
        {
          source: "fbref" as const,
          taskType: "fbref_team_style",
          payload: {
            teamId: args.teamId,
            seasonId: args.seasonId,
            fbrefSquadId: args.fbrefSquadId,
            seasonYear: args.seasonYear,
          },
        },
        {
          source: "internal" as const,
          taskType: "rebuild_system",
          payload: {
            teamId: args.teamId,
            seasonId: args.seasonId,
          },
          // runs after style task via separate queue ordering / follow-up
        },
      ],
    });
    await ctx.scheduler.runAfter(0, internal.ingest.worker.processNext, {});
    return jobId;
  },
});

/** Recompute models for a competition (internal compute, no scrape). */
export const enqueueRecomputeModels = mutation({
  args: {
    seasonId: v.id("seasons"),
    competition: v.string(),
    seasonYear: v.optional(v.string()),
    priority: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<Id<"ingestJobs">> => {
    const jobId = await ctx.runMutation(api.ingest.queue.createJob, {
      kind: "recompute_player_models",
      priority: args.priority ?? 20,
      payload: args,
      tasks: [
        {
          source: "internal" as const,
          taskType: "recompute_player_models",
          payload: args,
        },
      ],
    });
    await ctx.scheduler.runAfter(0, internal.ingest.worker.processNext, {});
    return jobId;
  },
});

/**
 * Public entry: enqueue full profile → warehouse migration via ingest queue.
 * (Moved here from playerSeasonStats.ts — importing `internal` from that file
 * created a module-level type cycle playerSeasonStats → worker → fbrefScrape
 * → playerSeasonStats that tripped TS2589 across the ingest layer.)
 */
export const enqueueFullMigration = mutation({
  args: {},
  handler: async (ctx): Promise<Id<"ingestJobs">> => {
    const jobId = await ctx.runMutation(api.ingest.queue.createJob, {
      kind: "migrate_profiles",
      priority: 10,
      payload: {},
      tasks: [
        {
          source: "internal" as const,
          taskType: "migrate_profiles_batch",
          payload: { cursor: null, limit: 50, chain: true },
          maxAttempts: 5,
        },
      ],
    });
    await ctx.scheduler.runAfter(0, internal.ingest.worker.processNext, {});
    return jobId;
  },
});
