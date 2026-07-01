import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";

/**
 * Get players for canvas with their profiles and fit scores
 */
export const getPlayersForCanvas = query({
  args: {
    seasonId: v.optional(v.id("seasons")),
    positionFilter: v.optional(v.string()),
    searchQuery: v.optional(v.string()),
    limit: v.optional(v.number()),
    tacticId: v.optional(v.id("tactics")),
    roleId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Get all players
    let players = await ctx.db.query("players").collect();
    
    // Apply search filter
    if (args.searchQuery) {
      const search = args.searchQuery.toLowerCase();
      players = players.filter((p) =>
        p.name.toLowerCase().includes(search)
      );
    }
    
    // Apply position filter
    if (args.positionFilter) {
      players = players.filter((p) =>
        p.positions.includes(args.positionFilter!)
      );
    }
    
    // Get season (default to most recent)
    let seasonId = args.seasonId;
    if (!seasonId) {
      const seasons = await ctx.db.query("seasons").collect();
      seasons.sort((a, b) => {
        const yearA = typeof a.year === 'string' ? parseInt(a.year) : a.year;
        const yearB = typeof b.year === 'string' ? parseInt(b.year) : b.year;
        return yearB - yearA;
      });
      seasonId = seasons[0]?._id;
    }
    
    if (!seasonId) {
      return { players: [], season: null };
    }
    
    // Get profiles for each player
    const playersWithProfiles = await Promise.all(
      players.map(async (player) => {
        if (!seasonId) return null;
        
        const profile = await ctx.db
          .query("profiles")
          .withIndex("by_player_season", (q) =>
            q.eq("playerId", player._id).eq("seasonId", seasonId)
          )
          .first();
        
        // Calculate age if DOB available
        let age: number | undefined;
        if (player.dob) {
          const birthYear = new Date(player.dob).getFullYear();
          const currentYear = new Date().getFullYear();
          age = currentYear - birthYear;
        }
        
        // Get best archetype if available
        let archetype: string | undefined;
        if (profile?.vibe?.archetypes) {
          const archetypes = profile.vibe.archetypes as any[];
          if (archetypes && archetypes.length > 0) {
            archetype = archetypes[0].archetypeId;
          }
        }
        
        // Calculate fit score if tactic and role provided
        // TODO: Implement fit score calculation per role
        let fitScore: number | undefined;
        if (args.tacticId && args.roleId && profile?.vibe) {
          // For now, use a simple average of vibe scores as a proxy
          if (profile.vibe.vibeScores && profile.vibe.vibeScores.length > 0) {
            const avgScore = profile.vibe.vibeScores.reduce(
              (sum: number, v: any) => sum + v.score, 
              0
            ) / profile.vibe.vibeScores.length;
            fitScore = avgScore;
          }
        }
        
        return {
          player,
          profile,
          age,
          archetype,
          fitScore,
        };
      })
    );
    
    // Filter out players without profiles and null entries
    const validPlayers = playersWithProfiles.filter((p) => p !== null && p.profile !== null) as any[];
    
    // Apply limit
    const limitedPlayers = args.limit
      ? validPlayers.slice(0, args.limit)
      : validPlayers;
    
    // Get season info
    const season = seasonId ? await ctx.db.get(seasonId) : null;
    
    return {
      players: limitedPlayers,
      season,
    };
  },
});

/**
 * Get available seasons
 */
export const getSeasons = query({
  args: {},
  handler: async (ctx) => {
    const seasons = await ctx.db.query("seasons").collect();
    seasons.sort((a, b) => {
      const yearA = typeof a.year === 'string' ? parseInt(a.year) : a.year;
      const yearB = typeof b.year === 'string' ? parseInt(b.year) : b.year;
      return yearB - yearA;
    });
    return seasons;
  },
});

/**
 * Get unique positions from all players
 */
export const getAvailablePositions = query({
  args: {},
  handler: async (ctx) => {
    const players = await ctx.db.query("players").collect();
    const positionsSet = new Set<string>();
    
    players.forEach((player) => {
      player.positions.forEach((pos) => positionsSet.add(pos));
    });
    
    return Array.from(positionsSet).sort();
  },
});

/**
 * Save canvas state
 */
export const saveCanvas = mutation({
  args: {
    canvasId: v.optional(v.id("canvases")),
    tacticId: v.id("tactics"),
    placements: v.array(
      v.object({
        roleId: v.string(),
        x: v.number(),
        y: v.number(),
        playerId: v.optional(v.id("players")),
        profileId: v.optional(v.id("profiles")),
        fitScore: v.optional(v.number()),
      })
    ),
    name: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    
    if (args.canvasId) {
      // Update existing canvas
      await ctx.db.patch(args.canvasId, {
        placements: args.placements,
        updatedAt: now,
      });
      return args.canvasId;
    } else {
      // Create new canvas
      const canvasId = await ctx.db.insert("canvases", {
        name: args.name || `Canvas ${new Date().toLocaleDateString()}`,
        tacticId: args.tacticId,
        placements: args.placements,
        edges: [], // Empty edges for now
        createdAt: now,
        updatedAt: now,
      });
      return canvasId;
    }
  },
});

