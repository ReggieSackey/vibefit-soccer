/**
 * VibeFit Soccer - Database Schema
 *
 * Legacy tables (players, profiles, tactics, canvases, …) stay for the live UI.
 * Phase 0+ warehouse tables are the intentional contracts for algorithms:
 *   playerSeasonStats → playerModels
 *   teamSeasonStyles + managerTenures → systems / roleDemands
 *   fitEvaluations → UI + LLM explainability
 *   ingestJobs / ingestQueue / rateLimitState → polite FBRef backfill
 */

import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const externalId = v.object({
  source: v.string(),
  externalId: v.string(),
});

export default defineSchema({
  /**
   * Managers - Football managers/head coaches
   */
  managers: defineTable({
    name: v.string(), // e.g., "Ruben Amorim"
    nationality: v.optional(v.string()),
    dob: v.optional(v.string()),
    external: v.optional(v.array(externalId)),
  }).searchIndex("search_name", {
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
    external: v.array(externalId),
  }).searchIndex("search_name", {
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
    external: v.optional(v.array(externalId)),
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

  // ---------------------------------------------------------------------------
  // Phase 0+ warehouse (algorithm contracts)
  // ---------------------------------------------------------------------------

  /**
   * Typed player season stats — scrapers write here after normalizing keys.
   * One row per player × season × team × competition.
   */
  playerSeasonStats: defineTable({
    playerId: v.id("players"),
    seasonId: v.id("seasons"),
    teamId: v.optional(v.id("teams")),
    competition: v.string(), // e.g. "Premier League"
    seasonYear: v.string(), // e.g. "2025/2026" denormalized for queries
    positions: v.optional(v.array(v.string())),
    totals: v.object({
      minutes: v.number(),
      appearances: v.number(),
      goals: v.number(),
      assists: v.number(),
    }),
    /** Canonical per90 map — see convex/lib/canonicalStats.ts */
    per90: v.record(v.string(), v.number()),
    source: v.string(), // "fbref" | "migration" | ...
    sourceExternalId: v.optional(v.string()),
    legacyProfileId: v.optional(v.id("profiles")),
    updatedAt: v.number(),
  })
    .index("by_player", ["playerId"])
    .index("by_season", ["seasonId"])
    .index("by_player_season", ["playerId", "seasonId"])
    .index("by_team_season", ["teamId", "seasonId"])
    .index("by_competition_year", ["competition", "seasonYear"]),

  /**
   * Computed player model (ability + tendencies). Algorithms write; UI reads.
   */
  playerModels: defineTable({
    playerId: v.id("players"),
    asOfSeasonId: v.id("seasons"),
    ability: v.number(), // 0–1
    tendencies: v.record(v.string(), v.number()), // axis → 0–1
    confidence: v.number(), // 0–1
    /** Recent form −1..+1 from match logs */
    formTrend: v.optional(v.number()),
    form: v.optional(
      v.object({
        seasonOutputPer90: v.number(),
        recentOutputPer90: v.number(),
        recentWindow: v.number(),
        matchCount: v.number(),
        computedAt: v.number(),
      })
    ),
    roleAffinities: v.optional(v.record(v.string(), v.number())), // roleId → 0–1
    seasonWeights: v.optional(
      v.array(
        v.object({
          seasonId: v.id("seasons"),
          weight: v.number(),
          minutes: v.number(),
        })
      )
    ),
    evidence: v.optional(v.any()), // top contributing stats for explainability
    computedAt: v.number(),
  })
    .index("by_player", ["playerId"])
    .index("by_player_season", ["playerId", "asOfSeasonId"]),

  /**
   * Per-match rows for form (scraped by Convex FBRef jobs).
   */
  playerMatchLogs: defineTable({
    playerId: v.id("players"),
    seasonYear: v.string(), // e.g. "2025-2026"
    competition: v.string(), // e.g. "Premier League"
    matches: v.array(
      v.object({
        date: v.string(),
        minutes: v.number(),
        goals: v.number(),
        assists: v.number(),
        shots: v.number(),
        shots_on_target: v.number(),
        crosses: v.number(),
        tackles_won: v.number(),
        interceptions: v.number(),
      })
    ),
    source: v.string(),
    sourceExternalId: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_player", ["playerId"])
    .index("by_player_season_comp", ["playerId", "seasonYear", "competition"]),

  /**
   * Manager tenure at a club (date window for linking team seasons).
   */
  managerTenures: defineTable({
    managerId: v.id("managers"),
    teamId: v.id("teams"),
    startedAt: v.string(), // ISO date
    endedAt: v.optional(v.string()), // null/omit = current
    source: v.optional(v.string()),
  })
    .index("by_manager", ["managerId"])
    .index("by_team", ["teamId"])
    .index("by_manager_team", ["managerId", "teamId"]),

  /**
   * Team style + formation mix for a season (feeds coach DNA + current system).
   */
  teamSeasonStyles: defineTable({
    teamId: v.id("teams"),
    seasonId: v.id("seasons"),
    managerId: v.optional(v.id("managers")),
    primaryFormation: v.string(),
    formationFreq: v.record(v.string(), v.number()), // formation → share 0–1
    /** Style axes 0–1: press, directness, width, restDefenseRisk, … */
    style: v.record(v.string(), v.number()),
    /** Supporting raw team metrics (canonical where possible) */
    metrics: v.optional(v.record(v.string(), v.number())),
    source: v.string(),
    updatedAt: v.number(),
    /**
     * The team's actual most-used lineup, observed from its passing network
     * (markstats `team_pass_network`). Optional: only present where the source
     * publishes it. This is the evidence behind `primaryFormation` — the real
     * position codes, where each player stood, and who played there.
     */
    observedShape: v.optional(
      v.object({
        /** Position codes as the source wrote them, e.g. "DMC-R". */
        shape: v.array(v.string()),
        formation: v.string(),
        /** games / gamesTotal — how often the team actually used this shape. */
        confidence: v.number(),
        games: v.number(),
        gamesTotal: v.number(),
        slots: v.array(
          v.object({
            id: v.string(),
            /** Engine role that evaluates this slot (see convex/algo/shape.ts). */
            role: v.string(),
            code: v.string(),
            label: v.string(),
            /** 0–1 pitch position: x toward opponent goal, y 0 = left touchline. */
            x: v.number(),
            y: v.number(),
            /** Who played here most often, per the source (display name). */
            player: v.optional(v.string()),
            /**
             * Warehouse player id when the source name resolves uniquely.
             * Absent for ~30% of slots (mostly back-up keepers and squad
             * players below the stats loader's minutes threshold) — the name
             * is still shown; it just isn't linked.
             */
            playerId: v.optional(v.id("players")),
            starts: v.optional(v.number()),
            /** Share of the team's passing this slot takes part in (0–1). */
            involvement: v.number(),
          })
        ),
        /** Passing links between slots; `share` is a % of team passing. */
        links: v.array(
          v.object({ from: v.string(), to: v.string(), share: v.number() })
        ),
      })
    ),
  })
    .index("by_team", ["teamId"])
    .index("by_season", ["seasonId"])
    .index("by_team_season", ["teamId", "seasonId"])
    .index("by_manager", ["managerId"]),

  /**
   * Derived tactical system for a club (current or historical snapshot).
   */
  systems: defineTable({
    teamId: v.id("teams"),
    seasonId: v.id("seasons"),
    managerId: v.optional(v.id("managers")),
    name: v.string(),
    formation: v.string(),
    style: v.record(v.string(), v.number()),
    /** Role demand vectors: roleId → { statOrAxis → weight 0–1 } */
    roleDemands: v.record(v.string(), v.record(v.string(), v.number())),
    roleMeta: v.array(
      v.object({
        id: v.string(),
        position: v.string(),
        label: v.string(),
        defaultX: v.number(),
        defaultY: v.number(),
      })
    ),
    legacyTacticId: v.optional(v.id("tactics")),
    computedAt: v.number(),
  })
    .index("by_team", ["teamId"])
    .index("by_team_season", ["teamId", "seasonId"])
    .index("by_manager", ["managerId"]),

  /**
   * Cached fit evaluation for explainability + UI.
   */
  fitEvaluations: defineTable({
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
    computedAt: v.number(),
  })
    .index("by_player_system_role", ["playerId", "systemId", "roleId"])
    .index("by_system", ["systemId"])
    .index("by_player", ["playerId"]),

  /**
   * High-level ingest job (backfill season, refresh squad, coach tenure, …).
   */
  ingestJobs: defineTable({
    kind: v.string(), // "pl_season_stats" | "player_career" | "team_styles" | ...
    status: v.union(
      v.literal("pending"),
      v.literal("running"),
      v.literal("completed"),
      v.literal("failed"),
      v.literal("cancelled")
    ),
    priority: v.number(), // lower = sooner
    payload: v.any(),
    totalTasks: v.number(),
    completedTasks: v.number(),
    failedTasks: v.number(),
    error: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_status", ["status"])
    .index("by_status_priority", ["status", "priority"]),

  /**
   * Granular scrape/import tasks. Scheduler processes one-at-a-time with delays.
   */
  ingestQueue: defineTable({
    jobId: v.id("ingestJobs"),
    source: v.union(v.literal("fbref"), v.literal("football-data"), v.literal("internal")),
    taskType: v.string(),
    status: v.union(
      v.literal("queued"),
      v.literal("running"),
      v.literal("done"),
      v.literal("failed"),
      v.literal("waiting")
    ),
    priority: v.number(),
    payload: v.any(),
    attempts: v.number(),
    maxAttempts: v.number(),
    runAfter: v.number(), // epoch ms
    lastError: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_status_runAfter", ["status", "runAfter"])
    .index("by_job", ["jobId"])
    .index("by_source_status", ["source", "status"]),

  /**
   * Per-source rate limit bookkeeping (FBRef ≈ 10 req/min).
   */
  rateLimitState: defineTable({
    source: v.string(), // "fbref" | "football-data"
    minIntervalMs: v.number(),
    lastRequestAt: v.number(),
    windowStartedAt: v.number(),
    windowCount: v.number(),
    blockedUntil: v.optional(v.number()),
  }).index("by_source", ["source"]),
});

