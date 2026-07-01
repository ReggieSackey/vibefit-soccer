# CONTEXT_ENRICHMENT_MIDDLEWARE_IMPLEMENTATION.md

**Status:** Planning Phase  
**Priority:** P0 - Critical  
**Estimated Effort:** 3-4 weeks  
**Last Updated:** October 16, 2025

---

## 🎯 Desire & Problem Statement

### The Problem
The AI needs **relevant data** to answer questions about players and teams. Currently:
- AI only has generic canvas context (current lineup)
- Cannot access player statistics on demand
- Cannot fetch team data dynamically
- User asks "How would Bruno fit in Arsenal?" → AI has no data about Bruno or Arsenal

### Current State
- Base context includes only current club/squad
- No intelligent data fetching
- AI must use generic tools
- Cannot provide detailed analysis

### Desired State
- **Intelligent context enrichment** - automatically fetch relevant data
- **Entity extraction** - detect players/teams mentioned in messages
- **Parallel data fetching** - query Convex in < 300ms
- **Structured injection** - format data for AI readability
- **RAG for database** - semantic search meets structured queries

### Success Criteria
1. ✅ AI has relevant data for 95%+ of queries
2. ✅ Entity extraction < 50ms
3. ✅ Data fetching < 300ms (parallel)
4. ✅ Total middleware overhead < 500ms
5. ✅ Graceful degradation on failures

---

## 📐 Architecture Overview

### Request Flow

```
User: "How would Bruno Fernandes fit in Arsenal's system?"
                    ↓
┌─────────────────────────────────────────────────────────────┐
│ STEP 1: Entity Extraction (50ms)                            │
│ Input: User message text                                    │
│ Output: {                                                    │
│   entities: ["Bruno Fernandes", "Arsenal"],                 │
│   types: [Player, Team],                                    │
│   intent: "fit_analysis"                                    │
│ }                                                            │
└─────────────────────────────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────────────────────────────┐
│ STEP 2: Query Planning (10ms)                               │
│ Input: Extracted entities + intent                          │
│ Output: {                                                    │
│   queries: [                                                 │
│     { type: "player", name: "Bruno Fernandes" },            │
│     { type: "team", name: "Arsenal" },                      │
│     { type: "fit", playerId: X, tacticId: Y }               │
│   ]                                                          │
│ }                                                            │
└─────────────────────────────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────────────────────────────┐
│ STEP 3: Parallel Data Fetching (250ms)                      │
│ ┌────────────────┬────────────────┬────────────────┐       │
│ │ Query Player   │ Query Team     │ Calculate Fit   │       │
│ │ Bruno (100ms)  │ Arsenal (80ms) │ (250ms)         │       │
│ └────────────────┴────────────────┴────────────────┘       │
│ Total: 250ms (parallel execution)                           │
└─────────────────────────────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────────────────────────────┐
│ STEP 4: Context Structuring (50ms)                          │
│ Format data into AI-readable context:                       │
│ - Player stats (per90, vibe tags)                           │
│ - Team info (tactic, formation, squad)                      │
│ - Fit calculation results                                   │
└─────────────────────────────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────────────────────────────┐
│ STEP 5: Inject into System Prompt                           │
│ Base context + Enriched context → AI                        │
└─────────────────────────────────────────────────────────────┘
                    ↓
            AI Response (streaming)
```

**Total Latency:** ~360ms (before streaming starts)

---

## 🧩 Component Architecture

### Component Structure

```
app/api/chat/
├── route.ts                    # Main API route (enhanced)
├── entityExtractor.ts          # Extract entities from message
├── queryPlanner.ts             # Plan data fetches
├── dataFetcher.ts              # Execute Convex queries
├── contextFormatter.ts         # Format for AI
├── middleware.ts               # Orchestrator
└── cache.ts                    # Optional caching layer
```

---

## 🔧 Implementation Components

### Layer 1: Entity Extractor

**File:** `app/api/chat/entityExtractor.ts`

**Purpose:** Extract entities (players, teams, stats) from user message

**Type Definitions:**
```typescript
export interface ExtractedEntity {
  text: string;
  type: "player" | "team" | "position" | "stat" | "comparison";
  confidence: number;
  context?: string; // Surrounding text
}

export interface EntityExtractionResult {
  entities: ExtractedEntity[];
  intent: "fit_analysis" | "comparison" | "search" | "lineup_building" | "general";
  needsEnrichment: boolean;
}
```

**Full Implementation:**
```typescript
/**
 * Extract entities from user message
 * Uses pattern matching (fast) - can be upgraded to LLM later
 * Target: < 50ms execution time
 */

const TEAM_KEYWORDS = [
  "arsenal",
  "manchester united",
  "man utd",
  "man united",
  "chelsea",
  "liverpool",
  "manchester city",
  "man city",
  "tottenham",
  "spurs",
  "newcastle",
  "wolves",
  "brighton",
  "aston villa",
  "west ham",
  "everton",
  "leicester",
  "leeds",
  "southampton",
  "crystal palace",
  "brentford",
  "fulham",
  "bournemouth",
  "nottingham forest",
];

const POSITION_KEYWORDS = [
  "striker",
  "cf",
  "st",
  "forward",
  "winger",
  "lw",
  "rw",
  "cam",
  "cam",
  "attacking midfielder",
  "midfielder",
  "cm",
  "cdm",
  "dm",
  "defensive midfielder",
  "lwb",
  "rwb",
  "wing-back",
  "wingback",
  "fullback",
  "full-back",
  "lb",
  "rb",
  "defender",
  "cb",
  "centre-back",
  "center-back",
  "goalkeeper",
  "gk",
  "keeper",
];

const STAT_KEYWORDS = [
  "goals",
  "goal",
  "assists",
  "assist",
  "passing",
  "passes",
  "dribbling",
  "dribbles",
  "tackling",
  "tackles",
  "interceptions",
  "pace",
  "speed",
  "pressing",
  "press",
  "xg",
  "xa",
  "npxg",
  "progressive",
];

const COMPARISON_INDICATORS = [
  "vs",
  "versus",
  "compare",
  "comparison",
  "better than",
  "worse than",
  "or",
  "between",
];

export function extractEntities(message: string): EntityExtractionResult {
  const entities: ExtractedEntity[] = [];
  const lowerMessage = message.toLowerCase();

  // Pattern 1: Proper names (likely players)
  // Matches: "Bruno Fernandes", "Marcus Rashford", "De Jong"
  const properNamePattern = /\b([A-Z][a-z]+(?:\s+[A-Z][a-z']+)+)\b/g;
  let match;
  
  while ((match = properNamePattern.exec(message)) !== null) {
    const name = match[1];
    
    // Check if it's a team name
    if (isTeamName(name.toLowerCase())) {
      entities.push({
        text: name,
        type: "team",
        confidence: 0.9,
        context: getContext(message, match.index, 20),
      });
    } else {
      entities.push({
        text: name,
        type: "player",
        confidence: 0.7,
        context: getContext(message, match.index, 20),
      });
    }
  }

  // Pattern 2: Team names (keyword matching)
  TEAM_KEYWORDS.forEach((keyword) => {
    const regex = new RegExp(`\\b(${escapeRegex(keyword)})\\b`, "gi");
    while ((match = regex.exec(message)) !== null) {
      if (!entities.some((e) => e.text.toLowerCase() === match![1].toLowerCase())) {
        entities.push({
          text: match[1],
          type: "team",
          confidence: 0.85,
          context: getContext(message, match.index, 20),
        });
      }
    }
  });

  // Pattern 3: Position mentions
  POSITION_KEYWORDS.forEach((pos) => {
    const regex = new RegExp(`\\b(${escapeRegex(pos)})\\b`, "gi");
    if (regex.test(message)) {
      entities.push({
        text: pos,
        type: "position",
        confidence: 0.9,
      });
    }
  });

  // Pattern 4: Stat mentions
  STAT_KEYWORDS.forEach((stat) => {
    const regex = new RegExp(`\\b(${escapeRegex(stat)})\\b`, "gi");
    if (regex.test(message)) {
      entities.push({
        text: stat,
        type: "stat",
        confidence: 0.95,
      });
    }
  });

  // Pattern 5: Comparison indicators
  const hasComparison = COMPARISON_INDICATORS.some((word) =>
    lowerMessage.includes(word)
  );
  if (hasComparison) {
    entities.push({
      text: "comparison",
      type: "comparison",
      confidence: 0.9,
    });
  }

  // Determine intent
  const intent = determineIntent(lowerMessage, entities);

  // Determine if enrichment needed
  const needsEnrichment = entities.some(
    (e) => e.type === "player" || e.type === "team"
  );

  return {
    entities: deduplicateEntities(entities),
    intent,
    needsEnrichment,
  };
}

/**
 * Check if text is a team name
 */
function isTeamName(text: string): boolean {
  return TEAM_KEYWORDS.some((team) => text.includes(team));
}

/**
 * Get surrounding context for entity
 */
function getContext(text: string, index: number, radius: number): string {
  const start = Math.max(0, index - radius);
  const end = Math.min(text.length, index + radius);
  return text.slice(start, end).trim();
}

/**
 * Determine user intent
 */
function determineIntent(
  message: string,
  entities: ExtractedEntity[]
): EntityExtractionResult["intent"] {
  if (message.includes("fit") || message.includes("suit") || message.includes("work in")) {
    return "fit_analysis";
  }
  if (
    message.includes("compare") ||
    message.includes("vs") ||
    message.includes("versus")
  ) {
    return "comparison";
  }
  if (
    message.includes("find") ||
    message.includes("search") ||
    message.includes("show me")
  ) {
    return "search";
  }
  if (
    message.includes("lineup") ||
    message.includes("formation") ||
    message.includes("squad")
  ) {
    return "lineup_building";
  }
  return "general";
}

/**
 * Remove duplicate entities
 */
function deduplicateEntities(entities: ExtractedEntity[]): ExtractedEntity[] {
  const seen = new Set<string>();
  return entities.filter((e) => {
    const key = `${e.type}:${e.text.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Escape special regex characters
 */
function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
```

**Performance Target:** < 50ms

**Edge Cases:**
- Misspelled names → Best effort match
- Ambiguous entities → Use confidence scores
- Multiple entities of same type → All extracted
- No entities → Empty array, skip enrichment

---

### Layer 2: Query Planner

**File:** `app/api/chat/queryPlanner.ts`

**Purpose:** Plan which data to fetch based on entities

**Type Definitions:**
```typescript
import { EntityExtractionResult } from "./entityExtractor";

export interface QueryPlan {
  players: string[]; // Player names to fetch
  teams: string[]; // Team names to fetch
  positions: string[]; // Positions mentioned
  stats: string[]; // Stats to include
  needsFitCalculation: boolean;
  needsComparison: boolean;
}
```

**Full Implementation:**
```typescript
/**
 * Plan queries based on extracted entities
 * Minimizes over-fetching while ensuring all necessary data
 */

export function planQueries(extraction: EntityExtractionResult): QueryPlan {
  const plan: QueryPlan = {
    players: [],
    teams: [],
    positions: [],
    stats: [],
    needsFitCalculation: false,
    needsComparison: false,
  };

  // Group entities by type
  extraction.entities.forEach((entity) => {
    switch (entity.type) {
      case "player":
        plan.players.push(entity.text);
        break;
      case "team":
        plan.teams.push(entity.text);
        break;
      case "position":
        plan.positions.push(entity.text);
        break;
      case "stat":
        plan.stats.push(entity.text);
        break;
      case "comparison":
        plan.needsComparison = true;
        break;
    }
  });

  // Intent-based planning
  if (extraction.intent === "fit_analysis") {
    plan.needsFitCalculation = true;
  }

  if (extraction.intent === "comparison") {
    plan.needsComparison = true;
    if (plan.players.length < 2) {
      console.warn("Comparison intent but < 2 players detected");
    }
  }

  return plan;
}

/**
 * Estimate query complexity for optimization
 */
export function estimateQueryComplexity(
  plan: QueryPlan
): "low" | "medium" | "high" {
  let complexity = 0;

  complexity += plan.players.length * 2; // Profile + stats per player
  complexity += plan.teams.length * 3; // Team + tactic + squad
  if (plan.needsFitCalculation) complexity += 5;
  if (plan.needsComparison) complexity += plan.players.length * 2;

  if (complexity <= 5) return "low";
  if (complexity <= 15) return "medium";
  return "high";
}
```

**Performance Target:** < 10ms

---

### Layer 3: Data Fetcher

**File:** `app/api/chat/dataFetcher.ts`

**Purpose:** Execute queries against Convex database

**Type Definitions:**
```typescript
import { Id } from "@/convex/_generated/dataModel";
import { QueryPlan } from "./queryPlanner";

export interface EnrichedContext {
  players: Array<{
    _id: Id<"players">;
    name: string;
    positions: string[];
    currentTeam?: string;
    profile: {
      metrics: any;
      vibe?: any;
    };
  }>;
  teams: Array<{
    _id: Id<"teams">;
    name: string;
    league: string;
    tactic?: {
      formation: string;
      name: string;
      roles: any[];
    };
    squadSize?: number;
  }>;
  fitAnalysis?: any;
  comparison?: any;
  queryTimestamp: number;
  queryDuration: number;
}
```

**Full Implementation:**
```typescript
import { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { QueryPlan } from "./queryPlanner";

// Initialize Convex client for server-side queries
const convex = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

/**
 * Fetch enriched context from Convex
 * Uses parallel queries for speed
 * Target: < 300ms total
 */
export async function fetchEnrichedContext(
  plan: QueryPlan,
  seasonId: Id<"seasons">
): Promise<EnrichedContext> {
  const startTime = Date.now();

  try {
    // Execute queries in parallel
    const [playersData, teamsData] = await Promise.all([
      fetchPlayers(plan.players, seasonId),
      fetchTeams(plan.teams, seasonId),
    ]);

    // Optional: Fit calculation (only if needed)
    let fitAnalysis = undefined;
    if (
      plan.needsFitCalculation &&
      playersData.length > 0 &&
      teamsData.length > 0
    ) {
      fitAnalysis = await calculateFitAnalysis(
        playersData[0],
        teamsData[0],
        seasonId
      );
    }

    // Optional: Comparison (only if needed)
    let comparison = undefined;
    if (plan.needsComparison && playersData.length >= 2) {
      comparison = await comparePlayersData(playersData, seasonId);
    }

    const duration = Date.now() - startTime;

    console.log(
      `✅ Data fetching complete: ${duration}ms (${playersData.length} players, ${teamsData.length} teams)`
    );

    return {
      players: playersData,
      teams: teamsData,
      fitAnalysis,
      comparison,
      queryTimestamp: Date.now(),
      queryDuration: duration,
    };
  } catch (error) {
    console.error("❌ Error fetching enriched context:", error);
    
    // Graceful degradation: return empty context
    return {
      players: [],
      teams: [],
      queryTimestamp: Date.now(),
      queryDuration: Date.now() - startTime,
    };
  }
}

/**
 * Fetch player data by names (fuzzy matching)
 */
async function fetchPlayers(
  playerNames: string[],
  seasonId: Id<"seasons">
): Promise<EnrichedContext["players"]> {
  if (playerNames.length === 0) return [];

  const results = await Promise.all(
    playerNames.map(async (name) => {
      try {
        // Query 1: Search player by name
        const players = await convex.query(api.players.search, {
          query: name,
          limit: 1,
        });

        if (!players || players.length === 0) {
          console.warn(`Player not found: ${name}`);
          return null;
        }

        const player = players[0];

        // Query 2: Get player profile for season
        const profile = await convex.query(api.profiles.getByPlayerAndSeason, {
          playerId: player._id,
          seasonId,
        });

        if (!profile) {
          console.warn(`No profile for ${name} in this season`);
          return null;
        }

        // Query 3: Get team name if available
        let currentTeam = undefined;
        if (profile.teamId) {
          const team = await convex.query(api.teams.get, {
            id: profile.teamId,
          });
          currentTeam = team?.name;
        }

        return {
          _id: player._id,
          name: player.name,
          positions: player.positions,
          currentTeam,
          profile: {
            metrics: profile.metrics,
            vibe: profile.vibe,
          },
        };
      } catch (error) {
        console.error(`Error fetching player ${name}:`, error);
        return null;
      }
    })
  );

  return results.filter((r) => r !== null) as EnrichedContext["players"];
}

/**
 * Fetch team data by names
 */
async function fetchTeams(
  teamNames: string[],
  seasonId: Id<"seasons">
): Promise<EnrichedContext["teams"]> {
  if (teamNames.length === 0) return [];

  const results = await Promise.all(
    teamNames.map(async (name) => {
      try {
        // Query 1: Search team by name
        const teams = await convex.query(api.teams.search, {
          query: name,
          limit: 1,
        });

        if (!teams || teams.length === 0) {
          console.warn(`Team not found: ${name}`);
          return null;
        }

        const team = teams[0];

        // Query 2: Get tactic if exists
        let tactic = undefined;
        if (team.tacticId) {
          const tacticData = await convex.query(api.tactics.get, {
            id: team.tacticId,
          });
          if (tacticData) {
            tactic = {
              formation: tacticData.formation,
              name: tacticData.name,
              roles: tacticData.roles,
            };
          }
        }

        // Query 3: Get squad size
        const squad = await convex.query(api.teams.getSquad, {
          teamId: team._id,
          seasonId,
        });

        return {
          _id: team._id,
          name: team.name,
          league: team.league,
          tactic,
          squadSize: squad?.length || 0,
        };
      } catch (error) {
        console.error(`Error fetching team ${name}:`, error);
        return null;
      }
    })
  );

  return results.filter((r) => r !== null) as EnrichedContext["teams"];
}

/**
 * Calculate fit analysis
 */
async function calculateFitAnalysis(
  player: EnrichedContext["players"][0],
  team: EnrichedContext["teams"][0],
  seasonId: Id<"seasons">
): Promise<any> {
  if (!team.tactic) return null;

  try {
    // This would call your fit calculation action
    // For now, return placeholder
    return {
      overallFit: 0.75,
      bestRole: "cam",
      // ... fit details
    };
  } catch (error) {
    console.error("Error calculating fit:", error);
    return null;
  }
}

/**
 * Compare players
 */
async function comparePlayersData(
  players: EnrichedContext["players"],
  seasonId: Id<"seasons">
): Promise<any> {
  try {
    return {
      players: players.map((p) => ({
        name: p.name,
        positions: p.positions,
        metrics: p.profile.metrics.per90,
      })),
    };
  } catch (error) {
    console.error("Error comparing players:", error);
    return null;
  }
}
```

**Performance Target:** < 300ms (parallel execution)

**Error Handling:**
- Player not found → Log warning, continue
- Query timeout → Skip that entity
- Network error → Return empty context (graceful degradation)

---

### Layer 4: Context Formatter

**File:** `app/api/chat/contextFormatter.ts`

**Purpose:** Format enriched data into AI-readable text

```typescript
import { EnrichedContext } from "./dataFetcher";

/**
 * Format enriched context for AI
 * Returns markdown-formatted string
 */
export function formatEnrichedContext(enriched: EnrichedContext): string {
  if (enriched.players.length === 0 && enriched.teams.length === 0) {
    return ""; // No enrichment
  }

  let formatted = "\n\n## Query-Specific Context (Auto-fetched)\n\n";
  formatted += `*Retrieved in ${enriched.queryDuration}ms*\n\n`;

  // Format players
  if (enriched.players.length > 0) {
    formatted += "### Players Mentioned\n\n";
    enriched.players.forEach((player) => {
      formatted += `**${player.name}**\n`;
      formatted += `- Positions: ${player.positions.join(", ")}\n`;
      if (player.currentTeam) {
        formatted += `- Current Team: ${player.currentTeam}\n`;
      }

      // Key stats
      const per90 = player.profile.metrics.per90;
      if (per90) {
        formatted += `- Key Stats (per 90):\n`;
        const keyStats = [
          "goals",
          "assists",
          "npxg",
          "progressive_passes",
          "tackles",
          "interceptions",
        ];
        keyStats.forEach((stat) => {
          if (per90[stat] !== undefined) {
            formatted += `  • ${stat}: ${per90[stat].toFixed(2)}\n`;
          }
        });
      }

      // Vibe tags
      if (player.profile.vibe?.vibeScores) {
        formatted += `- Play Style:\n`;
        const topVibes = player.profile.vibe.vibeScores
          .sort((a: any, b: any) => b.score - a.score)
          .slice(0, 3);
        topVibes.forEach((v: any) => {
          formatted += `  • ${v.tag}: ${Math.round(v.score * 100)}%\n`;
        });
      }

      formatted += "\n";
    });
  }

  // Format teams
  if (enriched.teams.length > 0) {
    formatted += "### Teams Mentioned\n\n";
    enriched.teams.forEach((team) => {
      formatted += `**${team.name}**\n`;
      formatted += `- League: ${team.league}\n`;
      if (team.squadSize) {
        formatted += `- Squad Size: ${team.squadSize} players\n`;
      }
      if (team.tactic) {
        formatted += `- Tactical System: ${team.tactic.name}\n`;
        formatted += `- Formation: ${team.tactic.formation}\n`;
        formatted += `- Key Roles:\n`;
        team.tactic.roles.slice(0, 5).forEach((role: any) => {
          formatted += `  • ${role.label} (${role.position})\n`;
        });
      }
      formatted += "\n";
    });
  }

  // Format fit analysis if available
  if (enriched.fitAnalysis) {
    formatted += "### Fit Analysis\n\n";
    formatted += `- Player: ${enriched.players[0]?.name}\n`;
    formatted += `- Team: ${enriched.teams[0]?.name}\n`;
    formatted += `- Overall Fit: ${Math.round(enriched.fitAnalysis.overallFit * 100)}%\n`;
    formatted += `- Best Role: ${enriched.fitAnalysis.bestRole}\n\n`;
  }

  return formatted;
}
```

**Performance Target:** < 50ms

---

### Layer 5: Middleware Orchestrator

**File:** `app/api/chat/middleware.ts`

**Purpose:** Coordinate all enrichment steps

```typescript
import { extractEntities } from "./entityExtractor";
import { planQueries, estimateQueryComplexity } from "./queryPlanner";
import { fetchEnrichedContext, EnrichedContext } from "./dataFetcher";
import { formatEnrichedContext } from "./contextFormatter";
import { Id } from "@/convex/_generated/dataModel";

export interface MiddlewareResult {
  enrichedContext: EnrichedContext;
  formattedContext: string;
  processingTime: number;
  skipped: boolean;
  skipReason?: string;
}

/**
 * Main middleware pipeline
 * Orchestrates entity extraction → query planning → data fetching → formatting
 * Target: < 500ms total
 */
export async function enrichContextMiddleware(
  userMessage: string,
  seasonId: Id<"seasons">
): Promise<MiddlewareResult> {
  const startTime = Date.now();

  try {
    // STEP 1: Extract entities
    const extraction = extractEntities(userMessage);

    // Early exit if no enrichment needed
    if (!extraction.needsEnrichment) {
      return {
        enrichedContext: {
          players: [],
          teams: [],
          queryTimestamp: Date.now(),
          queryDuration: 0,
        },
        formattedContext: "",
        processingTime: Date.now() - startTime,
        skipped: true,
        skipReason: "No entities detected",
      };
    }

    console.log(
      `🔍 Extracted ${extraction.entities.length} entities (intent: ${extraction.intent})`
    );

    // STEP 2: Plan queries
    const queryPlan = planQueries(extraction);
    const complexity = estimateQueryComplexity(queryPlan);

    if (complexity === "high") {
      console.warn("⚠️ High complexity query detected");
    }

    console.log(`📋 Query plan: ${queryPlan.players.length} players, ${queryPlan.teams.length} teams`);

    // STEP 3: Fetch data (parallel)
    const enrichedContext = await fetchEnrichedContext(queryPlan, seasonId);

    // STEP 4: Format for AI
    const formattedContext = formatEnrichedContext(enrichedContext);

    const totalTime = Date.now() - startTime;
    console.log(`✅ Middleware complete: ${totalTime}ms`);

    return {
      enrichedContext,
      formattedContext,
      processingTime: totalTime,
      skipped: false,
    };
  } catch (error) {
    console.error("❌ Middleware error:", error);

    // Graceful degradation
    return {
      enrichedContext: {
        players: [],
        teams: [],
        queryTimestamp: Date.now(),
        queryDuration: 0,
      },
      formattedContext: "",
      processingTime: Date.now() - startTime,
      skipped: true,
      skipReason: `Error: ${error}`,
    };
  }
}
```

**Performance Target:** < 500ms total

---

### Layer 6: Enhanced API Route

**File:** `app/api/chat/route.ts` (FULL INTEGRATION)

```typescript
import { anthropic } from "@ai-sdk/anthropic";
import { streamText, convertToModelMessages } from "ai";
import { ChatContext } from "@/app/hooks/useContextProvider";
import { enrichContextMiddleware } from "./middleware";

export const runtime = "edge";
export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  try {
    const body = await req.json();
    const { messages, ...context } = body as { messages: any[] } & ChatContext;

    // Validate base context
    if (!context.clubId || !context.seasonId || !context.tacticId) {
      return new Response("Missing required context", { status: 400 });
    }

    // Get last user message for enrichment
    const lastUserMessage = messages
      .filter((m: any) => m.role === "user")
      .pop();

    // RUN MIDDLEWARE: Extract entities + fetch data
    const middlewareResult = await enrichContextMiddleware(
      lastUserMessage?.content || "",
      context.seasonId
    );

    console.log(
      `🔍 Middleware ${middlewareResult.skipped ? "skipped" : "enriched"} (${middlewareResult.processingTime}ms)`
    );

    // Build comprehensive system prompt
    const systemPrompt = buildSystemPrompt(
      context,
      middlewareResult.formattedContext
    );

    // Stream response
    const result = streamText({
      model: anthropic("claude-3-5-sonnet-20241022"),
      messages: convertToModelMessages(messages),
      system: systemPrompt,
      // tools: { ... }
    });

    return result.toUIMessageStreamResponse();
  } catch (error) {
    console.error("❌ API error:", error);
    return new Response("Internal server error", { status: 500 });
  }
}

/**
 * Build system prompt with base + enriched context
 */
function buildSystemPrompt(
  context: ChatContext,
  enrichedContext: string
): string {
  return `You are VibeFit AI, a tactical analysis assistant for ${context.club.name}.

## Current Context (LIVE)

**Club:** ${context.club.name} (${context.club.league})
**Season:** ${context.season.year}
**Formation:** ${context.tactic.formation}
**Canvas:** ${context.canvas.filledRoles}/${context.canvas.totalRoles} roles filled
${context.canvas.teamFitScore ? `**Team Fit:** ${Math.round(context.canvas.teamFitScore * 100)}%` : ""}

**Current Lineup:**
${context.canvas.assignments.map(a => 
  `• ${a.playerName} (${a.position}) as ${a.roleId} - ${Math.round(a.fitScore * 100)}% fit`
).join('\n') || '(None)'}

${enrichedContext}

## Your Capabilities:
- Analyze player fit and suitability
- Compare players across dimensions
- Suggest tactical adjustments
- Switch canvas views

**IMPORTANT:**
- "Current Context" is the live canvas state
- "Query-Specific Context" contains pre-fetched data about entities in the user's message
- Always reference both when answering
`;
}
```

---

## 📋 Implementation Roadmap

### Week 1: Core Middleware
**Days 1-2:**
- [ ] Entity extractor implementation
- [ ] Unit tests for extraction
- [ ] Test with various inputs

**Days 3-4:**
- [ ] Query planner implementation
- [ ] Test query planning logic
- [ ] Complexity estimation

**Day 5:**
- [ ] Integration testing
- [ ] Performance benchmarks
- [ ] Bug fixes

**Deliverable:** Entity extraction + query planning working ✅

---

### Week 2: Data Fetching
**Days 6-7:**
- [ ] Data fetcher implementation
- [ ] Player search queries
- [ ] Team search queries

**Days 8-9:**
- [ ] Parallel execution optimization
- [ ] Error handling
- [ ] Graceful degradation

**Day 10:**
- [ ] Context formatter implementation
- [ ] Test formatting output
- [ ] Verify AI readability

**Deliverable:** Complete data fetching pipeline ✅

---

### Week 3: Integration
**Days 11-12:**
- [ ] Middleware orchestrator
- [ ] API route integration
- [ ] End-to-end testing

**Days 13-14:**
- [ ] Performance optimization
- [ ] Caching layer (optional)
- [ ] Monitoring/logging

**Day 15:**
- [ ] Final testing
- [ ] Bug fixes
- [ ] Documentation

**Deliverable:** Production-ready middleware ✅

---

### Week 4: Advanced Features (Optional)
**Days 16-17:**
- [ ] LLM-based entity extraction
- [ ] Semantic search integration
- [ ] Smart caching

**Days 18-19:**
- [ ] Historical data integration
- [ ] Advanced fit calculations
- [ ] Comparison enhancements

**Day 20:**
- [ ] Final polish
- [ ] Deploy to production
- [ ] Monitor performance

**Deliverable:** Enhanced middleware with advanced features ✅

---

## 🧪 Testing Strategy

### Unit Tests
```typescript
describe('entityExtractor', () => {
  test('extracts player names');
  test('extracts team names');
  test('detects comparison intent');
  test('handles misspellings');
});

describe('queryPlanner', () => {
  test('plans player queries');
  test('plans fit calculations');
  test('estimates complexity');
});

describe('dataFetcher', () => {
  test('fetches players in parallel');
  test('handles missing data');
  test('graceful degradation');
});
```

### Integration Tests
```typescript
describe('middleware', () => {
  test('full pipeline completes < 500ms');
  test('enriches player query');
  test('enriches fit analysis query');
  test('skips when no entities');
});
```

### Performance Tests
```typescript
test('entity extraction < 50ms');
test('data fetching < 300ms');
test('total middleware < 500ms');
```

---

## 🎯 Success Criteria

### Functional
- [ ] Extracts 95%+ of player mentions
- [ ] Extracts 95%+ of team mentions
- [ ] Handles misspellings (fuzzy match)
- [ ] Graceful degradation on errors

### Performance
- [ ] Entity extraction < 50ms
- [ ] Query planning < 10ms
- [ ] Data fetching < 300ms
- [ ] Formatting < 50ms
- [ ] **Total < 500ms**

### Quality
- [ ] 90%+ test coverage
- [ ] Zero crashes on errors
- [ ] Logging for debugging
- [ ] Monitoring metrics

---

## ⚠️ Risk Mitigation

### Risk 1: Slow Queries
**Mitigation:** Parallel execution, caching, complexity limits

### Risk 2: Entity Detection Failures
**Mitigation:** Fuzzy matching, confidence scores, manual override

### Risk 3: Database Overload
**Mitigation:** Rate limiting, query complexity caps, caching

### Risk 4: Stale Cache
**Mitigation:** Short TTL (5min), invalidation on updates

---

## 📦 Required Convex Queries

Add these to your Convex functions:

```typescript
// convex/players.ts
export const search = query({
  args: { query: v.string(), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("players")
      .withSearchIndex("search_name", (q) => q.search("name", args.query))
      .take(args.limit || 10);
  },
});

// convex/teams.ts
export const search = query({
  args: { query: v.string(), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("teams")
      .withSearchIndex("search_name", (q) => q.search("name", args.query))
      .take(args.limit || 10);
  },
});

// convex/profiles.ts
export const getByPlayerAndSeason = query({
  args: {
    playerId: v.id("players"),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("profiles")
      .withIndex("by_player_season", (q) =>
        q.eq("playerId", args.playerId).eq("seasonId", args.seasonId)
      )
      .first();
  },
});
```

---

**END OF DOCUMENT**

