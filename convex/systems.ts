import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import {
  ROLE_TEMPLATES,
  defaultRoleMeta,
  reshapeDemands,
  styleFromRecord,
} from "./algo/roles";
import type { RoleId } from "./algo/types";

/**
 * Build / refresh a club system from teamSeasonStyles (+ optional name).
 * Style reshapes every role's demand vector.
 */
export const buildFromTeamStyle = mutation({
  args: {
    teamId: v.id("teams"),
    seasonId: v.id("seasons"),
    name: v.optional(v.string()),
    legacyTacticId: v.optional(v.id("tactics")),
  },
  handler: async (ctx, args) => {
    const styleRow = await ctx.db
      .query("teamSeasonStyles")
      .withIndex("by_team_season", (q) =>
        q.eq("teamId", args.teamId).eq("seasonId", args.seasonId)
      )
      .unique();
    if (!styleRow) {
      throw new Error("No teamSeasonStyles row — scrape/upsert style first");
    }

    const style = styleFromRecord(styleRow.style);
    const formation = styleRow.primaryFormation || "4-3-3";
    const meta = defaultRoleMeta(formation);

    const roleDemands: Record<string, Record<string, number>> = {};
    const roleMeta = meta.map((m) => {
      const template = ROLE_TEMPLATES[m.templateId];
      const demands = reshapeDemands(template.demands, style, m.templateId);
      // Store under both instance id and template id for flexible lookup
      roleDemands[m.id] = demands;
      roleDemands[m.templateId] = demands;
      return {
        id: m.id,
        position: m.position,
        label: m.label,
        defaultX: m.defaultX,
        defaultY: m.defaultY,
      };
    });

    // Also ensure bare template keys exist for evaluate-by-roleId calls
    for (const id of Object.keys(ROLE_TEMPLATES) as RoleId[]) {
      if (!roleDemands[id]) {
        roleDemands[id] = reshapeDemands(
          ROLE_TEMPLATES[id].demands,
          style,
          id
        );
      }
    }

    const managerName = styleRow.managerId
      ? ((await ctx.db.get(styleRow.managerId))?.name ?? null)
      : null;

    const existing = await ctx.db
      .query("systems")
      .withIndex("by_team_season", (q) =>
        q.eq("teamId", args.teamId).eq("seasonId", args.seasonId)
      )
      .take(1);

    const doc = {
      teamId: args.teamId,
      seasonId: args.seasonId,
      managerId: styleRow.managerId,
      name:
        args.name ??
        (managerName
          ? `${managerName} · ${formation}`
          : `${formation} · press ${Math.round(style.press * 100)} / width ${Math.round(style.width * 100)}`),
      formation,
      style: {
        press: style.press,
        directness: style.directness,
        width: style.width,
        restDefenseRisk: style.restDefenseRisk,
      },
      roleDemands,
      roleMeta,
      legacyTacticId: args.legacyTacticId,
      computedAt: Date.now(),
    };

    if (existing[0]) {
      await ctx.db.patch(existing[0]._id, doc);
      return existing[0]._id;
    }
    return await ctx.db.insert("systems", doc);
  },
});

/**
 * Upsert a system directly (when style is known without a teamSeasonStyles row).
 */
export const upsertDirect = mutation({
  args: {
    teamId: v.id("teams"),
    seasonId: v.id("seasons"),
    managerId: v.optional(v.id("managers")),
    name: v.string(),
    formation: v.string(),
    style: v.record(v.string(), v.number()),
    legacyTacticId: v.optional(v.id("tactics")),
  },
  handler: async (ctx, args) => {
    const style = styleFromRecord(args.style);
    const meta = defaultRoleMeta(args.formation);
    const roleDemands: Record<string, Record<string, number>> = {};
    const roleMeta = meta.map((m) => {
      roleDemands[m.id] = reshapeDemands(
        ROLE_TEMPLATES[m.templateId].demands,
        style,
        m.templateId
      );
      roleDemands[m.templateId] = roleDemands[m.id];
      return {
        id: m.id,
        position: m.position,
        label: m.label,
        defaultX: m.defaultX,
        defaultY: m.defaultY,
      };
    });
    for (const id of Object.keys(ROLE_TEMPLATES) as RoleId[]) {
      if (!roleDemands[id]) {
        roleDemands[id] = reshapeDemands(ROLE_TEMPLATES[id].demands, style, id);
      }
    }

    const existing = await ctx.db
      .query("systems")
      .withIndex("by_team_season", (q) =>
        q.eq("teamId", args.teamId).eq("seasonId", args.seasonId)
      )
      .take(1);

    const doc = {
      teamId: args.teamId,
      seasonId: args.seasonId,
      managerId: args.managerId,
      name: args.name,
      formation: args.formation,
      style: {
        press: style.press,
        directness: style.directness,
        width: style.width,
        restDefenseRisk: style.restDefenseRisk,
      },
      roleDemands,
      roleMeta,
      legacyTacticId: args.legacyTacticId,
      computedAt: Date.now(),
    };

    if (existing[0]) {
      await ctx.db.patch(existing[0]._id, doc);
      return existing[0]._id;
    }
    return await ctx.db.insert("systems", doc);
  },
});

export const getByTeamSeason = query({
  args: {
    teamId: v.id("teams"),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("systems")
      .withIndex("by_team_season", (q) =>
        q.eq("teamId", args.teamId).eq("seasonId", args.seasonId)
      )
      .take(1);
    return rows[0] ?? null;
  },
});

export const get = query({
  args: { systemId: v.id("systems") },
  handler: async (ctx, { systemId }) => ctx.db.get(systemId),
});
