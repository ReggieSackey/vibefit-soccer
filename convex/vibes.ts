/**
 * Vibe Computation - Convex Mutations and Queries
 * 
 * Integrates the vibe scoring system with the database.
 */

import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import {
  computeAllVibeScores,
  computeArchetypeMatches,
  computeVibeVector,
  getTopVibeTags,
  compareVibeSimilarity,
} from "./vibes/scoring";
import { VIBE_TAGS, getVibeTag, findVibeTagsBySynonym } from "./vibes/lexicon";
import type { VibeProfile } from "./vibes/types";

/**
 * Compute vibe profile for a single player profile
 * Updates the profile.vibe field
 */
export const computeVibeForProfile = mutation({
  args: {
    profileId: v.id("profiles"),
  },
  handler: async (ctx, args) => {
    const profile = await ctx.db.get(args.profileId);
    if (!profile) {
      throw new Error(`Profile ${args.profileId} not found`);
    }
    
    // Check if z-scores exist
    if (!profile.metrics.zScores) {
      throw new Error(
        `Profile ${args.profileId} has no z-scores. Run computeZScoresForSeason first.`
      );
    }
    
    // Get player for position info
    const player = await ctx.db.get(profile.playerId);
    const primaryPosition = player?.positions[0];
    
    // Compute vibe scores
    const vibeScores = computeAllVibeScores(profile.metrics.zScores.scores);
    
    // Compute archetype matches
    const archetypes = computeArchetypeMatches(vibeScores, primaryPosition);
    
    // Compute vibe vector
    const vector = computeVibeVector(vibeScores);
    
    // Update profile
    await ctx.db.patch(args.profileId, {
      vibe: {
        vector,
        vibeScores,
        archetypes,
        computedAt: Date.now(),
      } as any, // Cast because our schema uses optional 'any'
    });
    
    return {
      profileId: args.profileId,
      vibeScores: vibeScores.length,
      archetypes: archetypes.length,
      topVibes: getTopVibeTags(vibeScores, 3).map((v) => ({
        tag: getVibeTag(v.tagId)?.name,
        score: v.score,
      })),
    };
  },
});

/**
 * Compute vibes for all profiles in a season
 */
export const computeVibesForSeason = mutation({
  args: {
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args) => {
    const profiles = await ctx.db
      .query("profiles")
      .withIndex("by_season", (q) => q.eq("seasonId", args.seasonId))
      .collect();
    
    console.log(`Computing vibes for ${profiles.length} profiles...`);
    
    let computed = 0;
    let skipped = 0;
    const errors = [];
    
    for (const profile of profiles) {
      try {
        // Check if z-scores exist
        if (!profile.metrics.zScores) {
          skipped++;
          continue;
        }
        
        // Get player for position info
        const player = await ctx.db.get(profile.playerId);
        const primaryPosition = player?.positions[0];
        
        // Compute vibe scores
        const vibeScores = computeAllVibeScores(profile.metrics.zScores.scores);
        
        // Compute archetype matches
        const archetypes = computeArchetypeMatches(vibeScores, primaryPosition);
        
        // Compute vibe vector
        const vector = computeVibeVector(vibeScores);
        
        // Update profile
        await ctx.db.patch(profile._id, {
          vibe: {
            vector,
            vibeScores,
            archetypes,
            computedAt: Date.now(),
          } as any,
        });
        
        computed++;
      } catch (error) {
        errors.push({
          profileId: profile._id,
          error: (error as Error).message,
        });
      }
    }
    
    return {
      total: profiles.length,
      computed,
      skipped,
      errors,
    };
  },
});

/**
 * Get all available vibe tags
 */
export const listVibeTags = query({
  args: {},
  handler: async () => {
    return VIBE_TAGS.map((tag) => ({
      id: tag.id,
      name: tag.name,
      description: tag.description,
      category: tag.category,
      synonyms: tag.synonyms,
    }));
  },
});

/**
 * Search for players by vibe tags
 * Example: "good in the air", "pacy", "ruthless finisher"
 */
export const searchByVibeTags = query({
  args: {
    query: v.string(), // Natural language query
    seasonId: v.optional(v.id("seasons")),
    minScore: v.optional(v.number()), // Minimum vibe score (0-1)
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    // Find matching vibe tags
    const matchedTags = findVibeTagsBySynonym(args.query);
    
    if (matchedTags.length === 0) {
      return {
        query: args.query,
        matchedTags: [],
        players: [],
      };
    }
    
    // Get profiles with vibes
    let profiles = await ctx.db.query("profiles").collect();
    
    if (args.seasonId) {
      profiles = profiles.filter((p) => p.seasonId === args.seasonId);
    }
    
    // Filter to profiles with vibe data
    profiles = profiles.filter((p) => p.vibe && (p.vibe as any).vibeScores);
    
    // Score each profile based on matched tags
    const scoredPlayers = await Promise.all(
      profiles.map(async (profile) => {
        let totalScore = 0;
        let matchCount = 0;
        
        const vibeProfile = profile.vibe as VibeProfile;
        
        for (const tag of matchedTags) {
          const vibeScore = vibeProfile.vibeScores.find(
            (v) => v.tagId === tag.id
          );
          
          if (vibeScore && vibeScore.confidence > 0.5) {
            totalScore += vibeScore.score;
            matchCount++;
          }
        }
        
        const avgScore = matchCount > 0 ? totalScore / matchCount : 0;
        
        // Skip if below minimum
        if (args.minScore && avgScore < args.minScore) {
          return null;
        }
        
        const player = await ctx.db.get(profile.playerId);
        
        return {
          player,
          profile,
          matchScore: avgScore,
          matchedVibes: matchedTags.map((tag) => ({
            tagId: tag.id,
            tagName: tag.name,
            score: vibeProfile.vibeScores.find((v) => v.tagId === tag.id)?.score || 0,
          })),
        };
      })
    );
    
    // Filter nulls and sort by match score
    const validPlayers = scoredPlayers
      .filter((p) => p !== null)
      .sort((a, b) => b!.matchScore - a!.matchScore);
    
    // Apply limit
    const limited = args.limit
      ? validPlayers.slice(0, args.limit)
      : validPlayers;
    
    return {
      query: args.query,
      matchedTags: matchedTags.map((t) => t.name),
      players: limited,
    };
  },
});

/**
 * Get vibe profile for a player
 */
export const getVibeProfile = query({
  args: {
    profileId: v.id("profiles"),
  },
  handler: async (ctx, args) => {
    const profile = await ctx.db.get(args.profileId);
    if (!profile || !profile.vibe) {
      return null;
    }
    
    const player = await ctx.db.get(profile.playerId);
    const vibeProfile = profile.vibe as VibeProfile;
    
    // Enrich with tag names
    const vibeScores = vibeProfile.vibeScores.map((v) => ({
      ...v,
      tagName: getVibeTag(v.tagId)?.name,
      tagCategory: getVibeTag(v.tagId)?.category,
    }));
    
    // Get top vibes
    const topVibes = getTopVibeTags(vibeProfile.vibeScores, 5);
    
    return {
      player,
      profile,
      vibeScores,
      topVibes: topVibes.map((v) => ({
        ...v,
        tagName: getVibeTag(v.tagId)?.name,
      })),
      archetypes: vibeProfile.archetypes,
    };
  },
});

/**
 * Find similar players based on vibe vectors
 */
export const findSimilarPlayers = query({
  args: {
    profileId: v.id("profiles"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const sourceProfile = await ctx.db.get(args.profileId);
    if (!sourceProfile || !sourceProfile.vibe) {
      throw new Error("Profile not found or has no vibe data");
    }
    
    const sourcePlayer = await ctx.db.get(sourceProfile.playerId);
    
    // Get all profiles with vibes in same season
    const allProfiles = await ctx.db
      .query("profiles")
      .withIndex("by_season", (q) => q.eq("seasonId", sourceProfile.seasonId))
      .collect();
    
    // Compute similarity for each
    const similarities = await Promise.all(
      allProfiles
        .filter((p) => p._id !== args.profileId && p.vibe?.vector)
        .map(async (profile) => {
          const similarity = compareVibeSimilarity(
            sourceProfile.vibe!.vector!,
            profile.vibe!.vector!
          );
          
          const player = await ctx.db.get(profile.playerId);
          
          return {
            player,
            profile,
            similarity,
          };
        })
    );
    
    // Sort by similarity and take top N
    const sorted = similarities
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, args.limit || 10);
    
    return {
      sourcePlayer,
      sourceProfile,
      similar: sorted,
    };
  },
});

/**
 * Get vibe tag distribution for a season
 * Useful for understanding player population
 */
export const getVibeDistribution = query({
  args: {
    seasonId: v.id("seasons"),
    tagId: v.string(),
  },
  handler: async (ctx, args) => {
    const profiles = await ctx.db
      .query("profiles")
      .withIndex("by_season", (q) => q.eq("seasonId", args.seasonId))
      .collect();
    
    const vibeTag = getVibeTag(args.tagId);
    if (!vibeTag) {
      throw new Error(`Vibe tag ${args.tagId} not found`);
    }
    
    // Extract scores for this tag
    const scores = profiles
      .filter((p) => p.vibe && (p.vibe as any).vibeScores)
      .map((p) => {
        const vibeProfile = p.vibe as VibeProfile;
        const score = vibeProfile.vibeScores.find((v) => v.tagId === args.tagId);
        return score?.score || 0;
      })
      .filter((s) => s > 0);
    
    // Compute statistics
    const sorted = scores.sort((a, b) => a - b);
    const mean = scores.reduce((sum, s) => sum + s, 0) / scores.length;
    
    return {
      tag: vibeTag,
      count: scores.length,
      mean,
      median: sorted[Math.floor(sorted.length / 2)],
      min: sorted[0],
      max: sorted[sorted.length - 1],
      distribution: scores,
    };
  },
});

