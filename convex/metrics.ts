/**
 * Metrics Computation
 * 
 * Functions for computing derived metrics and z-scores.
 * Z-scores allow relative comparison: "Player X is 1.5 std devs above average"
 */

import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

/**
 * Statistical helper: Calculate mean
 */
function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, val) => sum + val, 0) / values.length;
}

/**
 * Statistical helper: Calculate standard deviation
 */
function stdDev(values: number[], meanValue: number): number {
  if (values.length === 0) return 0;
  const squaredDiffs = values.map((val) => Math.pow(val - meanValue, 2));
  const variance = mean(squaredDiffs);
  return Math.sqrt(variance);
}

/**
 * Compute z-score: (value - mean) / stdDev
 */
function zScore(value: number, meanValue: number, stdDevValue: number): number {
  if (stdDevValue === 0) return 0;
  return (value - meanValue) / stdDevValue;
}

/**
 * Get all metric keys from profiles
 */
function extractMetricKeys(profiles: any[]): string[] {
  const keys = new Set<string>();
  
  for (const profile of profiles) {
    if (profile.metrics?.per90) {
      for (const key of Object.keys(profile.metrics.per90)) {
        if (key !== "additional" && typeof profile.metrics.per90[key] === "number") {
          keys.add(key);
        }
      }
    }
  }
  
  return Array.from(keys);
}

/**
 * Compute z-scores for a season
 * Groups by position and calculates relative stats
 */
export const computeZScoresForSeason = mutation({
  args: {
    seasonId: v.id("seasons"),
    minMinutes: v.optional(v.number()), // Minimum minutes to include (default 450 = 5 full games)
  },
  handler: async (ctx, args) => {
    const minMinutes = args.minMinutes ?? 450;
    
    // 1. Get all profiles for this season
    const allProfiles = await ctx.db
      .query("profiles")
      .withIndex("by_season", (q) => q.eq("seasonId", args.seasonId))
      .collect();
    
    // Filter by minimum minutes
    const profiles = allProfiles.filter(
      (p) => p.metrics.totals.minutes >= minMinutes
    );
    
    console.log(`Computing z-scores for ${profiles.length} profiles`);
    
    // 2. Get players to extract positions
    const playersMap = new Map();
    for (const profile of profiles) {
      const player = await ctx.db.get(profile.playerId);
      playersMap.set(profile._id, player);
    }
    
    // 3. Group profiles by primary position
    const profilesByPosition = new Map<string, any[]>();
    
    for (const profile of profiles) {
      const player = playersMap.get(profile._id);
      if (!player || !player.positions || player.positions.length === 0) continue;
      
      const position = player.positions[0]; // Use primary position
      
      if (!profilesByPosition.has(position)) {
        profilesByPosition.set(position, []);
      }
      profilesByPosition.get(position)!.push({
        profileId: profile._id,
        profile,
      });
    }
    
    // 4. Compute z-scores for each position group
    let updatedCount = 0;
    
    for (const [position, positionProfiles] of profilesByPosition.entries()) {
      // Skip if too few players in this position
      if (positionProfiles.length < 3) {
        console.log(`Skipping ${position}: only ${positionProfiles.length} players`);
        continue;
      }
      
      console.log(`Processing ${position}: ${positionProfiles.length} players`);
      
      // Extract metric keys
      const metricKeys = extractMetricKeys(
        positionProfiles.map((p) => p.profile)
      );
      
      // Compute mean and std dev for each metric
      const stats = new Map<string, { mean: number; stdDev: number }>();
      
      for (const key of metricKeys) {
        const values = positionProfiles
          .map((p) => (p.profile.metrics.per90 as any)[key])
          .filter((v) => typeof v === "number" && !isNaN(v));
        
        if (values.length === 0) continue;
        
        const meanValue = mean(values);
        const stdDevValue = stdDev(values, meanValue);
        
        stats.set(key, { mean: meanValue, stdDev: stdDevValue });
      }
      
      // Compute z-scores for each player
      for (const { profileId, profile } of positionProfiles) {
        const zScores: Record<string, number> = {};
        
        for (const key of metricKeys) {
          const value = (profile.metrics.per90 as any)[key];
          if (typeof value !== "number" || isNaN(value)) continue;
          
          const stat = stats.get(key);
          if (!stat) continue;
          
          zScores[key] = zScore(value, stat.mean, stat.stdDev);
        }
        
        // Update profile with z-scores
        await ctx.db.patch(profileId, {
          metrics: {
            ...profile.metrics,
            zScores: {
              byPosition: position,
              byLeague: "Combined", // TODO: Could separate by league/comp
              scores: zScores,
            },
          },
        });
        
        updatedCount++;
      }
    }
    
    return {
      updated: updatedCount,
      positions: Array.from(profilesByPosition.keys()),
      totalProfiles: profiles.length,
    };
  },
});

/**
 * Compute z-scores for all seasons
 * Useful after bulk import
 */
export const computeZScoresForAllSeasons = mutation({
  args: {
    minMinutes: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    // Get all seasons
    const seasons = await ctx.db.query("seasons").collect();
    
    console.log(`Processing ${seasons.length} seasons...`);
    
    return {
      message: `Please run computeZScoresForSeason for each season individually`,
      seasons: seasons.map(s => ({
        id: s._id,
        name: `${s.year} ${s.comp}`
      })),
    };
  },
});

/**
 * Get z-score distribution for a metric
 * Useful for visualizing how players compare
 */
export const getMetricDistribution = query({
  args: {
    seasonId: v.id("seasons"),
    metric: v.string(),
    position: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const profiles = await ctx.db
      .query("profiles")
      .withIndex("by_season", (q) => q.eq("seasonId", args.seasonId))
      .collect();
    
    // Filter by position if specified
    let filteredProfiles = profiles;
    if (args.position) {
      const filtered = [];
      for (const profile of profiles) {
        const player = await ctx.db.get(profile.playerId);
        if (player?.positions.includes(args.position)) {
          filtered.push(profile);
        }
      }
      filteredProfiles = filtered;
    }
    
    // Extract metric values
    const values = filteredProfiles
      .map((p) => ({
        playerId: p.playerId,
        value: (p.metrics.per90 as any)[args.metric],
        zScore: p.metrics.zScores?.scores?.[args.metric],
      }))
      .filter((v) => typeof v.value === "number" && !isNaN(v.value));
    
    // Sort by value
    values.sort((a, b) => (b.value as number) - (a.value as number));
    
    return {
      metric: args.metric,
      count: values.length,
      distribution: values,
    };
  },
});

/**
 * Get top players for a metric
 */
export const getTopPlayersForMetric = query({
  args: {
    seasonId: v.id("seasons"),
    metric: v.string(),
    position: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const profiles = await ctx.db
      .query("profiles")
      .withIndex("by_season", (q) => q.eq("seasonId", args.seasonId))
      .collect();
    
    // Filter by position if specified
    let filteredProfiles = profiles;
    if (args.position) {
      const filtered = [];
      for (const profile of profiles) {
        const player = await ctx.db.get(profile.playerId);
        if (player?.positions.includes(args.position)) {
          filtered.push(profile);
        }
      }
      filteredProfiles = filtered;
    }
    
    // Extract and sort by metric
    const playerData = await Promise.all(
      filteredProfiles
        .filter((p) => typeof (p.metrics.per90 as any)[args.metric] === "number")
        .map(async (profile) => {
          const player = await ctx.db.get(profile.playerId);
          return {
            player,
            profile,
            value: (profile.metrics.per90 as any)[args.metric],
            zScore: profile.metrics.zScores?.scores?.[args.metric],
          };
        })
    );
    
    // Sort by value descending and take top N
    return playerData
      .sort((a, b) => (b.value as number) - (a.value as number))
      .slice(0, args.limit || 10);
  },
});

