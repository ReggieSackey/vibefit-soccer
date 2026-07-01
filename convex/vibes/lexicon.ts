/**
 * Vibe Tag Lexicon
 * 
 * Comprehensive library of vibe tags that map descriptive football terms
 * to statistical metrics. Based on the architecture document.
 */

import type { VibeTag, Archetype } from "./types";

/**
 * Core vibe tags
 * 
 * Each tag maps natural language descriptions to weighted metric combinations.
 * Weights should sum to ~1.0 per tag.
 */
export const VIBE_TAGS: VibeTag[] = [
  // ============================================
  // AERIAL
  // ============================================
  {
    id: "good_in_air",
    name: "Good in the Air",
    description: "Strong aerial presence, wins headers consistently",
    synonyms: ["aerial beacon", "strong header", "dominant aerially", "aerial threat"],
    category: "aerial",
    proxies: [
      { metric: "aerial_duels_won_p90", weight: 0.35 },
      { metric: "aerial_duel_win_pct", weight: 0.35 },
      { metric: "headed_shots_p90", weight: 0.15 },
      { metric: "headed_xg_p90", weight: 0.15 },
    ],
  },
  
  // ============================================
  // PHYSICAL
  // ============================================
  {
    id: "pacy",
    name: "Pacy",
    description: "Explosive speed, beats defenders with pace",
    synonyms: ["quick", "fast", "rapid", "runner in behind", "speedster"],
    category: "physical",
    proxies: [
      { metric: "sprints_p90", weight: 0.30 },
      { metric: "progressive_carry_distance_p90", weight: 0.20 },
      { metric: "carries_into_final_third_p90", weight: 0.20 },
      { metric: "receptions_in_behind_p90", weight: 0.20 },
      { metric: "successful_dribbles_p90", weight: 0.10 },
    ],
  },
  
  {
    id: "physical_presence",
    name: "Physical Presence",
    description: "Strong and imposing, wins physical battles",
    synonyms: ["strong", "powerful", "tank", "bulldozer"],
    category: "physical",
    proxies: [
      { metric: "duels_won_p90", weight: 0.30 },
      { metric: "duel_win_pct", weight: 0.30 },
      { metric: "fouls_won_p90", weight: 0.20 },
      { metric: "aerial_duels_won_p90", weight: 0.20 },
    ],
  },
  
  {
    id: "high_work_rate",
    name: "High Work Rate",
    description: "Tireless, covers ground constantly",
    synonyms: ["engine", "box-to-box", "tireless", "workhorse"],
    category: "physical",
    proxies: [
      { metric: "pressures_p90", weight: 0.25 },
      { metric: "distance_covered_p90", weight: 0.25 },
      { metric: "sprints_p90", weight: 0.20 },
      { metric: "tackles_p90", weight: 0.15 },
      { metric: "interceptions_p90", weight: 0.15 },
    ],
  },
  
  // ============================================
  // ATTACKING
  // ============================================
  {
    id: "ruthless_finisher",
    name: "Ruthless Finisher",
    description: "Clinical in front of goal, converts chances efficiently",
    synonyms: ["clinical finisher", "poacher", "box predator", "lethal"],
    category: "attacking",
    proxies: [
      { metric: "npxg_per_shot", weight: 0.25 },
      { metric: "shots_on_target_pct", weight: 0.20 },
      { metric: "goals_minus_npxg_p90", weight: 0.20 }, // Overperformance
      { metric: "touches_in_box_p90", weight: 0.15 },
      { metric: "avg_shot_distance_m", weight: 0.10, invert: true }, // Closer is better
      { metric: "goals_p90", weight: 0.10 },
    ],
  },
  
  {
    id: "chance_creator",
    name: "Chance Creator",
    description: "Creates opportunities for teammates through passing",
    synonyms: ["playmaker", "creative", "assist machine", "key passer"],
    category: "attacking",
    proxies: [
      { metric: "xg_assisted_p90", weight: 0.30 },
      { metric: "assists_p90", weight: 0.25 },
      { metric: "key_passes_p90", weight: 0.20 },
      { metric: "passes_into_box_p90", weight: 0.15 },
      { metric: "through_balls_p90", weight: 0.10 },
    ],
  },
  
  {
    id: "dribbler",
    name: "Dribbler",
    description: "Beats defenders one-on-one, carries ball forward",
    synonyms: ["tricky", "skillful", "beats his man", "ball carrier"],
    category: "attacking",
    proxies: [
      { metric: "successful_dribbles_p90", weight: 0.35 },
      { metric: "dribble_success_pct", weight: 0.25 },
      { metric: "progressive_carries_p90", weight: 0.20 },
      { metric: "carries_into_box_p90", weight: 0.20 },
    ],
  },
  
  // ============================================
  // TECHNICAL
  // ============================================
  {
    id: "press_resistant",
    name: "Press Resistant",
    description: "Calm under pressure, retains possession in tight spaces",
    synonyms: ["press-resistant", "press resistant", "composure", "press-breaker"],
    category: "technical",
    proxies: [
      { metric: "pressured_pass_completion_pct", weight: 0.30 },
      { metric: "dribbles_under_pressure_success_pct", weight: 0.25 },
      { metric: "turnovers_p90", weight: 0.20, invert: true },
      { metric: "fouls_drawn_p90", weight: 0.15 },
      { metric: "progressive_pass_completion_pct", weight: 0.10 },
    ],
  },
  
  {
    id: "progressive_passer",
    name: "Progressive Passer",
    description: "Moves ball forward vertically through passing",
    synonyms: ["progressive", "line-breaking", "vertical passer"],
    category: "technical",
    proxies: [
      { metric: "progressive_passes_p90", weight: 0.35 },
      { metric: "progressive_pass_distance_p90", weight: 0.25 },
      { metric: "passes_into_final_third_p90", weight: 0.20 },
      { metric: "pass_completion_pct", weight: 0.20 },
    ],
  },
  
  {
    id: "ball_retention",
    name: "Ball Retention",
    description: "Rarely loses possession, safe with the ball",
    synonyms: ["safe passer", "possession player", "rarely loses ball"],
    category: "possession",
    proxies: [
      { metric: "pass_completion_pct", weight: 0.35 },
      { metric: "turnovers_p90", weight: 0.30, invert: true },
      { metric: "dispossessed_p90", weight: 0.20, invert: true },
      { metric: "touches_p90", weight: 0.15 },
    ],
  },
  
  // ============================================
  // DEFENSIVE
  // ============================================
  {
    id: "aggressive_presser",
    name: "Aggressive Presser",
    description: "Hunts the ball, high pressing intensity",
    synonyms: ["presser", "hunter", "chaotic presser", "high press"],
    category: "defensive",
    proxies: [
      { metric: "pressures_p90", weight: 0.35 },
      { metric: "successful_pressures_p90", weight: 0.30 },
      { metric: "pressure_success_pct", weight: 0.20 },
      { metric: "tackles_in_attacking_third_p90", weight: 0.15 },
    ],
  },
  
  {
    id: "ball_winner",
    name: "Ball Winner",
    description: "Wins the ball back through tackles and interceptions",
    synonyms: ["tackler", "destroyer", "ball-winner", "defensive"],
    category: "defensive",
    proxies: [
      { metric: "tackles_p90", weight: 0.30 },
      { metric: "tackle_success_pct", weight: 0.25 },
      { metric: "interceptions_p90", weight: 0.25 },
      { metric: "ball_recoveries_p90", weight: 0.20 },
    ],
  },
  
  {
    id: "defensive_awareness",
    name: "Defensive Awareness",
    description: "Reads the game well, positions defensively",
    synonyms: ["intelligent defender", "reader of the game", "anticipates danger"],
    category: "mental",
    proxies: [
      { metric: "interceptions_p90", weight: 0.35 },
      { metric: "clearances_p90", weight: 0.25 },
      { metric: "blocks_p90", weight: 0.20 },
      { metric: "ball_recoveries_p90", weight: 0.20 },
    ],
  },
  
  // ============================================
  // MENTAL
  // ============================================
  {
    id: "risk_taker",
    name: "Risk Taker",
    description: "Attempts ambitious plays, high risk/reward style",
    synonyms: ["adventurous", "ambitious", "direct"],
    category: "mental",
    proxies: [
      { metric: "through_balls_p90", weight: 0.25 },
      { metric: "long_passes_attempted_p90", weight: 0.20 },
      { metric: "dribbles_attempted_p90", weight: 0.20 },
      { metric: "shots_from_distance_p90", weight: 0.20 },
      { metric: "turnovers_p90", weight: 0.15 }, // Not inverted - high attempts mean higher turnovers
    ],
  },
];

/**
 * Player archetypes
 * 
 * Combinations of vibe tags that define playing styles.
 * Used for narrative generation and role matching.
 */
export const ARCHETYPES: Archetype[] = [
  {
    id: "poacher",
    name: "Poacher",
    description: "Penalty box predator, lives for goals",
    positions: ["CF", "ST"],
    requiredVibes: [
      { tagId: "ruthless_finisher", minScore: 0.65, weight: 0.50 },
      { tagId: "good_in_air", minScore: 0.40, weight: 0.25 },
      { tagId: "dribbler", minScore: 0.30, weight: 0.25 },
    ],
  },
  
  {
    id: "target_man",
    name: "Target Man",
    description: "Physical focal point, wins aerial battles",
    positions: ["CF", "ST"],
    requiredVibes: [
      { tagId: "good_in_air", minScore: 0.70, weight: 0.40 },
      { tagId: "physical_presence", minScore: 0.60, weight: 0.35 },
      { tagId: "ball_retention", minScore: 0.50, weight: 0.25 },
    ],
  },
  
  {
    id: "false_nine",
    name: "False 9",
    description: "Drops deep to create, links play",
    positions: ["CF", "ST", "CAM"],
    requiredVibes: [
      { tagId: "chance_creator", minScore: 0.65, weight: 0.40 },
      { tagId: "press_resistant", minScore: 0.60, weight: 0.30 },
      { tagId: "progressive_passer", minScore: 0.55, weight: 0.30 },
    ],
  },
  
  {
    id: "box_to_box",
    name: "Box-to-Box Midfielder",
    description: "Complete midfielder, contributes everywhere",
    positions: ["CM", "CDM", "CAM"],
    requiredVibes: [
      { tagId: "high_work_rate", minScore: 0.70, weight: 0.35 },
      { tagId: "progressive_passer", minScore: 0.55, weight: 0.30 },
      { tagId: "ball_winner", minScore: 0.50, weight: 0.20 },
      { tagId: "chance_creator", minScore: 0.45, weight: 0.15 },
    ],
  },
  
  {
    id: "deep_lying_playmaker",
    name: "Deep-Lying Playmaker",
    description: "Dictates tempo from deep, metronome passer",
    positions: ["CDM", "CM"],
    requiredVibes: [
      { tagId: "progressive_passer", minScore: 0.70, weight: 0.40 },
      { tagId: "ball_retention", minScore: 0.65, weight: 0.30 },
      { tagId: "press_resistant", minScore: 0.60, weight: 0.30 },
    ],
  },
  
  {
    id: "ball_winning_midfielder",
    name: "Ball-Winning Midfielder",
    description: "Defensive destroyer, breaks up play",
    positions: ["CDM", "CM"],
    requiredVibes: [
      { tagId: "ball_winner", minScore: 0.70, weight: 0.40 },
      { tagId: "defensive_awareness", minScore: 0.60, weight: 0.30 },
      { tagId: "aggressive_presser", minScore: 0.55, weight: 0.30 },
    ],
  },
  
  {
    id: "inside_forward",
    name: "Inside Forward",
    description: "Cuts inside from wing, goal threat",
    positions: ["LW", "RW", "LM", "RM"],
    requiredVibes: [
      { tagId: "ruthless_finisher", minScore: 0.60, weight: 0.35 },
      { tagId: "dribbler", minScore: 0.65, weight: 0.35 },
      { tagId: "pacy", minScore: 0.60, weight: 0.30 },
    ],
  },
  
  {
    id: "traditional_winger",
    name: "Traditional Winger",
    description: "Hugs touchline, delivers crosses",
    positions: ["LW", "RW", "LM", "RM"],
    requiredVibes: [
      { tagId: "pacy", minScore: 0.65, weight: 0.35 },
      { tagId: "dribbler", minScore: 0.60, weight: 0.30 },
      { tagId: "chance_creator", minScore: 0.55, weight: 0.35 },
    ],
  },
];

/**
 * Get vibe tag by ID
 */
export function getVibeTag(id: string): VibeTag | undefined {
  return VIBE_TAGS.find((tag) => tag.id === id);
}

/**
 * Get archetype by ID
 */
export function getArchetype(id: string): Archetype | undefined {
  return ARCHETYPES.find((arch) => arch.id === id);
}

/**
 * Find vibe tags by synonym match
 * Used for parsing natural language queries
 */
export function findVibeTagsBySynonym(query: string): VibeTag[] {
  const lowerQuery = query.toLowerCase();
  
  return VIBE_TAGS.filter((tag) => {
    // Check if query matches tag name
    if (tag.name.toLowerCase().includes(lowerQuery)) {
      return true;
    }
    
    // Check synonyms
    return tag.synonyms.some((syn) => 
      lowerQuery.includes(syn.toLowerCase()) || 
      syn.toLowerCase().includes(lowerQuery)
    );
  });
}

/**
 * Get all vibe tags by category
 */
export function getVibeTagsByCategory(category: string): VibeTag[] {
  return VIBE_TAGS.filter((tag) => tag.category === category);
}

