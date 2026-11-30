import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { calculateFit } from "./algo/fit";
import { parseHeightCm } from "./algo/physical";
import { ROLE_TEMPLATES } from "./algo/roles";
import type { RoleId } from "./algo/types";

/**
 * Live fit: player model × club system × role.
 * Uses stored tendencies; role ability peer-normalized against competition cohort if available.
 */
export const evaluate = query({
  args: {
    playerId: v.id("players"),
    systemId: v.id("systems"),
    roleId: v.string(),
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    const system = await ctx.db.get(args.systemId);
    if (!system) throw new Error("System not found");

    const seasonId = args.seasonId ?? system.seasonId;
    const player = await ctx.db.get(args.playerId);
    if (!player) throw new Error("Player not found");

    const model = await ctx.db
      .query("playerModels")
      .withIndex("by_player_season", (q) =>
        q.eq("playerId", args.playerId).eq("asOfSeasonId", seasonId)
      )
      .unique();
    if (!model) {
      return {
        error: "no_player_model",
        hint: "Run playerModels.recomputeForCompetition first",
      };
    }

    const statsRows = await ctx.db
      .query("playerSeasonStats")
      .withIndex("by_player_season", (q) =>
        q.eq("playerId", args.playerId).eq("seasonId", seasonId)
      )
      .take(3);
    const stats = statsRows[0];
    if (!stats) {
      return { error: "no_season_stats" };
    }

    // Cohort: same competition/year peers (capped)
    const peers = await ctx.db
      .query("playerSeasonStats")
      .withIndex("by_competition_year", (q) =>
        q.eq("competition", stats.competition).eq("seasonYear", stats.seasonYear)
      )
      .take(400);
    const cohort =
      peers.length > 0 ? peers.map((p) => p.per90) : [stats.per90];

    // Resolve template role id (st / rwb / …) from system role instance if needed
    let roleId = args.roleId as RoleId;
    if (!(roleId in ROLE_TEMPLATES)) {
      const meta = system.roleMeta.find((r) => r.id === args.roleId);
      if (meta) {
        const base = meta.position.toLowerCase();
        const map: Record<string, RoleId> = {
          rwb: "rwb",
          lwb: "lwb",
          rb: "rb",
          lb: "lb",
          cb: "cb",
          dm: "dm",
          cm: "cm",
          am: "am",
          rw: "rw",
          lw: "lw",
          st: "st",
          cf: "st",
          gk: "gk",
        };
        roleId = map[base] ?? (args.roleId.split("_")[0] as RoleId);
      }
    }

    const result = calculateFit({
      tendencies: model.tendencies as any,
      per90: stats.per90,
      cohort,
      player: {
        positions: stats.positions ?? player.positions,
        foot: player.foot,
        heightCm: parseHeightCm(player.height),
        formTrend: model.formTrend ?? 0,
        minutes: stats.totals.minutes,
      },
      roleId,
      style: system.style,
      ability: model.ability,
    });

    return {
      playerId: args.playerId,
      playerName: player.name,
      systemId: args.systemId,
      systemName: system.name,
      seasonId,
      ...result,
    };
  },
});

/** Rank players in a cohort for one system role. */
export const leaderboard = query({
  args: {
    systemId: v.id("systems"),
    roleId: v.string(),
    competition: v.string(),
    seasonYear: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const system = await ctx.db.get(args.systemId);
    if (!system) throw new Error("System not found");
    const limit = Math.min(args.limit ?? 50, 100);

    const stats = await ctx.db
      .query("playerSeasonStats")
      .withIndex("by_competition_year", (q) =>
        q.eq("competition", args.competition).eq("seasonYear", args.seasonYear)
      )
      .take(400);

    const cohort = stats.map((s) => s.per90);
    const roleId = (args.roleId.split("_")[0] || args.roleId) as RoleId;
    const board = [];

    for (const row of stats) {
      const player = await ctx.db.get(row.playerId);
      if (!player) continue;
      const model = await ctx.db
        .query("playerModels")
        .withIndex("by_player_season", (q) =>
          q.eq("playerId", row.playerId).eq("asOfSeasonId", system.seasonId)
        )
        .unique();
      if (!model) continue;

      const fit = calculateFit({
        tendencies: model.tendencies as any,
        per90: row.per90,
        cohort,
        player: {
          positions: row.positions ?? player.positions,
          foot: player.foot,
          heightCm: parseHeightCm(player.height),
          formTrend: model.formTrend ?? 0,
          minutes: row.totals.minutes,
        },
        roleId,
        style: system.style,
        ability: model.ability,
      });
      board.push({
        playerId: row.playerId,
        playerName: player.name,
        ...fit,
      });
    }

    return board
      .sort((a, b) => b.placementScore - a.placementScore)
      .slice(0, limit);
  },
});

/** Cache a fit evaluation for UI / LLM explainability. */
export const cacheEvaluation = mutation({
  args: {
    playerId: v.id("players"),
    systemId: v.id("systems"),
    roleId: v.string(),
    seasonId: v.id("seasons"),
    fit: v.number(),
    ability: v.number(),
    confidence: v.number(),
    placementScore: v.number(),
    matches: v.array(
      v.object({
        key: v.string(),
        label: v.string(),
        detail: v.string(),
      })
    ),
    gaps: v.array(
      v.object({
        key: v.string(),
        label: v.string(),
        detail: v.string(),
      })
    ),
    narrative: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("fitEvaluations")
      .withIndex("by_player_system_role", (q) =>
        q
          .eq("playerId", args.playerId)
          .eq("systemId", args.systemId)
          .eq("roleId", args.roleId)
      )
      .unique();

    const doc = {
      ...args,
      computedAt: Date.now(),
    };
    if (existing) {
      await ctx.db.patch(existing._id, doc);
      return existing._id;
    }
    return await ctx.db.insert("fitEvaluations", doc);
  },
});
