import { mutation } from "../_generated/server";
import { v } from "convex/values";
import { normalizeToCanonicalPer90 } from "../lib/canonicalStats";

/**
 * @deprecated Do not use for production sync. FBRef scrapes must go through
 * `ingest/fbrefFetch` (anti-bot provider). Kept only for emergency offline recovery.
 */
export const seedPlayerSeasonStats = mutation({
  args: {
    seasonId: v.id("seasons"),
    teamId: v.id("teams"),
    competition: v.string(),
    seasonYear: v.string(),
    source: v.optional(v.string()),
    players: v.array(
      v.object({
        playerId: v.id("players"),
        positions: v.optional(v.array(v.string())),
        minutes: v.number(),
        appearances: v.number(),
        goals: v.number(),
        assists: v.number(),
        raw: v.record(v.string(), v.number()),
        sourceExternalId: v.optional(v.string()),
      })
    ),
  },
  handler: async (ctx, args) => {
    let upserted = 0;
    for (const p of args.players) {
      if (p.minutes <= 0) continue;
      const per90 = normalizeToCanonicalPer90(p.raw, p.minutes);
      // Prefer explicit per90 rates when provided
      if (p.raw.goals_per90) per90.goals_per90 = p.raw.goals_per90;
      if (p.raw.assists_per90) per90.assists_per90 = p.raw.assists_per90;

      const existing = await ctx.db
        .query("playerSeasonStats")
        .withIndex("by_player_season", (q) =>
          q.eq("playerId", p.playerId).eq("seasonId", args.seasonId)
        )
        .collect();
      const match =
        existing.find((r) => r.competition === args.competition) ?? existing[0];

      const doc = {
        playerId: p.playerId,
        seasonId: args.seasonId,
        teamId: args.teamId,
        competition: args.competition,
        seasonYear: args.seasonYear,
        positions: p.positions,
        totals: {
          minutes: p.minutes,
          appearances: p.appearances,
          goals: p.goals,
          assists: p.assists,
        },
        per90,
        source: args.source ?? "squad_snapshot",
        sourceExternalId: p.sourceExternalId,
        updatedAt: Date.now(),
      };

      if (match) await ctx.db.patch(match._id, doc);
      else await ctx.db.insert("playerSeasonStats", doc);
      upserted++;
    }
    return { upserted };
  },
});
