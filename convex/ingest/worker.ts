"use node";

import { internalAction } from "../_generated/server";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";

type ProcessResult =
  | { processed: false; waitingMs?: number }
  | { processed: true; taskId: Id<"ingestQueue"> };

/**
 * Process one due ingest task, then schedule the next.
 * Rate limiting: reserve a slot; if runAt is in the future, park the task and wait.
 */
export const processNext = internalAction({
  args: {},
  handler: async (ctx): Promise<ProcessResult> => {
    const task: Doc<"ingestQueue"> | null = await ctx.runMutation(
      internal.ingest.queue.claimNext,
      {}
    );
    if (!task) {
      const due: number = await ctx.runQuery(internal.ingest.queue.countDue, {});
      if (due > 0) {
        await ctx.scheduler.runAfter(1_000, internal.ingest.worker.processNext, {});
      }
      return { processed: false };
    }

    if (task.source !== "internal") {
      const reserved: { stateId: Id<"rateLimitState">; runAt: number } =
        await ctx.runMutation(internal.ingest.rateLimits.reserve, {
          source: task.source,
        });
      const waitMs: number = reserved.runAt - Date.now();
      if (waitMs > 50) {
        await ctx.runMutation(internal.ingest.queue.rescheduleTask, {
          taskId: task._id,
          runAfter: reserved.runAt,
          reason: `rate_limit_wait_${task.source}`,
        });
        await ctx.scheduler.runAfter(
          waitMs,
          internal.ingest.worker.processNext,
          {}
        );
        return { processed: false, waitingMs: waitMs };
      }
    }

    try {
      await dispatchTask(ctx as ActionCtx, task);
      await ctx.runMutation(internal.ingest.queue.completeTask, {
        taskId: task._id,
        ok: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const is429 = /429|rate limit|too many/i.test(message);
      if (is429 && task.source !== "internal") {
        await ctx.runMutation(internal.ingest.rateLimits.markBlocked, {
          source: task.source,
          blockedForMs: 60 * 60 * 1000,
        });
      }
      await ctx.runMutation(internal.ingest.queue.completeTask, {
        taskId: task._id,
        ok: false,
        error: message,
        retryDelayMs: is429 ? 60 * 60 * 1000 : 60_000,
      });
    }

    await ctx.scheduler.runAfter(100, internal.ingest.worker.processNext, {});
    return { processed: true, taskId: task._id };
  },
});

type WorkerCtx = {
  runMutation: (ref: any, args: any) => Promise<any>;
};

type ActionCtx = WorkerCtx & {
  runAction: (ref: any, args: any) => Promise<any>;
};

async function dispatchTask(
  ctx: ActionCtx,
  task: Doc<"ingestQueue">
): Promise<void> {
  switch (task.taskType) {
    case "migrate_profiles_batch": {
      const result = await ctx.runMutation(
        internal.playerSeasonStats.migrateProfilesBatch,
        {
          cursor: task.payload?.cursor ?? null,
          limit: task.payload?.limit ?? 50,
        }
      );

      if (task.payload?.chain && result && !result.isDone) {
        await ctx.runMutation(internal.ingest.queue.enqueueFollowUp, {
          jobId: task.jobId,
          source: "internal" as const,
          taskType: "migrate_profiles_batch",
          priority: task.priority,
          payload: {
            cursor: result.continueCursor,
            limit: task.payload?.limit ?? 50,
            chain: true,
          },
        });
      }
      return;
    }
    case "fbref_player_matchlogs":
      await ctx.runAction(internal.ingest.fbrefScrape.scrapePlayerMatchLogs, {
        playerId: task.payload.playerId,
        fbrefId: task.payload.fbrefId,
        seasonYear: task.payload.seasonYear,
        competition: task.payload.competition ?? "Premier League",
        seasonId: task.payload.seasonId,
      });
      return;
    case "fbref_player_season_stats":
      await ctx.runAction(internal.ingest.fbrefScrape.scrapePlayerSeasonStats, {
        playerId: task.payload.playerId,
        fbrefId: task.payload.fbrefId,
        seasonId: task.payload.seasonId,
        seasonYear: task.payload.seasonYear,
        competition: task.payload.competition ?? "Premier League",
        teamId: task.payload.teamId,
      });
      return;
    case "fbref_team_style":
      await ctx.runAction(internal.ingest.fbrefScrape.scrapeTeamStyle, {
        teamId: task.payload.teamId,
        seasonId: task.payload.seasonId,
        fbrefSquadId: task.payload.fbrefSquadId,
        seasonYear: task.payload.seasonYear,
      });
      return;
    case "fbref_squad_roster": {
      const roster = await ctx.runAction(
        internal.ingest.fbrefScrape.scrapeSquadRoster,
        {
          teamId: task.payload.teamId,
          seasonId: task.payload.seasonId,
          fbrefSquadId: task.payload.fbrefSquadId,
          seasonYear: task.payload.seasonYear,
        }
      );
      if (task.payload.chainPlayerScrapes && roster?.roster?.length) {
        for (const p of roster.roster) {
          await ctx.runMutation(internal.ingest.queue.enqueueFollowUp, {
            jobId: task.jobId,
            source: "fbref" as const,
            taskType: "fbref_player_season_stats",
            priority: task.priority + 5,
            payload: {
              playerId: p.playerId,
              fbrefId: p.fbrefId,
              teamId: task.payload.teamId,
              seasonId: task.payload.seasonId,
              seasonYear: task.payload.seasonYear,
              competition: task.payload.competition ?? "Premier League",
            },
          });
          await ctx.runMutation(internal.ingest.queue.enqueueFollowUp, {
            jobId: task.jobId,
            source: "fbref" as const,
            taskType: "fbref_player_matchlogs",
            priority: task.priority + 5,
            payload: {
              playerId: p.playerId,
              fbrefId: p.fbrefId,
              seasonId: task.payload.seasonId,
              seasonYear: task.payload.seasonYear,
              competition: task.payload.competition ?? "Premier League",
            },
          });
        }
      }
      return;
    }
    case "rebuild_system":
      await ctx.runAction(internal.ingest.fbrefScrape.rebuildSystemTask, {
        teamId: task.payload.teamId,
        seasonId: task.payload.seasonId,
      });
      return;
    case "recompute_player_models":
      await ctx.runAction(internal.ingest.fbrefScrape.recomputeModelsTask, {
        seasonId: task.payload.seasonId,
        competition: task.payload.competition,
        seasonYear: task.payload.seasonYear,
      });
      return;
    case "noop":
      return;
    default:
      if (task.payload?.allowUnknown) return;
      throw new Error(`Unknown ingest taskType: ${task.taskType}`);
  }
}
