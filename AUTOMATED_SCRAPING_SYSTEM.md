# AUTOMATED SCRAPING & HISTORICAL ANALYTICS SYSTEM

**Version:** 1.0  
**Created:** October 2025  
**Status:** Design Complete - Ready for Implementation  

---

## 📋 TABLE OF CONTENTS

1. [Executive Summary](#executive-summary)
2. [System Context](#system-context)
3. [Architecture Overview](#architecture-overview)
4. [Database Schema](#database-schema)
5. [Core Components](#core-components)
6. [Implementation Phases](#implementation-phases)
7. [Code Patterns & Examples](#code-patterns--examples)
8. [Testing Strategy](#testing-strategy)
9. [Monitoring & Alerting](#monitoring--alerting)
10. [Performance & Cost](#performance--cost)
11. [Security Considerations](#security-considerations)
12. [Migration Path](#migration-path)

---

## 📖 EXECUTIVE SUMMARY

### What We're Building

A production-grade automated scraping system that:
- **Updates player/team data weekly** after matchdays across multiple leagues
- **Preserves historical performance data** to enable trajectory analysis
- **Handles rate limits intelligently** with exponential backoff and retry logic
- **Detects new players automatically** and backfills their career history
- **Provides predictive insights** based on age, form, and career trajectory
- **Runs economically** on Convex serverless infrastructure

### Key Design Decisions

1. **Queue-based architecture** - Graceful rate limit handling, no wasted compute time
2. **Historical preservation** - Never overwrite, always append (enables time-series analysis)
3. **Incremental updates** - Only scrape teams that played (10x efficiency gain)
4. **Multi-league priority system** - Spread load across week based on importance
5. **Separation of concerns** - One-time backfill vs. ongoing updates

### Success Metrics

- **Reliability:** 99% of weekly updates complete successfully
- **Timeliness:** All league updates complete within 4-5 days of matchday
- **Cost:** Stay within Convex free tier initially (<$50/month at scale)
- **Accuracy:** <1% data inconsistencies, validated against source
- **Resilience:** Automatic recovery from rate limits without manual intervention

---

## 🏗️ SYSTEM CONTEXT

### Current State (As of October 2025)

**Existing Infrastructure:**
- Convex database with tables: `players`, `profiles`, `teams`, `tactics`, `seasons`, `managers`
- 6 modular import scripts for initial data population (Scripts 1-6)
- FBRef scraping utilities in `scripts/import-utils.ts`
- Rate limit: 10 seconds between FBRef requests (currently manual)

**Current Workflow:**
1. Manual script execution for data import
2. No automated updates after matchdays
3. No historical data preservation (overwrites on update)
4. Single season focus (2025/2026)
5. Single league (Premier League)

**Pain Points:**
- Manual effort required for weekly updates
- Risk of rate limits with aggressive scraping
- No player trajectory/form analysis
- Cannot scale to multiple leagues
- Lost historical data when updating

### Target State

**Automated Infrastructure:**
- Cron-triggered weekly updates
- Queue-based task processing
- Multi-league support (EPL, La Liga, Serie A, Bundesliga, Ligue 1, MLS, South America)
- Historical data preservation with time-series analysis
- Intelligent rate limit handling with exponential backoff
- Admin dashboard for monitoring and manual overrides

**User-Facing Features:**
- Player career trajectories and peak age predictions
- Current form detection (hot/cold streaks)
- Age-adjusted performance ratings
- Comparable players based on career arcs
- Historical season-by-season stats
- Breakout/decline detection

---

## 🎯 ARCHITECTURE OVERVIEW

### High-Level Data Flow

```
┌─────────────────────────────────────────────────────────────────────┐
│                       WEEKLY UPDATE CYCLE                           │
└─────────────────────────────────────────────────────────────────────┘

Monday 2am (Cron Trigger)
    ↓
┌─────────────────────────┐
│ detectAndSchedule()     │  Detect which teams played this week
│ - Scrape league tables  │  Create jobs for each league
│ - Compare matches count │  Priority: EPL > La Liga > etc.
└─────────────────────────┘
    ↓
┌─────────────────────────┐
│ populateQueue()         │  Break jobs into granular tasks
│ - Team tactics scrape   │  Space tasks 10-15 seconds apart
│ - Player profile scrape │  Store in scraping_queue table
└─────────────────────────┘
    ↓
┌─────────────────────────┐
│ processQueue()          │  Every 30 seconds (separate cron)
│ (runs every 30s)        │  - Check rate limit state
│                         │  - Process 1-3 pending tasks
│                         │  - Handle errors/retries
└─────────────────────────┘
    ↓
┌─────────────────────────┐
│ scrapeAndStore()        │  Scrape FBRef
│ - Extract data          │  Store in profiles/tactics tables
│ - Validate              │  Create NEW records (preserve history)
└─────────────────────────┘
    ↓
┌─────────────────────────┐
│ computeAnalytics()      │  After queue complete
│ - Career trajectories   │  Update career_stats table
│ - Form detection        │  Detect milestones
└─────────────────────────┘
```

### Component Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                       CONVEX BACKEND                         │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌────────────────┐  ┌────────────────┐  ┌──────────────┐  │
│  │  Cron Jobs     │  │  Queue         │  │  Analytics   │  │
│  │                │  │  Processor     │  │  Engine      │  │
│  │ - Scheduler    │  │                │  │              │  │
│  │ - Detector     │  │ - Task exec    │  │ - Trajectory │  │
│  └────────────────┘  │ - Rate limits  │  │ - Form       │  │
│                      │ - Retries      │  │ - Comparables│  │
│                      └────────────────┘  └──────────────┘  │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐ │
│  │                  Scraping Layer                        │ │
│  │  - FBRef scrapers                                      │ │
│  │  - Data extractors                                     │ │
│  │  - Validators                                          │ │
│  └────────────────────────────────────────────────────────┘ │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐ │
│  │                  Database Tables                       │ │
│  │                                                        │ │
│  │  Existing: players, profiles, teams, tactics, seasons │ │
│  │  New: scraping_jobs, scraping_queue,                  │ │
│  │       rate_limit_state, scraping_alerts,              │ │
│  │       historical_seasons, career_stats,               │ │
│  │       player_milestones                               │ │
│  └────────────────────────────────────────────────────────┘ │
│                                                              │
└──────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────┐
│                     ADMIN DASHBOARD (UI)                     │
├──────────────────────────────────────────────────────────────┤
│  - Job monitoring                                            │
│  - Manual triggers                                           │
│  - Rate limit status                                         │
│  - Alert management                                          │
└──────────────────────────────────────────────────────────────┘
```

### Key Principles

1. **Idempotency** - Tasks can be retried safely without side effects
2. **Resilience** - Automatic recovery from transient failures
3. **Observability** - Every operation logged and monitorable
4. **Separation** - Scheduling, scraping, and analytics are decoupled
5. **Efficiency** - No compute time wasted on waiting/delays

---

## 💾 DATABASE SCHEMA

### New Tables

#### 1. scraping_jobs

**Purpose:** High-level jobs representing a league update cycle

```typescript
// convex/schema.ts
defineTable({
  league: v.string(),              // "Premier League", "La Liga", etc.
  leagueCode: v.string(),          // "EPL", "LIGA", etc. (for routing)
  season: v.string(),              // "2025/2026"
  type: v.union(
    v.literal("full"),             // Complete refresh (all teams)
    v.literal("incremental"),      // Only teams that played
    v.literal("backfill")          // Historical data for one team
  ),
  status: v.union(
    v.literal("pending"),
    v.literal("in_progress"),
    v.literal("completed"),
    v.literal("failed"),
    v.literal("rate_limited")
  ),
  priority: v.number(),            // 1 = highest (EPL), 5 = lowest
  scheduledFor: v.number(),        // Unix timestamp
  startedAt: v.optional(v.number()),
  completedAt: v.optional(v.number()),
  teamsToUpdate: v.array(v.id("teams")),  // Team IDs to process
  progress: v.object({
    teamsProcessed: v.number(),
    teamsTotal: v.number(),
    playersProcessed: v.number(),
    playersTotal: v.number(),
    currentPhase: v.string(),      // "tactics", "rosters", "profiles"
    errors: v.array(v.string())
  }),
  retryCount: v.number(),
  nextRetryAt: v.optional(v.number()),
  metadata: v.optional(v.object({
    triggeredBy: v.string(),       // "cron", "manual", "admin_user_id"
    estimatedDuration: v.number(), // seconds
    actualDuration: v.optional(v.number())
  }))
})
  .index("by_status", ["status"])
  .index("by_scheduled", ["scheduledFor"])
  .index("by_league_season", ["league", "season"])
```

**Queries needed:**
- `getActiveJobs()` - Jobs in progress
- `getPendingJobs()` - Jobs waiting to start
- `getJobHistory(league, limit)` - Recent jobs for a league
- `getFailedJobs()` - Jobs that need attention

---

#### 2. scraping_queue

**Purpose:** Granular tasks that make up a job

```typescript
defineTable({
  jobId: v.id("scraping_jobs"),
  type: v.union(
    v.literal("league_table"),     // Scrape standings to detect games played
    v.literal("team_roster"),      // Scrape team page for player list
    v.literal("team_tactics"),     // Scrape tactical data
    v.literal("player_profile"),   // Scrape player stats
    v.literal("player_backfill")   // Scrape historical seasons
  ),
  entityId: v.optional(v.union(
    v.id("teams"),
    v.id("players")
  )),
  entityName: v.string(),          // For logging (team/player name)
  status: v.union(
    v.literal("pending"),
    v.literal("processing"),
    v.literal("completed"),
    v.literal("failed"),
    v.literal("rate_limited"),
    v.literal("skipped")           // Already up to date
  ),
  scheduledFor: v.number(),        // When to process (for spacing)
  processingStartedAt: v.optional(v.number()),
  completedAt: v.optional(v.number()),
  attempts: v.number(),
  maxAttempts: v.number(),         // Usually 5
  lastError: v.optional(v.string()),
  data: v.optional(v.any()),       // Scraped data before DB write
  metadata: v.optional(v.object({
    url: v.string(),               // What we scraped
    dataSize: v.number(),          // Bytes scraped
    extractedStats: v.number()     // Number of stats extracted
  }))
})
  .index("by_job", ["jobId"])
  .index("by_status", ["status"])
  .index("by_scheduled", ["status", "scheduledFor"])
  .index("by_entity", ["entityId"])
```

**Queries needed:**
- `getNextTasks(limit)` - Get next N tasks to process
- `getTasksByJob(jobId)` - Monitor job progress
- `getFailedTasks()` - Tasks that need retry
- `getTasksByEntity(entityId)` - Task history for player/team

---

#### 3. rate_limit_state

**Purpose:** Track rate limiting status per data source

```typescript
defineTable({
  source: v.union(
    v.literal("fbref"),
    v.literal("football_data")
  ),
  blockedUntil: v.optional(v.number()),  // null if not blocked
  requestsInWindow: v.number(),          // Rolling window counter
  windowStart: v.number(),               // When window started
  windowDuration: v.number(),            // 60000 (1 minute)
  maxRequestsPerWindow: v.number(),      // 6 for FBRef (10s each)
  lastRequest: v.number(),
  lastError: v.optional(v.string()),
  consecutiveErrors: v.number(),
  backoffLevel: v.number(),              // 0-5
  backoffSchedule: v.array(v.number()),  // [1800000, 3600000, ...] (30min, 1hr, ...)
  statistics: v.object({
    totalRequests: v.number(),
    successfulRequests: v.number(),
    failedRequests: v.number(),
    rateLimitHits: v.number(),
    averageResponseTime: v.number()      // milliseconds
  })
})
  .index("by_source", ["source"])
```

**Queries needed:**
- `getRateLimitState(source)` - Check if can make request
- `recordRequest(source, success)` - Update after request
- `recordRateLimit(source)` - Handle 429 error
- `clearBlock(source)` - Manual override

---

#### 4. scraping_alerts

**Purpose:** Notifications for issues/events

```typescript
defineTable({
  jobId: v.optional(v.id("scraping_jobs")),
  severity: v.union(
    v.literal("info"),
    v.literal("warning"),
    v.literal("error"),
    v.literal("critical")
  ),
  category: v.union(
    v.literal("rate_limit"),
    v.literal("scraping_error"),
    v.literal("data_validation"),
    v.literal("system"),
    v.literal("milestone")
  ),
  message: v.string(),
  details: v.optional(v.any()),    // Additional context
  acknowledged: v.boolean(),
  acknowledgedBy: v.optional(v.string()),
  acknowledgedAt: v.optional(v.number()),
  notificationsSent: v.array(v.union(
    v.literal("email"),
    v.literal("slack"),
    v.literal("sms"),
    v.literal("in_app")
  )),
  expiresAt: v.optional(v.number())  // Auto-delete old alerts
})
  .index("by_severity", ["severity", "_creationTime"])
  .index("by_acknowledged", ["acknowledged", "_creationTime"])
  .index("by_job", ["jobId"])
```

**Queries needed:**
- `getUnacknowledgedAlerts()` - Show in admin UI
- `getRecentAlerts(limit)` - Alert history
- `createAlert(data)` - Mutation to create alert
- `acknowledgeAlert(id)` - Mark as read

---

#### 5. historical_seasons

**Purpose:** Store aggregated stats for past seasons (backfill data)

```typescript
defineTable({
  playerId: v.id("players"),
  season: v.string(),              // "2022/2023"
  team: v.string(),                // Team name at that time
  teamId: v.optional(v.id("teams")),  // If team still exists
  league: v.string(),              // "Premier League"
  age: v.number(),                 // Player age during season
  metrics: v.object({
    totals: v.object({
      minutes: v.number(),
      appearances: v.number(),
      goals: v.number(),
      assists: v.number(),
      yellowCards: v.number(),
      redCards: v.number(),
      additional: v.optional(v.any())  // Other stats
    }),
    per90: v.any(),
    zScores: v.optional(v.any())
  }),
  source: v.string(),              // "fbref", "transfermarkt"
  sourceUrl: v.optional(v.string()),
  scrapedAt: v.number(),
  dataQuality: v.union(
    v.literal("complete"),
    v.literal("partial"),
    v.literal("estimated")
  )
})
  .index("by_player", ["playerId", "season"])
  .index("by_season", ["season"])
  .index("by_player_age", ["playerId", "age"])
```

**Queries needed:**
- `getPlayerHistory(playerId)` - All seasons for a player
- `getSeasonData(playerId, season)` - Specific season
- `getPlayersByAge(age, position)` - Comparison cohort

---

#### 6. career_stats

**Purpose:** Computed analytics about player career trajectory

```typescript
defineTable({
  playerId: v.id("players"),
  lastUpdated: v.number(),
  careerStart: v.number(),         // Year of first professional season
  seasonsPlayed: v.number(),
  totalMinutes: v.number(),
  totalGoals: v.number(),
  totalAssists: v.number(),
  peakSeason: v.optional(v.object({
    seasonId: v.optional(v.id("seasons")),
    season: v.string(),            // "2023/2024"
    age: v.number(),
    metrics: v.any()
  })),
  currentTrajectory: v.union(
    v.literal("rising"),           // Performance improving
    v.literal("peak"),             // At career best
    v.literal("stable"),           // Consistent
    v.literal("declining")         // Performance dropping
  ),
  trajectoryConfidence: v.number(),  // 0-1
  formTrend: v.object({
    direction: v.union(
      v.literal("improving"),
      v.literal("consistent"),
      v.literal("declining")
    ),
    changePercentage: v.number(),  // % change in last 5 matches
    matchdaysConsidered: v.number()
  }),
  agePerformanceCurve: v.any(),    // Map of age -> performance metrics
  comparablePlayerIds: v.array(v.id("players")),
  similarityScores: v.optional(v.array(v.number())),  // 0-1 for each comparable
  projectedPeak: v.optional(v.object({
    age: v.number(),
    confidence: v.number(),
    basedOn: v.string()            // "historical_data" or "comparable_players"
  })),
  milestones: v.array(v.object({
    type: v.string(),
    season: v.string(),
    age: v.number(),
    description: v.string()
  }))
})
  .index("by_player", ["playerId"])
  .index("by_trajectory", ["currentTrajectory"])
```

**Queries needed:**
- `getCareerStats(playerId)` - Get all analytics
- `getRisingPlayers(position, league)` - Find breakout candidates
- `getDecliningPlayers()` - Players past peak
- `updateCareerStats(playerId)` - Mutation to recompute

---

#### 7. player_milestones

**Purpose:** Auto-detected significant events in player careers

```typescript
defineTable({
  playerId: v.id("players"),
  type: v.union(
    v.literal("breakout_season"),
    v.literal("peak_reached"),
    v.literal("transfer"),
    v.literal("injury_return"),
    v.literal("decline_started"),
    v.literal("position_change"),
    v.literal("hot_streak"),
    v.literal("cold_streak")
  ),
  season: v.string(),
  matchday: v.optional(v.number()),
  age: v.number(),
  description: v.string(),
  confidence: v.number(),          // 0-1, how sure we are
  detectedAt: v.number(),
  metadata: v.optional(v.any()),   // Type-specific data
  displayInUI: v.boolean()
})
  .index("by_player", ["playerId", "_creationTime"])
  .index("by_type", ["type", "_creationTime"])
  .index("by_display", ["displayInUI", "_creationTime"])
```

**Queries needed:**
- `getPlayerMilestones(playerId)` - Show on player page
- `getRecentMilestones(limit)` - Activity feed
- `detectMilestones(playerId)` - Mutation to check for new milestones

---

### Modified Tables

#### profiles (existing, modifications)

**Add fields:**
```typescript
// In existing profiles table, add:
matchday: v.optional(v.number()),     // Which matchday this snapshot represents
capturedAt: v.number(),               // When data was scraped
ageAtCapture: v.number(),             // Player's age at capture time
dataSource: v.string(),               // "weekly_update", "manual", "backfill"
```

**New index:**
```typescript
.index("by_player_matchday", ["playerId", "seasonId", "matchday"])
```

This enables time-series queries like "show me all Saka profiles this season"

---

## 🔧 CORE COMPONENTS

See AUTOMATED_SCRAPING_SYSTEM_PART2.md for:
- Implementation details
- Code examples
- Testing strategies
- Monitoring setup
- Deployment guides

