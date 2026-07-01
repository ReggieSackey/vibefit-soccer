/**
 * VibeFit Soccer - Database Schema
 * 
 * Defines all tables, indexes, and relationships for the VibeFit Soccer system.
 * 
 * Tables:
 * - players: Player identity and metadata
 * - seasons: Competition/year context
 * - profiles: Player performance data per season
 * - tactics: Manager tactical setups
 * - canvases: User workspaces for lineup building
 * - teams: Football clubs/teams (NEW)
 */

import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  /**
   * Managers - Football managers/head coaches
   */
  managers: defineTable({
    name: v.string(), // e.g., "Ruben Amorim"
    nationality: v.optional(v.string()),
    dob: v.optional(v.string()),
    external: v.optional(
      v.array(
        v.object({
          source: v.string(),
          externalId: v.string(),
        })
      )
    ),
  })
    .searchIndex("search_name", {
      searchField: "name",
    }),

  /**
   * Players - Core player identity
   */
  players: defineTable({
    name: v.string(),
    dob: v.optional(v.string()), // ISO date string
    height: v.optional(v.string()), // e.g., "189cm"
    weight: v.optional(v.string()), // e.g., "88kg"
    foot: v.union(v.literal("L"), v.literal("R"), v.literal("B")),
    positions: v.array(v.string()), // ["CF", "LW", etc.]
    imageUrl: v.optional(v.string()), // Player image URL
    external: v.array(
      v.object({
        source: v.string(), // e.g., "statsbomb", "football-data.org", "fbref"
        externalId: v.string(),
      })
    ),
  })
    .searchIndex("search_name", {
      searchField: "name",
    }),

  /**
   * Seasons - Competition and year context
   */
  seasons: defineTable({
    year: v.string(), // e.g., "2024/25"
    comp: v.string(), // e.g., "Premier League"
  })
    .index("by_year", ["year"])
    .index("by_comp", ["comp"])
    .index("by_year_comp", ["year", "comp"]),

  /**
   * Profiles - Player performance data for a season
   */
  profiles: defineTable({
    playerId: v.id("players"),
    seasonId: v.id("seasons"),
    teamId: v.optional(v.id("teams")), // NEW: Link to team for squad management
    metrics: v.object({
      totals: v.object({
        minutes: v.number(),
        appearances: v.number(),
        goals: v.number(),
        assists: v.number(),
        additional: v.optional(v.any()), // Flexible for extra stats
      }),
      per90: v.any(), // Flexible object with per90 metrics
      zScores: v.optional(v.any()), // Z-scores for normalization
    }),
    vibe: v.optional(
      v.object({
        vector: v.optional(v.array(v.number())), // Vibe vector for similarity search
        vibeScores: v.optional(v.array(v.any())), // Vibe tag scores
        archetypes: v.optional(v.array(v.any())), // Player archetypes
        computed: v.optional(v.any()), // Additional computed vibe data
        computedAt: v.optional(v.number()), // Timestamp (deprecated, use computed.computedAt)
      })
    ),
  })
    .index("by_player", ["playerId"])
    .index("by_season", ["seasonId"])
    .index("by_player_season", ["playerId", "seasonId"])
    .index("by_team_season", ["teamId", "seasonId"]), // NEW: For squad queries

  /**
   * Tactics - Manager tactical systems
   */
  tactics: defineTable({
    name: v.string(),
    managerId: v.optional(v.id("managers")), // Link to managers table
    teamId: v.optional(v.id("teams")), // Link to team
    formation: v.string(), // e.g., "3-4-3", "4-3-3"
    sliders: v.any(), // Normalized tactical sliders (0-1 scale)
    inPossessionShape: v.optional(v.string()), // e.g., "3-2-5"
    outOfPossessionShape: v.optional(v.string()), // e.g., "5-4-1"
    roles: v.array(
      v.object({
        id: v.string(), // e.g., "cf", "lwb"
        position: v.string(), // e.g., "CF", "LWB"
        label: v.string(), // e.g., "Center-Forward"
        expectedVibe: v.optional(v.array(v.number())), // Expected vibe vector for fit calculation
        keyAttributes: v.array(v.string()), // e.g., ["aerial", "finishing"]
        defaultX: v.number(), // 0-1, pitch position
        defaultY: v.number(), // 0-1, pitch position
      })
    ),
    notes: v.optional(v.string()),
    
    // NEW: Enhanced tactical data with statistical inference
    competitionBreakdown: v.optional(v.any()), // Per-competition raw data
    inferenceRatios: v.optional(v.any()),      // Statistical ratios used for inference
    composite: v.optional(v.any()),            // Weighted composite stats
    inferenceQuality: v.optional(v.any()),     // Metadata about data completeness
  })
    .index("by_manager", ["managerId"])
    .index("by_team", ["teamId"])
    .searchIndex("search_tactics", {
      searchField: "name",
    }),

  /**
   * Canvases - User workspaces for lineup building
   */
  canvases: defineTable({
    name: v.string(),
    tacticId: v.id("tactics"),
    placements: v.array(
      v.object({
        roleId: v.string(), // Links to tactics.roles[].id
        playerId: v.optional(v.id("players")),
        profileId: v.optional(v.id("profiles")),
        x: v.number(), // 0-1, custom position
        y: v.number(), // 0-1, custom position
        fitScore: v.optional(v.number()), // 0-1, calculated fit
      })
    ),
    edges: v.optional(
      v.array(
        v.object({
          fromRoleId: v.string(),
          toRoleId: v.string(),
          weight: v.number(), // Synergy strength
          type: v.optional(v.string()), // e.g., "passing", "movement"
        })
      )
    ),
    createdAt: v.number(), // Timestamp
    updatedAt: v.number(), // Timestamp
  })
    .index("by_tactic", ["tacticId"])
    .index("by_created", ["createdAt"])
    .index("by_updated", ["updatedAt"]),

  /**
   * Teams - Football clubs/teams (NEW)
   * Links players to squads and managers to tactics
   */
  teams: defineTable({
    name: v.string(), // e.g., "Manchester United"
    shortName: v.optional(v.string()), // e.g., "Man Utd"
    league: v.string(), // e.g., "Premier League"
    country: v.string(), // e.g., "England"
    managerId: v.optional(v.id("managers")), // Link to managers table
    tacticId: v.optional(v.id("tactics")), // Current tactical system
    logoUrl: v.optional(v.string()), // Team badge/logo
    external: v.optional(
      v.array(
        v.object({
          source: v.string(),
          externalId: v.string(),
        })
      )
    ),
  })
    .index("by_league", ["league"])
    .index("by_manager", ["managerId"])
    .searchIndex("search_name", {
      searchField: "name",
    }),

  /**
   * Chat Sessions - Persistent chat conversations
   * Stores message history (NOT context - context computed fresh)
   */
  chatSessions: defineTable({
    clubId: v.id("teams"),
    seasonId: v.id("seasons"),
    name: v.string(),
    messages: v.array(v.any()), // AI SDK Message type
    createdAt: v.number(),
    updatedAt: v.number(),
    isPinned: v.boolean(),
  })
    .index("by_club_season", ["clubId", "seasonId"])
    .index("by_updated", ["updatedAt"]),
});
