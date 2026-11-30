import {
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "../_generated/server";
import { v } from "convex/values";
import type { Id } from "../_generated/dataModel";

/**
 * Create a high-level ingest job and enqueue its tasks.
 * Tasks are processed by processNext via scheduler (no sleeping workers).
 */
export const createJob = mutation({
  args: {
    kind: v.string(),
    priority: v.optional(v.number()),
    payload: v.optional(v.any()),
    tasks: v.array(
      v.object({
        source: v.union(
          v.literal("fbref"),
          v.literal("football-data"),
          v.literal("internal")
        ),
        taskType: v.string(),
        payload: v.any(),
        priority: v.optional(v.number()),
        maxAttempts: v.optional(v.number()),
      })
    ),
  },
  handler: async (ctx, args): Promise<Id<"ingestJobs">> => {
    const now = Date.now();
    const priority = args.priority ?? 100;
    const jobId = await ctx.db.insert("ingestJobs", {
      kind: args.kind,
      status: "pending",
      priority,
      payload: args.payload ?? {},
      totalTasks: args.tasks.length,
      completedTasks: 0,
      failedTasks: 0,
      createdAt: now,
      updatedAt: now,
    });

    for (const task of args.tasks) {
      await ctx.db.insert("ingestQueue", {
        jobId,
        source: task.source,
        taskType: task.taskType,
        status: "queued",
        priority: task.priority ?? priority,
        payload: task.payload,
        attempts: 0,
        maxAttempts: task.maxAttempts ?? 3,
        runAfter: now,
        createdAt: now,
        updatedAt: now,
      });
    }

    // NOTE: the worker kickoff is done by the callers (jobs.ts / matchweekSync.ts),
    // not here. `queue.ts` is referenced by `worker.ts` (claimNext/completeTask),
    // so referencing `internal.ingest.worker` from this file closes a module-level
    // type cycle (createJob → worker.processNext → queue.claimNext) that trips
    // TS2589. processNext self-schedules while work is due.
    return jobId;
  },
});

export const getJob = query({
  args: { jobId: v.id("ingestJobs") },
  handler: async (ctx, { jobId }) => {
    return await ctx.db.get(jobId);
  },
});

export const listRecentJobs = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit }) => {
    const jobs = await ctx.db.query("ingestJobs").order("desc").take(limit ?? 20);
    return jobs;
  },
});

export const claimNext = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    // Prefer queued tasks that are due; also pick up waiting that became due.
    const candidates = await ctx.db
      .query("ingestQueue")
      .withIndex("by_status_runAfter", (q) => q.eq("status", "queued"))
      .take(25);

    const waiting = await ctx.db
      .query("ingestQueue")
      .withIndex("by_status_runAfter", (q) => q.eq("status", "waiting"))
      .take(25);

    const due = [...candidates, ...waiting]
      .filter((t) => t.runAfter <= now)
      .sort((a, b) => a.priority - b.priority || a.runAfter - b.runAfter);

    const task = due[0];
    if (!task) return null;

    await ctx.db.patch(task._id, {
      status: "running",
      attempts: task.attempts + 1,
      updatedAt: now,
    });

    const job = await ctx.db.get(task.jobId);
    if (job && job.status === "pending") {
      await ctx.db.patch(job._id, { status: "running", updatedAt: now });
    }

    return task;
  },
});

export const completeTask = internalMutation({
  args: {
    taskId: v.id("ingestQueue"),
    ok: v.boolean(),
    error: v.optional(v.string()),
    retryDelayMs: v.optional(v.number()),
  },
  handler: async (ctx, { taskId, ok, error, retryDelayMs }) => {
    const task = await ctx.db.get(taskId);
    if (!task) return;
    const now = Date.now();

    if (!ok && task.attempts < task.maxAttempts) {
      await ctx.db.patch(taskId, {
        status: "waiting",
        lastError: error,
        runAfter: now + (retryDelayMs ?? 60_000),
        updatedAt: now,
      });
      return { retried: true };
    }

    await ctx.db.patch(taskId, {
      status: ok ? "done" : "failed",
      lastError: error,
      updatedAt: now,
    });

    const job = await ctx.db.get(task.jobId);
    if (!job) return { retried: false };

    const completedTasks = job.completedTasks + (ok ? 1 : 0);
    const failedTasks = job.failedTasks + (ok ? 0 : 1);
    const finished = completedTasks + failedTasks >= job.totalTasks;

    await ctx.db.patch(job._id, {
      completedTasks,
      failedTasks,
      status: finished
        ? failedTasks > 0 && completedTasks === 0
          ? "failed"
          : "completed"
        : "running",
      error: !ok ? error : job.error,
      updatedAt: now,
    });

    return { retried: false, finished };
  },
});

export const rescheduleTask = internalMutation({
  args: {
    taskId: v.id("ingestQueue"),
    runAfter: v.number(),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, { taskId, runAfter, reason }) => {
    await ctx.db.patch(taskId, {
      status: "waiting",
      runAfter,
      lastError: reason,
      updatedAt: Date.now(),
    });
  },
});

export const countDue = internalQuery({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const queued = await ctx.db
      .query("ingestQueue")
      .withIndex("by_status_runAfter", (q) => q.eq("status", "queued"))
      .take(50);
    const waiting = await ctx.db
      .query("ingestQueue")
      .withIndex("by_status_runAfter", (q) => q.eq("status", "waiting"))
      .take(50);
    return [...queued, ...waiting].filter((t) => t.runAfter <= now).length;
  },
});

/** Seed rate-limit rows (idempotent). */
export const ensureRateLimits = mutation({
  args: {},
  handler: async (ctx) => {
    for (const [source, cfg] of Object.entries({
      fbref: { minIntervalMs: 7_000 },
      "football-data": { minIntervalMs: 6_000 },
      internal: { minIntervalMs: 0 },
    })) {
      const existing = await ctx.db
        .query("rateLimitState")
        .withIndex("by_source", (q) => q.eq("source", source))
        .unique();
      if (!existing) {
        const now = Date.now();
        await ctx.db.insert("rateLimitState", {
          source,
          minIntervalMs: cfg.minIntervalMs,
          lastRequestAt: 0,
          windowStartedAt: now,
          windowCount: 0,
        });
      }
    }
    return { ok: true };
  },
});

/** Add another task onto an existing job (used for paginated migrations). */
export const enqueueFollowUp = internalMutation({
  args: {
    jobId: v.id("ingestJobs"),
    source: v.union(
      v.literal("fbref"),
      v.literal("football-data"),
      v.literal("internal")
    ),
    taskType: v.string(),
    priority: v.number(),
    payload: v.any(),
    maxAttempts: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.jobId);
    if (!job) throw new Error("Job not found");
    const now = Date.now();
    await ctx.db.patch(args.jobId, {
      totalTasks: job.totalTasks + 1,
      status: "running",
      updatedAt: now,
    });
    return await ctx.db.insert("ingestQueue", {
      jobId: args.jobId,
      source: args.source,
      taskType: args.taskType,
      status: "queued",
      priority: args.priority,
      payload: args.payload,
      attempts: 0,
      maxAttempts: args.maxAttempts ?? 5,
      runAfter: now,
      createdAt: now,
      updatedAt: now,
    });
  },
});
