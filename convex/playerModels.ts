import {
  internalMutation,
  mutation,
  query,
} from "./_generated/server";
import { v } from "convex/values";
import { computeAbility, computeConfidence } from "./algo/ability";
import { computeFormTrend } from "./algo/form";
import { computeTendencies } from "./algo/tendencies";
import { calculateFit } from "./algo/fit";
import type { RoleId } from "./algo/types";
import { parseHeightCm } from "./algo/physical";

/**
 * Recompute player models for a competition/season cohort.
 * Peer-normalizes tendencies + ability within the loaded cohort.
 */
export const recomputeForCompetition = mutation({
  args: {
    seasonId: v.id("seasons"),
    competition: v.string(),
    seasonYear: v.optional(v.string()),
    limit: v.optional(v.number()),
    // Process only rows [offset, offset+size) of the cohort. The FULL cohort is
    // still read for peer-normalization, so results are identical to a single
    // full run — this only bounds per-mutation work so large leagues fit
    // Convex's mutation time budget. Omit for the legacy full pass.
    window: v.optional(v.object({ offset: v.number(), size: v.number() })),
  },
  handler: async (ctx, args) => {
    // Cohort-read cap. Work per mutation is bounded by `window`, not by this,
    // so it only needs to exceed the largest league-season (~800 rows for a
    // Big-5 league incl. small-sample players). Guarded by the loader.
    const limit = Math.min(args.limit ?? 2000, 2000);
    const season = await ctx.db.get(args.seasonId);
    if (!season) throw new Error("Season not found");

    const year = args.seasonYear ?? season.year;
    const rows = await ctx.db
      .query("playerSeasonStats")
      .withIndex("by_competition_year", (q) =>
        q.eq("competition", args.competition).eq("seasonYear", year)
      )
      .take(limit);

    // Fallback: season index if year denorm missing
    let stats = rows;
    if (stats.length === 0) {
      const bySeason = await ctx.db
        .query("playerSeasonStats")
        .withIndex("by_season", (q) => q.eq("seasonId", args.seasonId))
        .take(limit);
      stats = bySeason.filter((r) => r.competition === args.competition);
    }

    // Cohort is ALWAYS the full set (normalization must not depend on the window).
    const cohort = stats.map((s) => s.per90);
    // Only the work loop is windowed.
    const toProcess = args.window
      ? stats.slice(args.window.offset, args.window.offset + args.window.size)
      : stats;
    let upserted = 0;

    for (const row of toProcess) {
      const player = await ctx.db.get(row.playerId);
      if (!player) continue;

      const ability = computeAbility(row.per90, cohort);
      const tendencies = computeTendencies(row.per90, cohort);
      const confidence = computeConfidence(row.totals.minutes);

      // Form from match logs if present
      const yearVariants = Array.from(
        new Set([year, year.replace("/", "-"), year.replace("-", "/")])
      );
      let logDoc = null;
      for (const y of yearVariants) {
        logDoc = await ctx.db
          .query("playerMatchLogs")
          .withIndex("by_player_season_comp", (q) =>
            q
              .eq("playerId", row.playerId)
              .eq("seasonYear", y)
              .eq("competition", args.competition)
          )
          .unique();
        if (logDoc) break;
      }
      if (!logDoc) {
        const anyLogs = await ctx.db
          .query("playerMatchLogs")
          .withIndex("by_player", (q) => q.eq("playerId", row.playerId))
          .take(1);
        logDoc = anyLogs[0] ?? null;
      }

      let formTrend: number | undefined;
      let form:
        | {
            seasonOutputPer90: number;
            recentOutputPer90: number;
            recentWindow: number;
            matchCount: number;
            computedAt: number;
          }
        | undefined;

      if (logDoc && logDoc.matches?.length) {
        const f = computeFormTrend(logDoc.matches);
        formTrend = f.formTrend;
        form = {
          seasonOutputPer90: f.seasonOutputPer90,
          recentOutputPer90: f.recentOutputPer90,
          recentWindow: 5,
          matchCount: f.matchCount,
          computedAt: Date.now(),
        };
      }

      // Role affinities for common roles (no club style — neutral 0.5 style)
      const identity = {
        positions: row.positions ?? player.positions ?? [],
        foot: player.foot,
        heightCm: parseHeightCm(player.height),
        formTrend: formTrend ?? 0,
        minutes: row.totals.minutes,
      };
      const neutralStyle = {
        press: 0.5,
        directness: 0.5,
        width: 0.5,
        restDefenseRisk: 0.5,
      };
      const roleAffinities: Record<string, number> = {};
      for (const roleId of ["st", "rwb", "lwb", "cb", "cm", "dm", "am", "rw", "lw"] as RoleId[]) {
        const fit = calculateFit({
          tendencies,
          per90: row.per90,
          cohort,
          player: identity,
          roleId,
          style: neutralStyle,
          ability,
        });
        roleAffinities[roleId] = fit.fit;
      }

      const existing = await ctx.db
        .query("playerModels")
        .withIndex("by_player_season", (q) =>
          q.eq("playerId", row.playerId).eq("asOfSeasonId", args.seasonId)
        )
        .unique();

      const doc = {
        playerId: row.playerId,
        asOfSeasonId: args.seasonId,
        ability,
        tendencies,
        confidence,
        formTrend,
        form,
        roleAffinities,
        evidence: {
          competition: args.competition,
          minutes: row.totals.minutes,
          cohortSize: cohort.length,
        },
        computedAt: Date.now(),
      };

      if (existing) {
        await ctx.db.patch(existing._id, doc);
      } else {
        await ctx.db.insert("playerModels", doc);
      }
      upserted++;
    }

    return { upserted, cohortSize: cohort.length, competition: args.competition, processed: toProcess.length };
  },
});

export const getByPlayerSeason = query({
  args: {
    playerId: v.id("players"),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("playerModels")
      .withIndex("by_player_season", (q) =>
        q.eq("playerId", args.playerId).eq("asOfSeasonId", args.seasonId)
      )
      .unique();
  },
});

export const getLatestForPlayer = query({
  args: { playerId: v.id("players") },
  handler: async (ctx, { playerId }) => {
    const rows = await ctx.db
      .query("playerModels")
      .withIndex("by_player", (q) => q.eq("playerId", playerId))
      .take(5);
    return rows.sort((a, b) => b.computedAt - a.computedAt)[0] ?? null;
  },
});

/** Internal: apply form onto an existing model after match-log upsert. */
export const patchForm = internalMutation({
  args: {
    playerId: v.id("players"),
    seasonId: v.optional(v.id("seasons")),
    formTrend: v.number(),
    seasonOutputPer90: v.number(),
    recentOutputPer90: v.number(),
    matchCount: v.number(),
  },
  handler: async (ctx, args) => {
    let model = null;
    if (args.seasonId) {
      model = await ctx.db
        .query("playerModels")
        .withIndex("by_player_season", (q) =>
          q.eq("playerId", args.playerId).eq("asOfSeasonId", args.seasonId!)
        )
        .unique();
    }
    if (!model) {
      const rows = await ctx.db
        .query("playerModels")
        .withIndex("by_player", (q) => q.eq("playerId", args.playerId))
        .take(3);
      model = rows.sort((a, b) => b.computedAt - a.computedAt)[0] ?? null;
    }
    if (!model) return null;
    await ctx.db.patch(model._id, {
      formTrend: args.formTrend,
      form: {
        seasonOutputPer90: args.seasonOutputPer90,
        recentOutputPer90: args.recentOutputPer90,
        recentWindow: 5,
        matchCount: args.matchCount,
        computedAt: Date.now(),
      },
      computedAt: Date.now(),
    });
    return model._id;
  },
});
