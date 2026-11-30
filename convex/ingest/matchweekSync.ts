/**
 * Post-matchweek automated sync.
 *
 * Cadence: weekly cron (or manual enqueue). For each PL club:
 *   1. FBRef team style → manager tenure + formation + system
 *   2. FBRef squad roster → player upserts + profile team links
 *   3. Per-player season stats + match logs (chained from roster task)
 * Then recompute player models for the competition.
 *
 * Managerial / transfer changes are picked up when FBRef updates —
 * typically within one matchweek of the change.
 */

import { mutation, internalMutation } from "../_generated/server";
import { v } from "convex/values";
import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";

function toFbrefSeasonYear(year: string) {
  // warehouse "2026/2027" → FBRef "2026-2027"
  return year.replace("/", "-");
}

function fbrefIdForTeam(team: {
  external?: Array<{ source: string; externalId: string }>;
}) {
  return team.external?.find((e) => e.source === "fbref")?.externalId;
}

/**
 * Enqueue a full PL matchweek sync for a season.
 */
export const enqueue = mutation({
  args: {
    seasonId: v.id("seasons"),
    competition: v.optional(v.string()),
    priority: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<Id<"ingestJobs">> => {
    const season = await ctx.db.get(args.seasonId);
    if (!season) throw new Error("season not found");
    const competition = args.competition ?? season.comp;
    const seasonYear = toFbrefSeasonYear(season.year);
    const priority = args.priority ?? 25;

    const teams = await ctx.db
      .query("teams")
      .withIndex("by_league", (q) => q.eq("league", competition))
      .collect();

    const tasks: Array<{
      source: "fbref" | "internal";
      taskType: string;
      payload: Record<string, unknown>;
    }> = [];

    for (const team of teams) {
      const fbrefSquadId = fbrefIdForTeam(team);
      if (!fbrefSquadId) continue;

      tasks.push({
        source: "fbref",
        taskType: "fbref_team_style",
        payload: {
          teamId: team._id,
          seasonId: args.seasonId,
          fbrefSquadId,
          seasonYear,
        },
      });
      tasks.push({
        source: "fbref",
        taskType: "fbref_squad_roster",
        payload: {
          teamId: team._id,
          seasonId: args.seasonId,
          fbrefSquadId,
          seasonYear,
          competition,
          chainPlayerScrapes: true,
        },
      });
    }

    tasks.push({
      source: "internal",
      taskType: "recompute_player_models",
      payload: {
        seasonId: args.seasonId,
        competition,
        seasonYear: season.year,
      },
    });

    if (tasks.length <= 1) {
      throw new Error(
        `No FBRef-linked teams found for league=${competition}`
      );
    }

    const jobId = await ctx.runMutation(api.ingest.queue.createJob, {
      kind: "matchweek_sync",
      priority,
      payload: {
        seasonId: args.seasonId,
        competition,
        seasonYear,
        teamCount: teams.filter((t) => fbrefIdForTeam(t)).length,
      },
      tasks,
    });
    await ctx.scheduler.runAfter(0, internal.ingest.worker.processNext, {});
    return jobId;
  },
});

/**
 * Cron entry: resolve current PL season and enqueue matchweek sync.
 */
export const runScheduled = internalMutation({
  args: {},
  handler: async (ctx): Promise<Id<"ingestJobs"> | null> => {
    const seasons = await ctx.db.query("seasons").collect();
    const pl = seasons
      .filter((s) => /premier/i.test(s.comp))
      .sort((a, b) => b.year.localeCompare(a.year));
    const current = pl[0];
    if (!current) {
      console.warn("matchweekSync: no Premier League season found");
      return null;
    }
    return await ctx.runMutation(api.ingest.matchweekSync.enqueue, {
      seasonId: current._id,
      competition: current.comp,
      priority: 25,
    });
  },
});
