/**
 * Vibe Scoring Functions
 * 
 * Computes vibe scores from player metrics and z-scores.
 */

import type { VibeTag, VibeScore, MetricProxy } from "./types";
import { VIBE_TAGS, ARCHETYPES } from "./lexicon";

/**
 * Compute a single vibe score for a player profile
 * 
 * Algorithm:
 * 1. For each metric proxy in the vibe tag:
 *    - Get the z-score for that metric
 *    - Invert if needed (e.g. lower avg_shot_distance is better)
 *    - Weight by proxy weight
 * 2. Combine weighted z-scores
 * 3. Normalize to 0-1 range using sigmoid
 */
export function computeVibeScore(
  tag: VibeTag,
  zScores: Record<string, number>
): VibeScore {
  let weightedSum = 0;
  let totalWeight = 0;
  let availableMetrics = 0;
  
  for (const proxy of tag.proxies) {
    const zScore = zScores[proxy.metric];
    
    if (zScore !== undefined && !isNaN(zScore)) {
      // Invert if necessary (e.g. lower is better)
      const adjustedScore = proxy.invert ? -zScore : zScore;
      
      weightedSum += adjustedScore * proxy.weight;
      totalWeight += proxy.weight;
      availableMetrics++;
    }
  }
  
  // Confidence based on data availability
  const confidence = availableMetrics / tag.proxies.length;
  
  // If no metrics available, return zero score with zero confidence
  if (totalWeight === 0 || availableMetrics === 0) {
    return {
      tagId: tag.id,
      score: 0.5, // Neutral/unknown
      confidence: 0,
    };
  }
  
  // Average the weighted z-scores
  const avgZScore = weightedSum / totalWeight;
  
  // Normalize z-score to 0-1 range using sigmoid
  // Z-scores typically range from -3 to +3
  // We'll map:
  //   z = -3 → 0.0 (very weak)
  //   z =  0 → 0.5 (average)
  //   z = +3 → 1.0 (exceptional)
  const normalized = sigmoid(avgZScore, 0.5); // steepness = 0.5
  
  return {
    tagId: tag.id,
    score: normalized,
    confidence,
  };
}

/**
 * Sigmoid function for normalizing z-scores to 0-1 range
 * 
 * @param x Input value (typically z-score from -3 to +3)
 * @param steepness Controls curve steepness (higher = steeper)
 */
function sigmoid(x: number, steepness: number = 0.5): number {
  return 1 / (1 + Math.exp(-steepness * x));
}

/**
 * Compute all vibe scores for a player profile
 */
export function computeAllVibeScores(
  zScores: Record<string, number>
): VibeScore[] {
  return VIBE_TAGS.map((tag) => computeVibeScore(tag, zScores));
}

/**
 * Compute archetype matches for a player
 * 
 * An archetype match is computed by:
 * 1. Check if all required vibes meet minimum thresholds
 * 2. Weight each vibe by archetype importance
 * 3. Return overall match score (0-1)
 */
export function computeArchetypeMatches(
  vibeScores: VibeScore[],
  playerPosition?: string
): Array<{ archetypeId: string; match: number }> {
  const vibeMap = new Map(vibeScores.map((v) => [v.tagId, v]));
  
  return ARCHETYPES
    .filter((arch) => {
      // Filter by position if provided
      if (playerPosition && !arch.positions.includes(playerPosition)) {
        return false;
      }
      return true;
    })
    .map((arch) => {
      let totalMatch = 0;
      let totalWeight = 0;
      let meetsAllMinimums = true;
      
      for (const req of arch.requiredVibes) {
        const vibeScore = vibeMap.get(req.tagId);
        
        if (!vibeScore || vibeScore.confidence < 0.5) {
          // Not enough data for this vibe
          meetsAllMinimums = false;
          continue;
        }
        
        // Check minimum threshold
        if (vibeScore.score < req.minScore) {
          meetsAllMinimums = false;
        }
        
        // Weighted contribution (even if below minimum)
        totalMatch += vibeScore.score * req.weight;
        totalWeight += req.weight;
      }
      
      // If doesn't meet minimums, apply penalty
      const matchScore = meetsAllMinimums
        ? totalMatch / totalWeight
        : (totalMatch / totalWeight) * 0.7; // 30% penalty
      
      return {
        archetypeId: arch.id,
        match: matchScore,
      };
    })
    .filter((match) => match.match > 0.3) // Only return reasonable matches
    .sort((a, b) => b.match - a.match); // Best matches first
}

/**
 * Compute a simple vibe vector from vibe scores
 * 
 * For now, this is just the vibe scores concatenated.
 * In the future, we could use PCA or autoencoders for dimensionality reduction.
 */
export function computeVibeVector(vibeScores: VibeScore[]): number[] {
  // Sort by tag ID for consistency
  const sorted = [...vibeScores].sort((a, b) => 
    a.tagId.localeCompare(b.tagId)
  );
  
  // For now, just use raw scores
  // Future: Apply PCA to reduce from ~20 dimensions to 16-24
  return sorted.map((v) => v.score);
}

/**
 * Find top vibe tags for a player (narrative generation)
 */
export function getTopVibeTags(
  vibeScores: VibeScore[],
  limit: number = 5
): VibeScore[] {
  return vibeScores
    .filter((v) => v.confidence > 0.5) // Only high-confidence scores
    .sort((a, b) => b.score - a.score) // Highest scores first
    .slice(0, limit);
}

/**
 * Compare two players' vibe profiles
 * Returns similarity score (0-1)
 */
export function compareVibeSimilarity(
  vector1: number[],
  vector2: number[]
): number {
  if (vector1.length !== vector2.length) {
    throw new Error("Vibe vectors must be same length");
  }
  
  // Cosine similarity
  let dotProduct = 0;
  let norm1 = 0;
  let norm2 = 0;
  
  for (let i = 0; i < vector1.length; i++) {
    dotProduct += vector1[i] * vector2[i];
    norm1 += vector1[i] * vector1[i];
    norm2 += vector2[i] * vector2[i];
  }
  
  if (norm1 === 0 || norm2 === 0) {
    return 0;
  }
  
  return dotProduct / (Math.sqrt(norm1) * Math.sqrt(norm2));
}

