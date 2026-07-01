/**
 * StatsBomb Open Data Import Actions
 * 
 * Imports event-level data and computes advanced metrics.
 * Data source: StatsBomb Open Data on GitHub
 * 
 * Docs: https://github.com/statsbomb/open-data
 */

import { action } from "../_generated/server";
import { v } from "convex/values";
import { api } from "../_generated/api";
import type { ImportResult, ExternalMetrics } from "./types";
import { computePer90, retryWithBackoff } from "./utils";

// StatsBomb Open Data GitHub URLs
const STATSBOMB_BASE_URL = "https://raw.githubusercontent.com/statsbomb/open-data/master/data";
const SOURCE_NAME = "statsbomb";

/**
 * Fetch JSON from StatsBomb GitHub
 */
async function fetchStatsBomb(path: string): Promise<any> {
  return retryWithBackoff(async () => {
    const response = await fetch(`${STATSBOMB_BASE_URL}${path}`);
    if (!response.ok) {
      throw new Error(`Failed to fetch ${path}: ${response.statusText}`);
    }
    return await response.json();
  });
}

/**
 * Compute metrics from StatsBomb event data
 */
function computeMetricsFromEvents(
  events: any[],
  playerId: number
): Partial<ExternalMetrics> {
  const playerEvents = events.filter((e) => e.player?.id === playerId);
  
  if (playerEvents.length === 0) {
    return {};
  }
  
  // Initialize counters
  let goals = 0;
  let assists = 0;
  let shots = 0;
  let shotsOnTarget = 0;
  let passes = 0;
  let passesCompleted = 0;
  let progressivePasses = 0;
  let progressiveCarries = 0;
  let pressures = 0;
  let successfulPressures = 0;
  let tackles = 0;
  let interceptions = 0;
  let aerialDuels = 0;
  let aerialDuelsWon = 0;
  let touches = 0;
  let touchesInBox = 0;
  let npxG = 0;
  let xGAssisted = 0;
  
  // Process events
  for (const event of playerEvents) {
    touches++;
    
    // Shots
    if (event.type.name === "Shot") {
      shots++;
      if (event.shot?.outcome?.name === "Goal") {
        goals++;
      }
      if (event.shot?.statsbomb_xg) {
        // Only count non-penalty xG
        if (event.shot.type?.name !== "Penalty") {
          npxG += event.shot.statsbomb_xg;
        }
      }
      if (["Saved", "Goal"].includes(event.shot?.outcome?.name)) {
        shotsOnTarget++;
      }
      
      // Check if in box (coordinates < 102 from goal, within 18 yards)
      if (event.location && event.location[0] > 102) {
        touchesInBox++;
      }
    }
    
    // Passes
    if (event.type.name === "Pass") {
      passes++;
      if (event.pass?.outcome?.name === undefined) {
        // No outcome means successful pass
        passesCompleted++;
      }
      if (event.pass?.shot_assist) {
        assists++;
        if (event.pass.shot_assist_xg) {
          xGAssisted += event.pass.shot_assist_xg;
        }
      }
      if (event.pass?.goal_assist) {
        assists++;
      }
      
      // Progressive pass: advances ball >= 10 yards towards goal
      if (event.location && event.pass?.end_location) {
        const startX = event.location[0];
        const endX = event.pass.end_location[0];
        if (endX - startX >= 10) {
          progressivePasses++;
        }
      }
    }
    
    // Carries
    if (event.type.name === "Carry") {
      if (event.location && event.carry?.end_location) {
        const startX = event.location[0];
        const endX = event.carry.end_location[0];
        // Progressive carry: advances >= 5 yards towards goal
        if (endX - startX >= 5) {
          progressiveCarries++;
        }
      }
    }
    
    // Pressures
    if (event.type.name === "Pressure") {
      pressures++;
      // Count as successful if next event is a turnover
      // (simplified - would need more sophisticated analysis)
      const nextEvent = events[events.indexOf(event) + 1];
      if (nextEvent && nextEvent.team?.id !== event.team?.id) {
        successfulPressures++;
      }
    }
    
    // Tackles
    if (event.type.name === "Duel" && event.duel?.type?.name === "Tackle") {
      tackles++;
    }
    
    // Aerials
    if (event.type.name === "Duel" && event.duel?.type?.name === "Aerial Lost") {
      aerialDuels++;
    }
    if (event.type.name === "Aerial Won") {
      aerialDuels++;
      aerialDuelsWon++;
    }
    
    // Interceptions
    if (event.type.name === "Interception") {
      interceptions++;
    }
  }
  
  return {
    goals,
    assists,
    shots,
    shotsOnTarget,
    passes,
    passesCompleted,
    progressivePasses,
    progressiveCarries,
    pressures,
    successfulPressures,
    tackles,
    interceptions,
    aerialDuels,
    aerialDuelsWon,
    touches,
    touchesInBox,
    npxG,
    xGAssisted,
  };
}

/**
 * Import a full season from StatsBomb
 * 
 * Example: importSeason({ competitionId: 11, seasonId: 90 })
 */
export const importSeason = action({
  args: {
    competitionId: v.number(), // e.g. 11 for La Liga
    seasonId: v.number(), // e.g. 90 for 2020/2021
    overwrite: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<ImportResult> => {
    const result: ImportResult = {
      success: false,
      imported: 0,
      updated: 0,
      skipped: 0,
      errors: [],
    };
    
    try {
      // 1. Fetch competition info
      const competitions = await fetchStatsBomb("/competitions.json");
      const competition = competitions.find(
        (c: any) => c.competition_id === args.competitionId
      );
      
      if (!competition) {
        throw new Error(`Competition ${args.competitionId} not found`);
      }
      
      // 2. Create or get season
      const seasonId = await ctx.runMutation(api.seasons.upsertByYearComp, {
        year: competition.season_name,
        comp: competition.competition_name,
      });
      
      // 3. Fetch matches for this season
      const matches = await fetchStatsBomb(
        `/matches/${args.competitionId}/${args.seasonId}.json`
      );
      
      console.log(`Found ${matches.length} matches`);
      
      // 4. Track player stats across all matches
      const playerStats = new Map<number, {
        name: string;
        position: string;
        minutes: number;
        appearances: number;
        metrics: Partial<ExternalMetrics>;
      }>();
      
      // 5. Process each match
      for (const match of matches) {
        try {
          console.log(`Processing match ${match.match_id}...`);
          
          // Fetch lineup to get minutes played
          const lineups = await fetchStatsBomb(`/lineups/${match.match_id}.json`);
          
          // Fetch events
          const events = await fetchStatsBomb(`/events/${match.match_id}.json`);
          
          // Process lineups
          for (const lineup of lineups) {
            for (const player of lineup.lineup) {
              const playerId = player.player_id;
              
              if (!playerStats.has(playerId)) {
                playerStats.set(playerId, {
                  name: player.player_name,
                  position: player.positions?.[0]?.position || "Unknown",
                  minutes: 0,
                  appearances: 0,
                  metrics: {},
                });
              }
              
              const stats = playerStats.get(playerId)!;
              
              // Add minutes (could be extracted from events, default to 90 if started)
              // This is simplified - real implementation would track substitutions
              if (player.positions?.[0]?.from === "00:00") {
                stats.minutes += 90;
              } else {
                stats.minutes += 30; // Estimate for substitutes
              }
              stats.appearances += 1;
              
              // Compute metrics from events
              const matchMetrics = computeMetricsFromEvents(events, playerId);
              
              // Aggregate metrics
              for (const [key, value] of Object.entries(matchMetrics)) {
                if (typeof value === "number") {
                  const currentValue = (stats.metrics as any)[key] || 0;
                  (stats.metrics as any)[key] = currentValue + value;
                }
              }
            }
          }
          
          // Small delay between matches (be nice to GitHub)
          await new Promise((resolve) => setTimeout(resolve, 100));
          
        } catch (error) {
          result.errors.push({
            item: `Match ${match.match_id}`,
            error: (error as Error).message,
          });
        }
      }
      
      // 6. Create profiles for all players
      console.log(`Creating profiles for ${playerStats.size} players...`);
      
      for (const [playerId, stats] of playerStats.entries()) {
        try {
          // First, ensure player exists
          let dbPlayerId = await ctx.runMutation(api.players.upsertByExternalId, {
            source: SOURCE_NAME,
            externalId: playerId.toString(),
            name: stats.name,
            foot: "R", // Unknown from StatsBomb
            positions: [stats.position],
          });
          
          // Compute per90 metrics
          const per90Metrics = computePer90({
            playerId: playerId.toString(),
            seasonId: args.seasonId.toString(),
            minutes: stats.minutes,
            appearances: stats.appearances,
            goals: (stats.metrics.goals as number) || 0,
            assists: (stats.metrics.assists as number) || 0,
            ...stats.metrics,
          } as ExternalMetrics);
          
          // Create or update profile
          await ctx.runMutation(api.profiles.upsertByPlayerSeason, {
            playerId: dbPlayerId,
            seasonId: seasonId,
            metrics: {
              totals: {
                minutes: stats.minutes,
                appearances: stats.appearances,
                goals: (stats.metrics.goals as number) || 0,
                assists: (stats.metrics.assists as number) || 0,
                additional: stats.metrics,
              },
              per90: per90Metrics,
            },
          });
          
          result.imported++;
        } catch (error) {
          result.errors.push({
            item: stats.name,
            error: (error as Error).message,
          });
        }
      }
      
      result.success = result.errors.length < playerStats.size * 0.1; // Allow 10% error rate
      return result;
      
    } catch (error) {
      result.errors.push({
        item: "Season import",
        error: (error as Error).message,
      });
      return result;
    }
  },
});

/**
 * List available StatsBomb competitions
 */
export const listCompetitions = action({
  args: {},
  handler: async () => {
    const competitions = await fetchStatsBomb("/competitions.json");
    return competitions.map((comp: any) => ({
      competitionId: comp.competition_id,
      seasonId: comp.season_id,
      competitionName: comp.competition_name,
      seasonName: comp.season_name,
      countryName: comp.country_name,
    }));
  },
});

