import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

/**
 * Save chat session
 * Updates existing or creates new
 */
export const save = mutation({
  args: {
    sessionId: v.optional(v.id("chatSessions")),
    clubId: v.id("teams"),
    seasonId: v.id("seasons"),
    name: v.string(),
    messages: v.array(v.any()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    if (args.sessionId) {
      // Update existing session
      const existing = await ctx.db.get(args.sessionId);
      if (!existing) {
        throw new Error(`Session not found: ${args.sessionId}`);
      }
      
      await ctx.db.patch(args.sessionId, {
        messages: args.messages,
        name: args.name,
        updatedAt: now,
      });
      return args.sessionId;
    } else {
      // Create new session
      const sessionId = await ctx.db.insert("chatSessions", {
        clubId: args.clubId,
        seasonId: args.seasonId,
        name: args.name,
        messages: args.messages,
        createdAt: now,
        updatedAt: now,
        isPinned: false,
      });
      return sessionId;
    }
  },
});

/**
 * Load chat session by ID
 */
export const load = mutation({
  args: {
    sessionId: v.id("chatSessions"),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.sessionId);
    
    if (!session) {
      throw new Error(`Session not found: ${args.sessionId}`);
    }
    
    return session;
  },
});

/**
 * List all sessions for a club/season
 */
export const list = query({
  args: {
    clubId: v.id("teams"),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args) => {
    const sessions = await ctx.db
      .query("chatSessions")
      .withIndex("by_club_season", (q) =>
        q.eq("clubId", args.clubId).eq("seasonId", args.seasonId)
      )
      .order("desc")
      .take(50); // Limit to recent 50

    return sessions;
  },
});

/**
 * Delete session
 */
export const deleteSession = mutation({
  args: {
    sessionId: v.id("chatSessions"),
  },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.sessionId);
  },
});

/**
 * Toggle pin status
 */
export const togglePin = mutation({
  args: {
    sessionId: v.id("chatSessions"),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.sessionId);
    
    if (!session) {
      throw new Error("Session not found");
    }
    
    await ctx.db.patch(args.sessionId, {
      isPinned: !session.isPinned,
    });
  },
});




