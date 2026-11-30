import { internalMutation, internalQuery } from "../_generated/server";
import { v } from "convex/values";

/** Sports Reference: ≤10 requests / minute for FBRef. */
export const SOURCE_DEFAULTS = {
  fbref: { minIntervalMs: 7_000 },
  "football-data": { minIntervalMs: 6_000 },
  internal: { minIntervalMs: 0 },
} as const;

export const getState = internalQuery({
  args: { source: v.string() },
  handler: async (ctx, { source }) => {
    return await ctx.db
      .query("rateLimitState")
      .withIndex("by_source", (q) => q.eq("source", source))
      .unique();
  },
});

/**
 * Reserve a request slot. Returns when the caller may fire (epoch ms).
 * Does not sleep — callers schedule with runAfter.
 */
export const reserve = internalMutation({
  args: { source: v.string() },
  handler: async (ctx, { source }) => {
    const defaults =
      SOURCE_DEFAULTS[source as keyof typeof SOURCE_DEFAULTS] ?? {
        minIntervalMs: 7_000,
      };
    const now = Date.now();
    const existing = await ctx.db
      .query("rateLimitState")
      .withIndex("by_source", (q) => q.eq("source", source))
      .unique();

    if (!existing) {
      const id = await ctx.db.insert("rateLimitState", {
        source,
        minIntervalMs: defaults.minIntervalMs,
        lastRequestAt: now,
        windowStartedAt: now,
        windowCount: 1,
      });
      return { stateId: id, runAt: now };
    }

    if (existing.blockedUntil && existing.blockedUntil > now) {
      return { stateId: existing._id, runAt: existing.blockedUntil };
    }

    const runAt = Math.max(now, existing.lastRequestAt + existing.minIntervalMs);
    await ctx.db.patch(existing._id, {
      lastRequestAt: runAt,
      windowCount: existing.windowCount + 1,
    });
    return { stateId: existing._id, runAt };
  },
});

export const markBlocked = internalMutation({
  args: {
    source: v.string(),
    blockedForMs: v.number(),
  },
  handler: async (ctx, { source, blockedForMs }) => {
    const existing = await ctx.db
      .query("rateLimitState")
      .withIndex("by_source", (q) => q.eq("source", source))
      .unique();
    const until = Date.now() + blockedForMs;
    if (!existing) {
      await ctx.db.insert("rateLimitState", {
        source,
        minIntervalMs:
          SOURCE_DEFAULTS[source as keyof typeof SOURCE_DEFAULTS]?.minIntervalMs ??
          7_000,
        lastRequestAt: Date.now(),
        windowStartedAt: Date.now(),
        windowCount: 0,
        blockedUntil: until,
      });
      return until;
    }
    await ctx.db.patch(existing._id, { blockedUntil: until });
    return until;
  },
});
