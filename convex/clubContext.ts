/**
 * Apply scraped club context from the weekly FBRef sync:
 * manager + formation mix → tenures, team.managerId, teamSeasonStyles, systems.
 *
 * On each matchweek sync, scraped Manager name is source of truth.
 * If it differs from team.managerId → close open tenures, open new one.
 * Formation mix drives style dials (no coach-name priors).
 */

import { mutation } from "./_generated/server";
import { v } from "convex/values";
import {
  inferStyleFromFormations,
  pickPrimaryFormation,
} from "./algo/clubStyle";
import {
  ROLE_TEMPLATES,
  defaultRoleMeta,
  reshapeDemands,
  styleFromRecord,
} from "./algo/roles";
import type { RoleId } from "./algo/types";
import type { Id } from "./_generated/dataModel";

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function normalizeName(name: string) {
  return name.replace(/\s+/g, " ").trim();
}

export const applyDiscoveredContext = mutation({
  args: {
    teamId: v.id("teams"),
    seasonId: v.id("seasons"),
    managerName: v.optional(v.string()),
    primaryFormation: v.optional(v.string()),
    formationFreq: v.record(v.string(), v.number()),
    asOfDate: v.optional(v.string()),
    source: v.string(),
    rebuildSystem: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const team = await ctx.db.get(args.teamId);
    if (!team) throw new Error("team not found");

    const asOf = args.asOfDate ?? todayIso();
    const freq = args.formationFreq;
    const primary =
      args.primaryFormation ??
      (Object.keys(freq).length > 0 ? pickPrimaryFormation(freq) : "4-3-3");

    const sum = Object.values(freq).reduce((a, b) => a + b, 0);
    const formationFreq =
      sum > 1.01
        ? Object.fromEntries(
            Object.entries(freq).map(([k, n]) => [k, n / sum])
          )
        : Object.keys(freq).length > 0
          ? freq
          : { [primary]: 1 };

    const style = inferStyleFromFormations(formationFreq, primary);

    let managerId: Id<"managers"> | undefined = team.managerId;
    let tenureChanged = false;

    if (args.managerName) {
      const name = normalizeName(args.managerName);
      const existingMgr = await ctx.db
        .query("managers")
        .filter((q) => q.eq(q.field("name"), name))
        .first();
      const discoveredId =
        existingMgr?._id ??
        (await ctx.db.insert("managers", { name }));

      if (team.managerId !== discoveredId) {
        const tenures = await ctx.db
          .query("managerTenures")
          .withIndex("by_team", (q) => q.eq("teamId", args.teamId))
          .collect();
        for (const t of tenures) {
          if (!t.endedAt) {
            await ctx.db.patch(t._id, {
              endedAt: asOf,
              source: args.source,
            });
          }
        }
        await ctx.db.insert("managerTenures", {
          managerId: discoveredId,
          teamId: args.teamId,
          startedAt: asOf,
          source: args.source,
        });
        await ctx.db.patch(args.teamId, { managerId: discoveredId });
        managerId = discoveredId;
        tenureChanged = true;
      } else {
        managerId = discoveredId;
        const open = (
          await ctx.db
            .query("managerTenures")
            .withIndex("by_manager_team", (q) =>
              q.eq("managerId", managerId!).eq("teamId", args.teamId)
            )
            .collect()
        ).find((t) => !t.endedAt);
        if (!open) {
          await ctx.db.insert("managerTenures", {
            managerId,
            teamId: args.teamId,
            startedAt: asOf,
            source: args.source,
          });
          tenureChanged = true;
        }
      }
    }

    const styleExisting = await ctx.db
      .query("teamSeasonStyles")
      .withIndex("by_team_season", (q) =>
        q.eq("teamId", args.teamId).eq("seasonId", args.seasonId)
      )
      .unique();

    const styleDoc = {
      teamId: args.teamId,
      seasonId: args.seasonId,
      managerId,
      primaryFormation: primary,
      formationFreq,
      style: {
        press: style.press,
        directness: style.directness,
        width: style.width,
        restDefenseRisk: style.restDefenseRisk,
      },
      metrics: {
        formation_samples: sum > 0 ? sum : Object.keys(formationFreq).length,
      },
      source: args.source,
      updatedAt: Date.now(),
    };

    const styleId = styleExisting
      ? (await ctx.db.patch(styleExisting._id, styleDoc), styleExisting._id)
      : await ctx.db.insert("teamSeasonStyles", styleDoc);

    let systemId: Id<"systems"> | undefined;
    if (args.rebuildSystem !== false) {
      const styleAxes = styleFromRecord(styleDoc.style);
      const formation = primary;
      const meta = defaultRoleMeta(formation);
      const roleDemands: Record<string, Record<string, number>> = {};
      const roleMeta = meta.map((m) => {
        const template = ROLE_TEMPLATES[m.templateId];
        const demands = reshapeDemands(template.demands, styleAxes, m.templateId);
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
      for (const id of Object.keys(ROLE_TEMPLATES) as RoleId[]) {
        if (!roleDemands[id]) {
          roleDemands[id] = reshapeDemands(
            ROLE_TEMPLATES[id].demands,
            styleAxes,
            id
          );
        }
      }

      const managerName =
        managerId != null
          ? ((await ctx.db.get(managerId))?.name ?? "Unknown")
          : "Unknown";

      const existingSys = await ctx.db
        .query("systems")
        .withIndex("by_team_season", (q) =>
          q.eq("teamId", args.teamId).eq("seasonId", args.seasonId)
        )
        .take(1);

      const sysDoc = {
        teamId: args.teamId,
        seasonId: args.seasonId,
        managerId,
        name: `${managerName} · ${formation}`,
        formation,
        style: styleDoc.style,
        roleDemands,
        roleMeta,
        computedAt: Date.now(),
      };

      if (existingSys[0]) {
        await ctx.db.patch(existingSys[0]._id, sysDoc);
        systemId = existingSys[0]._id;
      } else {
        systemId = await ctx.db.insert("systems", sysDoc);
      }
    }

    return {
      styleId,
      systemId,
      managerId,
      primaryFormation: primary,
      style: styleDoc.style,
      tenureChanged,
      formationFreq,
    };
  },
});
