/**
 * Fitness/Fit Calculation - Convex Integration
 * 
 * Queries and mutations for calculating player-role fit scores.
 */

import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { VibeScore } from "./vibes/types";
import {
  calculateRoleFit,
  calculateTacticFit,
  calculateSynergy,
  findBestPlayersForRole,
} from "./fitness/calculator";
import { getRoleExpectation } from "./fitness/roles";

/**
 * Calculate how well a specific player fits a specific role
 */
export const calculatePlayerRoleFit = query({
  args: {
    profileId: v.id("profiles"),
    roleId: v.string(),
  },
  handler: async (ctx, args) => {
    const profile = await ctx.db.get(args.profileId);
    if (!profile || !profile.vibe) {
      throw new Error("Profile not found or vibe not computed");
    }

    const player = await ctx.db.get(profile.playerId);
    if (!player) {
      throw new Error("Player not found");
    }

    const roleExpectation = getRoleExpectation(args.roleId);
    if (!roleExpectation) {
      throw new Error(`Role ${args.roleId} not found`);
    }

    // Get primary position (first in list)
    const position = player.positions[0] || "Unknown";

    const fit = calculateRoleFit(
      player._id,
      args.profileId,
      (profile.vibe as any).vibeScores,
      position,
      roleExpectation
    );

    return {
      fit,
      player,
      profile,
      roleExpectation,
    };
  },
});

/**
 * Calculate fit for a player across all roles in a tactic
 */
export const calculatePlayerTacticFit = query({
  args: {
    profileId: v.id("profiles"),
    tacticId: v.id("tactics"),
  },
  handler: async (ctx, args) => {
    const [profile, tactic] = await Promise.all([
      ctx.db.get(args.profileId),
      ctx.db.get(args.tacticId),
    ]);

    if (!profile || !profile.vibe) {
      throw new Error("Profile not found or vibe not computed");
    }
    if (!tactic) {
      throw new Error("Tactic not found");
    }

    const player = await ctx.db.get(profile.playerId);
    if (!player) {
      throw new Error("Player not found");
    }

    const position = player.positions[0] || "Unknown";
    const roleIds = tactic.roles.map((r) => r.id);

    const tacticFit = calculateTacticFit(
      player._id,
      args.profileId,
      (profile.vibe as any).vibeScores,
      position,
      tactic.sliders,
      roleIds
    );

    tacticFit.tacticId = args.tacticId;

    return {
      tacticFit,
      player,
      profile,
      tactic,
    };
  },
});

/**
 * Find best players for a specific role
 * Searches all profiles with computed vibes in a season
 */
export const findBestPlayersForRoleInSeason = query({
  args: {
    roleId: v.string(),
    seasonId: v.id("seasons"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const roleExpectation = getRoleExpectation(args.roleId);
    if (!roleExpectation) {
      throw new Error(`Role ${args.roleId} not found`);
    }

    // Get all profiles for this season with vibes
    const profiles = await ctx.db
      .query("profiles")
      .withIndex("by_season", (q) => q.eq("seasonId", args.seasonId))
      .filter((q) => q.neq(q.field("vibe"), undefined))
      .collect();

    if (profiles.length === 0) {
      return {
        roleId: args.roleId,
        roleExpectation,
        fits: [],
        season: await ctx.db.get(args.seasonId),
      };
    }

    // Get player data for each profile
    const playerProfiles = await Promise.all(
      profiles.map(async (profile) => {
        const player = await ctx.db.get(profile.playerId);
        if (!player || !profile.vibe) return null;

        return {
          playerId: player._id,
          profileId: profile._id,
          position: player.positions[0] || "Unknown",
          vibeScores: (profile.vibe as any).vibeScores as VibeScore[],
          player,
          profile,
        };
      })
    );

    const validProfiles = playerProfiles.filter((p) => p !== null);

    // Calculate fits
    const fits = findBestPlayersForRole(
      args.roleId,
      validProfiles,
      args.limit || 10
    );

    // Attach player data
    const fitsWithPlayers = await Promise.all(
      fits.map(async (fit) => {
        const profileData = validProfiles.find(
          (p) => p?.profileId === fit.profileId
        );
        return {
          ...fit,
          player: profileData?.player,
          profile: profileData?.profile,
        };
      })
    );

    return {
      roleId: args.roleId,
      roleExpectation,
      fits: fitsWithPlayers,
      season: await ctx.db.get(args.seasonId),
    };
  },
});

/**
 * Calculate synergy between two players in specific roles
 */
export const calculatePlayerSynergy = query({
  args: {
    profile1Id: v.id("profiles"),
    profile2Id: v.id("profiles"),
    role1Id: v.string(),
    role2Id: v.string(),
  },
  handler: async (ctx, args) => {
    const [profile1, profile2] = await Promise.all([
      ctx.db.get(args.profile1Id),
      ctx.db.get(args.profile2Id),
    ]);

    if (!profile1?.vibe || !profile2?.vibe) {
      throw new Error("Profiles not found or vibes not computed");
    }

    const [player1, player2] = await Promise.all([
      ctx.db.get(profile1.playerId),
      ctx.db.get(profile2.playerId),
    ]);

    if (!player1 || !player2) {
      throw new Error("Players not found");
    }

    const synergyScore = calculateSynergy(
      (profile1.vibe as any).vibeScores,
      (profile2.vibe as any).vibeScores,
      args.role1Id,
      args.role2Id
    );

    return {
      synergyScore,
      player1,
      player2,
      role1Id: args.role1Id,
      role2Id: args.role2Id,
    };
  },
});

/**
 * Analyze fit for an entire canvas
 * Calculates fit scores for all placed players and their synergies
 */
export const analyzeCanvasFit = query({
  args: {
    canvasId: v.id("canvases"),
  },
  handler: async (ctx, args) => {
    const canvas = await ctx.db.get(args.canvasId);
    if (!canvas) {
      throw new Error("Canvas not found");
    }

    const tactic = await ctx.db.get(canvas.tacticId);
    if (!tactic) {
      throw new Error("Tactic not found");
    }

    // Calculate fit for each placed player
    const placementFits = await Promise.all(
      canvas.placements
        .filter((p) => p.profileId)
        .map(async (placement) => {
          const profile = await ctx.db.get(placement.profileId!);
          if (!profile || !profile.vibe) return null;

          const player = await ctx.db.get(profile.playerId);
          if (!player) return null;

          const roleExpectation = getRoleExpectation(placement.roleId);
          if (!roleExpectation) return null;

          const fit = calculateRoleFit(
            player._id,
            profile._id,
            (profile.vibe as any).vibeScores,
            player.positions[0] || "Unknown",
            roleExpectation
          );

          return {
            ...placement,
            fit: fit.overallFit,
            fitDetail: fit,
            player,
            profile,
          };
        })
    );

    const validPlacements = placementFits.filter((p) => p !== null);

    // Calculate synergies between adjacent/connected players
    const synergies = [];
    for (let i = 0; i < validPlacements.length; i++) {
      for (let j = i + 1; j < validPlacements.length; j++) {
        const p1 = validPlacements[i]!;
        const p2 = validPlacements[j]!;

        // Check if players are "connected" (simple proximity check)
        // In future, use canvas.edges
        const synergy = calculateSynergy(
          (p1.profile!.vibe as any).vibeScores,
          (p2.profile!.vibe as any).vibeScores,
          p1.roleId,
          p2.roleId
        );

        if (Math.abs(synergy) > 0.3) {
          // Only show significant synergies
          synergies.push({
            player1: p1.player,
            player2: p2.player,
            role1: p1.roleId,
            role2: p2.roleId,
            synergy,
          });
        }
      }
    }

    // Calculate overall canvas fit
    const overallFit =
      validPlacements.reduce((sum, p) => sum + p.fit, 0) /
      Math.max(validPlacements.length, 1);

    // Find weaknesses (roles with poor fit or empty)
    const weaknesses = canvas.placements
      .filter((p) => {
        if (!p.profileId) return true; // Empty role
        const placement = validPlacements.find(
          (vp) => vp?.roleId === p.roleId
        );
        return placement && placement.fit < 0.6;
      })
      .map((p) => ({
        roleId: p.roleId,
        issue: p.profileId ? "poor_fit" : "empty",
        severity: p.profileId
          ? 1 - (validPlacements.find((vp) => vp?.roleId === p.roleId)?.fit || 0)
          : 1,
      }));

    // Find strengths (areas where team excels)
    const strengths = [];
    
    // Check pressing strength
    const pressers = validPlacements.filter((p) => {
      const presserVibes = (p.profile!.vibe as any).vibeScores.filter(
        (v: VibeScore) => v.tagId === "aggressive_presser" && v.score > 0.6
      );
      return presserVibes.length > 0;
    });
    if (pressers.length >= 5) {
      strengths.push({
        area: "pressing",
        score: pressers.length / validPlacements.length,
        players: pressers.map((p) => p.player!._id),
      });
    }

    return {
      canvas,
      tactic,
      overallFit,
      placements: validPlacements,
      synergies,
      weaknesses,
      strengths,
    };
  },
});

/**
 * Update canvas placements with fit scores
 * Run this after placing players to compute and store fit
 */
export const updateCanvasFitScores = mutation({
  args: {
    canvasId: v.id("canvases"),
  },
  handler: async (ctx, args) => {
    const canvas = await ctx.db.get(args.canvasId);
    if (!canvas) {
      throw new Error("Canvas not found");
    }

    const tactic = await ctx.db.get(canvas.tacticId);
    if (!tactic) {
      throw new Error("Tactic not found");
    }

    // Calculate fit for each placement
    const updatedPlacements = await Promise.all(
      canvas.placements.map(async (placement) => {
        if (!placement.profileId) {
          return { ...placement, fitScore: undefined };
        }

        const profile = await ctx.db.get(placement.profileId);
        if (!profile || !profile.vibe) {
          return { ...placement, fitScore: undefined };
        }

        const player = await ctx.db.get(profile.playerId);
        if (!player) {
          return { ...placement, fitScore: undefined };
        }

        const roleExpectation = getRoleExpectation(placement.roleId);
        if (!roleExpectation) {
          return { ...placement, fitScore: undefined };
        }

        const fit = calculateRoleFit(
          player._id,
          profile._id,
          (profile.vibe as any).vibeScores,
          player.positions[0] || "Unknown",
          roleExpectation
        );

        return {
          ...placement,
          fitScore: fit.overallFit,
        };
      })
    );

    // Update canvas
    await ctx.db.patch(args.canvasId, {
      placements: updatedPlacements,
      updatedAt: Date.now(),
    });

    return await ctx.db.get(args.canvasId);
  },
});

