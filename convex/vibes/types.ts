/**
 * Vibe System Types
 * 
 * Core types for the vibe tag and archetype system.
 */

/**
 * A metric proxy maps a database metric to a vibe tag
 * with a weight indicating importance
 */
export interface MetricProxy {
  metric: string; // e.g. "aerial_duels_won_p90"
  weight: number; // 0.0-1.0, how important this metric is
  invert?: boolean; // If true, lower is better (e.g. avg_shot_distance)
}

/**
 * A vibe tag represents a playing style attribute
 * Examples: "good in the air", "pacy", "press resistant"
 */
export interface VibeTag {
  id: string; // Unique identifier (e.g. "good_in_air")
  name: string; // Display name
  description: string; // Human-readable explanation
  synonyms: string[]; // Alternative terms for AI parsing
  category: VibeCategory; // Grouping for organization
  proxies: MetricProxy[]; // Metrics that indicate this vibe
}

/**
 * Categories for organizing vibe tags
 */
export type VibeCategory =
  | "physical" // Pace, strength, stamina
  | "technical" // Passing, dribbling, first touch
  | "mental" // Positioning, awareness, decision making
  | "attacking" // Finishing, chance creation
  | "defensive" // Tackling, pressing, positioning
  | "aerial" // Heading, aerial duels
  | "possession"; // Press resistance, ball retention

/**
 * Computed vibe score for a player
 * Range: 0.0 (weak) to 1.0 (exceptional)
 */
export interface VibeScore {
  tagId: string;
  score: number; // 0.0-1.0, derived from z-scores
  confidence: number; // 0.0-1.0, based on data availability
}

/**
 * An archetype is a combination of vibe tags
 * Examples: "Poacher", "Target Man", "False 9"
 */
export interface Archetype {
  id: string;
  name: string;
  description: string;
  positions: string[]; // Relevant positions
  requiredVibes: {
    tagId: string;
    minScore: number; // Minimum score required
    weight: number; // Importance in archetype
  }[];
}

/**
 * Player vibe profile - stored in profile.vibe
 */
export interface VibeProfile {
  vector: number[]; // 16-24D reduced dimensional vector
  vibeScores: VibeScore[]; // Individual vibe tag scores
  archetypes: {
    archetypeId: string;
    match: number; // 0.0-1.0, how well player fits
  }[];
  computedAt: number; // Timestamp
}

/**
 * Vibe query result for AI prompts
 */
export interface VibeQueryResult {
  matchedTags: string[]; // Tags found in query
  players: {
    playerId: string;
    name: string;
    vibeScores: VibeScore[];
    overallMatch: number; // 0.0-1.0
  }[];
}

