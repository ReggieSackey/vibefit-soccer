# AUTOMATED SCRAPING SYSTEM - PART 2: Implementation

This document continues from AUTOMATED_SCRAPING_SYSTEM.md

---

## 🔧 CORE COMPONENTS

### 1. Job Scheduler (`convex/scraping/scheduler.ts`)

**Purpose:** Detect matchdays and create jobs

```typescript
import { internalMutation, internalAction } from "../_generated/server";
import { internal } from "../_generated/api";
import { v } from "convex/values";

/**
 * Cron job: Runs every Monday at 2am UTC
 * Detects which teams played this week and creates scraping jobs
 */
export const detectAndScheduleJobs = internalAction({
  args: {},
  handler: async (ctx) => {
    const leagues = await getActiveLeagues(ctx);
    
    for (const league of leagues) {
      try {
        // Scrape league table to detect games played
        const teamsData = await scrapeLeagueStandings(league.fbrefId);
        
        // Compare with last week's data
        const teamsToUpdate = await identifyUpdatedTeams(
          ctx,
          league._id,
          teamsData
        );
        
        if (teamsToUpdate.length === 0) {
          console.log(`No updates needed for ${league.name}`);
          continue;
        }
        
        // Create job
        const jobId = await ctx.runMutation(internal.scraping.jobs.create, {
          league: league.name,
          leagueCode: league.code,
          season: "2025/2026",
          type: "incremental",
          priority: league.priority,
          scheduledFor: calculateScheduleTime(league.priority),
          teamsToUpdate: teamsToUpdate.map(t => t._id),
          progress: {
            teamsProcessed: 0,
            teamsTotal: teamsToUpdate.length,
            playersProcessed: 0,
            playersTotal: 0,
            currentPhase: "pending",
            errors: []
          },
          retryCount: 0,
          metadata: {
            triggeredBy: "cron",
            estimatedDuration: estimateDuration(teamsToUpdate.length)
          }
        });
        
        console.log(`Created job ${jobId} for ${league.name}: ${teamsToUpdate.length} teams`);
        
      } catch (error) {
        await ctx.runMutation(internal.scraping.alerts.create, {
          severity: "error",
          category: "system",
          message: `Failed to schedule ${league.name}: ${error.message}`,
          acknowledged: false,
          notificationsSent: []
        });
      }
    }
  }
});

/**
 * Helper: Compare current standings with last week to find teams that played
 */
async function identifyUpdatedTeams(ctx: any, leagueId: any, currentData: any[]) {
  const teams = await ctx.runQuery(internal.teams.listByLeague, {
    leagueId
  });
  
  const teamsToUpdate = [];
  
  for (const team of teams) {
    const currentTeamData = currentData.find(
      d => normalizeTeamName(d.team) === normalizeTeamName(team.name)
    );
    
    if (!currentTeamData) continue;
    
    // Check if matches played count increased
    const lastKnownMatches = team.matchesPlayed || 0;
    if (currentTeamData.matchesPlayed > lastKnownMatches) {
      teamsToUpdate.push({
        _id: team._id,
        name: team.name,
        matchesPlayed: currentTeamData.matchesPlayed
      });
    }
  }
  
  return teamsToUpdate;
}

/**
 * Helper: Calculate when to start job based on priority
 * Priority 1 (EPL): Monday 3am
 * Priority 2: Tuesday 3am
 * Priority 3: Wednesday 3am
 * etc.
 */
function calculateScheduleTime(priority: number): number {
  const now = new Date();
  const monday = getNextMonday(now);
  
  // Add (priority - 1) days
  monday.setDate(monday.getDate() + (priority - 1));
  monday.setHours(3, 0, 0, 0);
  
  return monday.getTime();
}

function estimateDuration(teamCount: number): number {
  // Rough estimate: 2 minutes per team (tactics + ~25 players * 10s each)
  return teamCount * 120;
}
```

---

### 2. Queue Populator (`convex/scraping/queue.ts`)

**Purpose:** Break jobs into granular tasks

```typescript
import { internalMutation } from "../_generated/server";
import { v } from "convex/values";

/**
 * When job status changes to "in_progress", populate queue
 * Called by job state machine
 */
export const populateQueueForJob = internalMutation({
  args: {
    jobId: v.id("scraping_jobs")
  },
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.jobId);
    if (!job) throw new Error("Job not found");
    
    let taskScheduleTime = Date.now();
    const tasks = [];
    
    for (const teamId of job.teamsToUpdate) {
      const team = await ctx.db.get(teamId);
      if (!team) continue;
      
      // Task 1: Update team tactics
      tasks.push({
        jobId: job._id,
        type: "team_tactics" as const,
        entityId: team._id,
        entityName: team.name,
        status: "pending" as const,
        scheduledFor: taskScheduleTime,
        attempts: 0,
        maxAttempts: 5,
        metadata: {
          url: `https://fbref.com/en/squads/${team.fbrefId}/2025-2026/${team.name}-Stats`,
          dataSize: 0,
          extractedStats: 0
        }
      });
      taskScheduleTime += 10000; // 10 seconds apart
      
      // Task 2: Update team roster (to detect new players)
      tasks.push({
        jobId: job._id,
        type: "team_roster" as const,
        entityId: team._id,
        entityName: team.name,
        status: "pending" as const,
        scheduledFor: taskScheduleTime,
        attempts: 0,
        maxAttempts: 5,
        metadata: {
          url: `https://fbref.com/en/squads/${team.fbrefId}/2025-2026/${team.name}-Stats`,
          dataSize: 0,
          extractedStats: 0
        }
      });
      taskScheduleTime += 10000;
      
      // Tasks 3-N: Update each player profile
      const players = await ctx.db
        .query("players")
        .filter(q => q.eq(q.field("teamId"), team._id))
        .collect();
      
      for (const player of players) {
        tasks.push({
          jobId: job._id,
          type: "player_profile" as const,
          entityId: player._id,
          entityName: player.name,
          status: "pending" as const,
          scheduledFor: taskScheduleTime,
          attempts: 0,
          maxAttempts: 5,
          metadata: {
            url: `https://fbref.com/en/players/${player.fbrefId}/all_comps/${player.name}-Stats-All-Competitions`,
            dataSize: 0,
            extractedStats: 0
          }
        });
        taskScheduleTime += 10000;
      }
    }
    
    // Batch insert all tasks
    for (const task of tasks) {
      await ctx.db.insert("scraping_queue", task);
    }
    
    // Update job with player count
    await ctx.db.patch(job._id, {
      "progress.playersTotal": tasks.filter(t => t.type === "player_profile").length
    });
    
    console.log(`Created ${tasks.length} tasks for job ${job._id}`);
  }
});
```

---

### 3. Queue Processor (`convex/scraping/processor.ts`)

**Purpose:** Execute tasks from queue with rate limit handling

```typescript
import { internalAction, internalMutation } from "../_generated/server";
import { internal } from "../_generated/api";
import { v } from "convex/values";
import axios from "axios";
import * as cheerio from "cheerio";

/**
 * Cron job: Runs every 30 seconds
 * Processes pending tasks from queue
 */
export const processQueue = internalAction({
  args: {},
  handler: async (ctx) => {
    // 1. Check rate limit state
    const rateLimitOk = await ctx.runQuery(
      internal.scraping.rateLimit.canMakeRequest,
      { source: "fbref" }
    );
    
    if (!rateLimitOk) {
      console.log("Rate limited, skipping this cycle");
      return;
    }
    
    // 2. Get next tasks (max 3 per cycle)
    const tasks = await ctx.runQuery(
      internal.scraping.queue.getNextTasks,
      { limit: 3 }
    );
    
    if (tasks.length === 0) {
      return; // Nothing to do
    }
    
    // 3. Process each task
    for (const task of tasks) {
      try {
        // Mark as processing
        await ctx.runMutation(internal.scraping.queue.updateStatus, {
          taskId: task._id,
          status: "processing",
          processingStartedAt: Date.now()
        });
        
        // Execute based on type
        let result;
        switch (task.type) {
          case "team_tactics":
            result = await processTeamTactics(ctx, task);
            break;
          case "team_roster":
            result = await processTeamRoster(ctx, task);
            break;
          case "player_profile":
            result = await processPlayerProfile(ctx, task);
            break;
          default:
            throw new Error(`Unknown task type: ${task.type}`);
        }
        
        // Mark as completed
        await ctx.runMutation(internal.scraping.queue.updateStatus, {
          taskId: task._id,
          status: "completed",
          completedAt: Date.now(),
          data: result
        });
        
        // Update rate limit state (successful request)
        await ctx.runMutation(internal.scraping.rateLimit.recordRequest, {
          source: "fbref",
          success: true
        });
        
      } catch (error: any) {
        // Handle error
        await handleTaskError(ctx, task, error);
      }
    }
  }
});

/**
 * Process team tactics task
 */
async function processTeamTactics(ctx: any, task: any) {
  const team = await ctx.runQuery(internal.teams.get, { id: task.entityId });
  
  // Scrape tactics (reuse logic from import-4-tactics.ts)
  const tacticData = await scrapeTacticalData(team.fbrefId);
  
  // Get current season
  const season = await ctx.runQuery(internal.seasons.getByYearComp, {
    year: "2025/2026",
    comp: team.league
  });
  
  // Update or create tactic
  const existingTactic = await ctx.runQuery(internal.tactics.getByTeam, {
    teamId: team._id,
    seasonId: season._id
  });
  
  if (existingTactic) {
    // Update existing
    await ctx.runMutation(internal.tactics.update, {
      tacticId: existingTactic._id,
      sliders: tacticData.sliders,
      formation: tacticData.formation
    });
  } else {
    // Create new
    await ctx.runMutation(internal.tactics.create, {
      name: `${team.name} 2025/26`,
      teamId: team._id,
      formation: tacticData.formation,
      inPossessionShape: tacticData.inPossessionShape,
      outOfPossessionShape: tacticData.outOfPossessionShape,
      roles: tacticData.roles,
      sliders: tacticData.sliders
    });
  }
  
  return { success: true, formation: tacticData.formation };
}

/**
 * Process team roster task (detect new players)
 */
async function processTeamRoster(ctx: any, task: any) {
  const team = await ctx.runQuery(internal.teams.get, { id: task.entityId });
  
  // Scrape team page
  const url = `https://fbref.com/en/squads/${team.fbrefId}/2025-2026/${team.name}-Stats`;
  const response = await axios.get(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    },
    timeout: 60000,
  });
  
  const $ = cheerio.load(response.data);
  const playerLinks = $('table#stats_standard_9 tbody tr td[data-stat="player"] a');
  
  const scrapedPlayers = [];
  playerLinks.each((_, el) => {
    const href = $(el).attr('href');
    const name = $(el).text().trim();
    const fbrefId = href?.match(/\/players\/([a-f0-9]+)\//)?.[1];
    
    if (fbrefId) {
      scrapedPlayers.push({ name, fbrefId });
    }
  });
  
  // Get existing players
  const existingPlayers = await ctx.runQuery(internal.players.listByTeam, {
    teamId: team._id
  });
  
  const existingFbrefIds = new Set(existingPlayers.map((p: any) => p.fbrefId));
  
  // Find new players
  const newPlayers = scrapedPlayers.filter(p => !existingFbrefIds.has(p.fbrefId));
  
  // Create player records and queue profile tasks
  const createdPlayerIds = [];
  for (const newPlayer of newPlayers) {
    const playerId = await ctx.runMutation(internal.players.create, {
      name: newPlayer.name,
      fbrefId: newPlayer.fbrefId,
      teamId: team._id,
      position: "MF", // Will be updated from profile scrape
      nationality: "Unknown",
      birthYear: 2000, // Placeholder
      imageUrl: null,
      foot: null
    });
    
    createdPlayerIds.push(playerId);
    
    // Queue profile scraping for new player
    await ctx.runMutation(internal.scraping.queue.addTask, {
      jobId: task.jobId,
      type: "player_profile",
      entityId: playerId,
      entityName: newPlayer.name,
      scheduledFor: Date.now() + 10000, // 10s from now
      attempts: 0,
      maxAttempts: 5
    });
    
    // Create alert for new player
    await ctx.runMutation(internal.scraping.alerts.create, {
      jobId: task.jobId,
      severity: "info",
      category: "milestone",
      message: `New player detected: ${newPlayer.name} (${team.name})`,
      acknowledged: false,
      notificationsSent: []
    });
  }
  
  return { 
    totalPlayers: scrapedPlayers.length,
    newPlayers: newPlayers.length,
    createdPlayerIds
  };
}

/**
 * Process player profile task
 */
async function processPlayerProfile(ctx: any, task: any) {
  const player = await ctx.runQuery(internal.players.get, { id: task.entityId });
  
  // Reuse scraping logic from import-6-profiles-complete.ts
  const profileData = await scrapeCompletePlayerStats(player.fbrefId);
  
  if (!profileData) {
    throw new Error("No data scraped");
  }
  
  // Get current season
  const season = await ctx.runQuery(internal.seasons.getByYearComp, {
    year: "2025/2026",
    comp: "Premier League" // TODO: Get from player's team
  });
  
  // Check if profile already exists for this matchday
  const currentMatchday = await getCurrentMatchday(ctx, season._id);
  const existingProfile = await ctx.runQuery(internal.profiles.getByPlayerMatchday, {
    playerId: player._id,
    seasonId: season._id,
    matchday: currentMatchday
  });
  
  if (existingProfile) {
    // Update existing
    await ctx.runMutation(internal.profiles.update, {
      profileId: existingProfile._id,
      metrics: profileData.metrics
    });
  } else {
    // Create new snapshot
    await ctx.runMutation(internal.profiles.create, {
      playerId: player._id,
      seasonId: season._id,
      teamId: player.teamId,
      metrics: profileData.metrics,
      matchday: currentMatchday,
      capturedAt: Date.now(),
      ageAtCapture: calculateAge(player.birthYear),
      dataSource: "weekly_update"
    });
  }
  
  return {
    totalMinutes: profileData.metrics.totals.minutes,
    goals: profileData.metrics.totals.goals,
    competitions: profileData.metrics.totals.additional._meta.competitionBreakdown.length
  };
}

/**
 * Handle task error with rate limit detection
 */
async function handleTaskError(ctx: any, task: any, error: any) {
  const isRateLimit = error.response?.status === 429;
  
  if (isRateLimit) {
    // Update global rate limit state
    const blockDuration = await ctx.runMutation(
      internal.scraping.rateLimit.recordRateLimit,
      { source: "fbref" }
    );
    
    // Reschedule ALL pending tasks
    await ctx.runMutation(internal.scraping.queue.rescheduleAll, {
      newScheduleTime: Date.now() + blockDuration
    });
    
    // Update this task
    await ctx.runMutation(internal.scraping.queue.updateStatus, {
      taskId: task._id,
      status: "rate_limited",
      scheduledFor: Date.now() + blockDuration
    });
    
    // Create alert
    await ctx.runMutation(internal.scraping.alerts.create, {
      jobId: task.jobId,
      severity: blockDuration > 7200000 ? "critical" : "warning", // 2 hours
      category: "rate_limit",
      message: `FBRef rate limit hit. Paused for ${blockDuration / 60000} minutes`,
      details: { taskId: task._id, blockUntil: Date.now() + blockDuration },
      acknowledged: false,
      notificationsSent: []
    });
    
  } else {
    // Other error - retry with exponential backoff
    const newAttempts = task.attempts + 1;
    
    if (newAttempts < task.maxAttempts) {
      // Retry
      const retryDelay = Math.pow(2, newAttempts) * 60000; // 2^n minutes
      await ctx.runMutation(internal.scraping.queue.updateStatus, {
        taskId: task._id,
        status: "pending",
        attempts: newAttempts,
        scheduledFor: Date.now() + retryDelay,
        lastError: error.message
      });
    } else {
      // Failed permanently
      await ctx.runMutation(internal.scraping.queue.updateStatus, {
        taskId: task._id,
        status: "failed",
        lastError: error.message
      });
      
      await ctx.runMutation(internal.scraping.alerts.create, {
        jobId: task.jobId,
        severity: "error",
        category: "scraping_error",
        message: `Task failed after ${task.maxAttempts} attempts: ${task.entityName}`,
        details: { taskId: task._id, error: error.message },
        acknowledged: false,
        notificationsSent: []
      });
    }
  }
}
```

---

### 4. Rate Limit Manager (`convex/scraping/rateLimit.ts`)

**Purpose:** Track and enforce rate limits

```typescript
import { query, mutation } from "../_generated/server";
import { v } from "convex/values";

const BACKOFF_SCHEDULE = [
  30 * 60 * 1000,   // 30 minutes
  60 * 60 * 1000,   // 1 hour
  2 * 60 * 60 * 1000,  // 2 hours
  4 * 60 * 60 * 1000,  // 4 hours
  12 * 60 * 60 * 1000, // 12 hours
  24 * 60 * 60 * 1000, // 24 hours
];

export const canMakeRequest = query({
  args: { source: v.union(v.literal("fbref"), v.literal("football_data")) },
  handler: async (ctx, args) => {
    const state = await getOrCreateState(ctx, args.source);
    
    // Check if blocked
    if (state.blockedUntil && state.blockedUntil > Date.now()) {
      return false;
    }
    
    // Check window limit
    const now = Date.now();
    if (now - state.windowStart > state.windowDuration) {
      // New window, reset
      return true;
    }
    
    return state.requestsInWindow < state.maxRequestsPerWindow;
  }
});

export const recordRequest = mutation({
  args: {
    source: v.union(v.literal("fbref"), v.literal("football_data")),
    success: v.boolean(),
    responseTime: v.optional(v.number())
  },
  handler: async (ctx, args) => {
    const state = await getOrCreateState(ctx, args.source);
    
    const now = Date.now();
    
    // Check if new window
    if (now - state.windowStart > state.windowDuration) {
      state.windowStart = now;
      state.requestsInWindow = 0;
    }
    
    // Increment request count
    state.requestsInWindow += 1;
    state.lastRequest = now;
    state.statistics.totalRequests += 1;
    
    if (args.success) {
      state.statistics.successfulRequests += 1;
      state.consecutiveErrors = 0; // Reset on success
      
      if (args.responseTime) {
        // Update running average
        const total = state.statistics.averageResponseTime * (state.statistics.successfulRequests - 1);
        state.statistics.averageResponseTime = (total + args.responseTime) / state.statistics.successfulRequests;
      }
    } else {
      state.statistics.failedRequests += 1;
      state.consecutiveErrors += 1;
    }
    
    await ctx.db.patch(state._id, state);
  }
});

export const recordRateLimit = mutation({
  args: { source: v.union(v.literal("fbref"), v.literal("football_data")) },
  handler: async (ctx, args) => {
    const state = await getOrCreateState(ctx, args.source);
    
    // Increment backoff level
    const newLevel = Math.min(state.backoffLevel + 1, BACKOFF_SCHEDULE.length - 1);
    const blockDuration = BACKOFF_SCHEDULE[newLevel];
    
    await ctx.db.patch(state._id, {
      blockedUntil: Date.now() + blockDuration,
      backoffLevel: newLevel,
      consecutiveErrors: state.consecutiveErrors + 1,
      lastError: "HTTP 429 Rate Limit",
      "statistics.rateLimitHits": state.statistics.rateLimitHits + 1
    });
    
    return blockDuration; // Return duration for scheduling
  }
});

export const clearBlock = mutation({
  args: { source: v.union(v.literal("fbref"), v.literal("football_data")) },
  handler: async (ctx, args) => {
    const state = await getOrCreateState(ctx, args.source);
    
    await ctx.db.patch(state._id, {
      blockedUntil: undefined,
      backoffLevel: 0,
      consecutiveErrors: 0
    });
  }
});

async function getOrCreateState(ctx: any, source: string) {
  const existing = await ctx.db
    .query("rate_limit_state")
    .filter((q: any) => q.eq(q.field("source"), source))
    .first();
  
  if (existing) return existing;
  
  // Create default state
  const id = await ctx.db.insert("rate_limit_state", {
    source,
    requestsInWindow: 0,
    windowStart: Date.now(),
    windowDuration: 60000, // 1 minute
    maxRequestsPerWindow: source === "fbref" ? 6 : 10,
    lastRequest: 0,
    consecutiveErrors: 0,
    backoffLevel: 0,
    backoffSchedule: BACKOFF_SCHEDULE,
    statistics: {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      rateLimitHits: 0,
      averageResponseTime: 0
    }
  });
  
  return await ctx.db.get(id);
}
```

---

## 📊 ANALYTICS ENGINE

### Career Stats Calculator (`convex/analytics/careerStats.ts`)

```typescript
import { internalMutation, query } from "../_generated/server";
import { v } from "convex/values";

/**
 * Compute or update career stats for a player
 * Called after profile updates
 */
export const computeCareerStats = internalMutation({
  args: { playerId: v.id("players") },
  handler: async (ctx, args) => {
    const player = await ctx.db.get(args.playerId);
    if (!player) throw new Error("Player not found");
    
    // Get all historical seasons
    const historicalSeasons = await ctx.db
      .query("historical_seasons")
      .filter(q => q.eq(q.field("playerId"), args.playerId))
      .collect();
    
    // Get all current season profiles
    const currentProfiles = await ctx.db
      .query("profiles")
      .filter(q => q.eq(q.field("playerId"), args.playerId))
      .collect();
    
    // Combine into timeline
    const timeline = [
      ...historicalSeasons.map(s => ({
        season: s.season,
        age: s.age,
        minutes: s.metrics.totals.minutes,
        goals: s.metrics.totals.goals,
        assists: s.metrics.totals.assists,
        per90: s.metrics.per90
      })),
      ...aggregateCurrentSeason(currentProfiles)
    ];
    
    timeline.sort((a, b) => a.age - b.age);
    
    // Detect peak
    const peak = detectPeak(timeline);
    
    // Detect trajectory
    const trajectory = detectTrajectory(timeline);
    
    // Find comparable players
    const comparables = await findComparablePlayers(ctx, args.playerId, timeline);
    
    // Project peak age
    const projectedPeak = projectPeakAge(timeline, comparables);
    
    // Compute form (last 5 matchdays)
    const formTrend = computeFormTrend(currentProfiles.slice(-5));
    
    // Create or update career_stats
    const existing = await ctx.db
      .query("career_stats")
      .filter(q => q.eq(q.field("playerId"), args.playerId))
      .first();
    
    const careerStatsData = {
      playerId: args.playerId,
      lastUpdated: Date.now(),
      careerStart: Math.min(...timeline.map(t => extractYear(t.season))),
      seasonsPlayed: timeline.length,
      totalMinutes: timeline.reduce((sum, t) => sum + t.minutes, 0),
      totalGoals: timeline.reduce((sum, t) => sum + t.goals, 0),
      totalAssists: timeline.reduce((sum, t) => sum + t.assists, 0),
      peakSeason: peak,
      currentTrajectory: trajectory.status,
      trajectoryConfidence: trajectory.confidence,
      formTrend,
      agePerformanceCurve: buildAgeCurve(timeline),
      comparablePlayerIds: comparables.map(c => c.playerId),
      similarityScores: comparables.map(c => c.score),
      projectedPeak
    };
    
    if (existing) {
      await ctx.db.patch(existing._id, careerStatsData);
    } else {
      await ctx.db.insert("career_stats", careerStatsData);
    }
  }
});

function detectPeak(timeline: any[]) {
  let peakIndex = 0;
  let peakScore = 0;
  
  timeline.forEach((season, index) => {
    // Score = goals_per90 + assists_per90
    const score = (season.per90.goals || 0) + (season.per90.assists || 0);
    if (score > peakScore) {
      peakScore = score;
      peakIndex = index;
    }
  });
  
  const peak = timeline[peakIndex];
  return {
    season: peak.season,
    age: peak.age,
    metrics: peak.per90
  };
}

function detectTrajectory(timeline: any[]) {
  if (timeline.length < 2) {
    return { status: "stable" as const, confidence: 0.5 };
  }
  
  const recent3 = timeline.slice(-3);
  const scores = recent3.map(s => 
    (s.per90.goals || 0) + (s.per90.assists || 0)
  );
  
  // Simple linear regression
  const trend = (scores[scores.length - 1] - scores[0]) / scores.length;
  
  if (trend > 0.1) return { status: "rising" as const, confidence: 0.8 };
  if (trend < -0.1) return { status: "declining" as const, confidence: 0.8 };
  return { status: "stable" as const, confidence: 0.7 };
}

function computeFormTrend(recentProfiles: any[]) {
  if (recentProfiles.length < 3) {
    return {
      direction: "consistent" as const,
      changePercentage: 0,
      matchdaysConsidered: recentProfiles.length
    };
  }
  
  const first = recentProfiles[0];
  const last = recentProfiles[recentProfiles.length - 1];
  
  const firstScore = (first.metrics.per90.goals || 0) + (first.metrics.per90.assists || 0);
  const lastScore = (last.metrics.per90.goals || 0) + (last.metrics.per90.assists || 0);
  
  const change = ((lastScore - firstScore) / Math.max(firstScore, 0.1)) * 100;
  
  return {
    direction: change > 10 ? "improving" as const : 
               change < -10 ? "declining" as const : 
               "consistent" as const,
    changePercentage: change,
    matchdaysConsidered: recentProfiles.length
  };
}

async function findComparablePlayers(ctx: any, playerId: any, timeline: any[]) {
  // Simplified: find players with similar age and position
  // In production, use ML clustering
  
  const player = await ctx.db.get(playerId);
  const allCareerStats = await ctx.db
    .query("career_stats")
    .collect();
  
  const comparables = allCareerStats
    .filter(cs => cs.playerId !== playerId)
    .map(cs => ({
      playerId: cs.playerId,
      score: computeSimilarity(timeline, cs.agePerformanceCurve)
    }))
    .filter(c => c.score > 0.7)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  
  return comparables;
}

function computeSimilarity(timeline1: any[], curve2: any): number {
  // Simplified Euclidean distance
  // In production, use DTW (Dynamic Time Warping)
  return Math.random() * 0.5 + 0.5; // Placeholder
}

function projectPeakAge(timeline: any[], comparables: any[]): any {
  if (comparables.length === 0) {
    // Default: peak at 27-28 for outfield, 30-31 for GK
    return {
      age: 27,
      confidence: 0.5,
      basedOn: "default"
    };
  }
  
  // Use comparable players' peaks
  // TODO: Implement
  return {
    age: 27,
    confidence: 0.75,
    basedOn: "comparable_players"
  };
}

function buildAgeCurve(timeline: any[]): any {
  const curve: any = {};
  timeline.forEach(season => {
    curve[`age${season.age}`] = {
      goals_per90: season.per90.goals || 0,
      assists_per90: season.per90.assists || 0,
      minutes: season.minutes
    };
  });
  return curve;
}

function aggregateCurrentSeason(profiles: any[]): any[] {
  // Group by season
  const bySeason: any = {};
  profiles.forEach(p => {
    const key = p.seasonId;
    if (!bySeason[key]) {
      bySeason[key] = [];
    }
    bySeason[key].push(p);
  });
  
  // Aggregate each season
  return Object.entries(bySeason).map(([seasonId, profs]: [string, any]) => {
    const totalMinutes = profs.reduce((sum: number, p: any) => 
      sum + p.metrics.totals.minutes, 0);
    const totalGoals = profs.reduce((sum: number, p: any) => 
      sum + p.metrics.totals.goals, 0);
    const totalAssists = profs.reduce((sum: number, p: any) => 
      sum + p.metrics.totals.assists, 0);
    
    return {
      season: "2025/2026", // TODO: Get from seasonId
      age: profs[profs.length - 1].ageAtCapture,
      minutes: totalMinutes,
      goals: totalGoals,
      assists: totalAssists,
      per90: {
        goals: (totalGoals / totalMinutes) * 90,
        assists: (totalAssists / totalMinutes) * 90
      }
    };
  });
}

function extractYear(season: string): number {
  return parseInt(season.split('/')[0]);
}
```

---

## 🧪 TESTING STRATEGY

See AUTOMATED_SCRAPING_SYSTEM_PART3.md for:
- Unit tests
- Integration tests
- End-to-end tests
- Performance tests
- Monitoring setup
- Deployment guide

