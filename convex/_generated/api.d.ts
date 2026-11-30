/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as admin_cleanupSeasonProfiles from "../admin/cleanupSeasonProfiles.js";
import type * as ai_narrative from "../ai/narrative.js";
import type * as ai_tools from "../ai/tools.js";
import type * as algo_ability from "../algo/ability.js";
import type * as algo_clubStyle from "../algo/clubStyle.js";
import type * as algo_fit from "../algo/fit.js";
import type * as algo_form from "../algo/form.js";
import type * as algo_physical from "../algo/physical.js";
import type * as algo_roles from "../algo/roles.js";
import type * as algo_selfTest from "../algo/selfTest.js";
import type * as algo_shape from "../algo/shape.js";
import type * as algo_stats from "../algo/stats.js";
import type * as algo_tendencies from "../algo/tendencies.js";
import type * as algo_types from "../algo/types.js";
import type * as canvas from "../canvas.js";
import type * as canvases from "../canvases.js";
import type * as chatSessions from "../chatSessions.js";
import type * as clubContext from "../clubContext.js";
import type * as crons from "../crons.js";
import type * as fit from "../fit.js";
import type * as fitness from "../fitness.js";
import type * as fitness_calculateGoalkeeperFit from "../fitness/calculateGoalkeeperFit.js";
import type * as fitness_calculateLineupFit from "../fitness/calculateLineupFit.js";
import type * as fitness_calculator from "../fitness/calculator.js";
import type * as fitness_enhancedSynergy from "../fitness/enhancedSynergy.js";
import type * as fitness_fitCalculatorPer90 from "../fitness/fitCalculatorPer90.js";
import type * as fitness_getFitData from "../fitness/getFitData.js";
import type * as fitness_goalkeeperFit from "../fitness/goalkeeperFit.js";
import type * as fitness_intelligentWeights from "../fitness/intelligentWeights.js";
import type * as fitness_lowMinutesHandler from "../fitness/lowMinutesHandler.js";
import type * as fitness_normalization from "../fitness/normalization.js";
import type * as fitness_richFitCalculator from "../fitness/richFitCalculator.js";
import type * as fitness_richLineupFit from "../fitness/richLineupFit.js";
import type * as fitness_roleWeightsPer90 from "../fitness/roleWeightsPer90.js";
import type * as fitness_roles from "../fitness/roles.js";
import type * as fitness_statMapper from "../fitness/statMapper.js";
import type * as fitness_types from "../fitness/types.js";
import type * as imports_fbref from "../imports/fbref.js";
import type * as imports_fbrefTeamMap from "../imports/fbrefTeamMap.js";
import type * as imports_playerNameMatcher from "../imports/playerNameMatcher.js";
import type * as imports_statsbomb from "../imports/statsbomb.js";
import type * as imports_teamNameMap from "../imports/teamNameMap.js";
import type * as imports_types from "../imports/types.js";
import type * as imports_utils from "../imports/utils.js";
import type * as ingest_fbrefFetch from "../ingest/fbrefFetch.js";
import type * as ingest_fbrefScrape from "../ingest/fbrefScrape.js";
import type * as ingest_jobs from "../ingest/jobs.js";
import type * as ingest_markstats from "../ingest/markstats.js";
import type * as ingest_matchweekSync from "../ingest/matchweekSync.js";
import type * as ingest_queue from "../ingest/queue.js";
import type * as ingest_rateLimits from "../ingest/rateLimits.js";
import type * as ingest_repairProvenance from "../ingest/repairProvenance.js";
import type * as ingest_seedSquadSnapshot from "../ingest/seedSquadSnapshot.js";
import type * as ingest_worker from "../ingest/worker.js";
import type * as lab_fixtures from "../lab/fixtures.js";
import type * as lab_form from "../lab/form.js";
import type * as lab_goldenChecks from "../lab/goldenChecks.js";
import type * as lab_matchLogRows from "../lab/matchLogRows.js";
import type * as lab_math from "../lab/math.js";
import type * as lib_canonicalStats from "../lib/canonicalStats.js";
import type * as lib_markstats from "../lib/markstats.js";
import type * as lib_markstatsSync from "../lib/markstatsSync.js";
import type * as managers from "../managers.js";
import type * as metrics from "../metrics.js";
import type * as playerMatchLogs from "../playerMatchLogs.js";
import type * as playerModels from "../playerModels.js";
import type * as playerSeasonStats from "../playerSeasonStats.js";
import type * as players from "../players.js";
import type * as profiles from "../profiles.js";
import type * as seasons from "../seasons.js";
import type * as systems from "../systems.js";
import type * as tactics from "../tactics.js";
import type * as teamSeasonStyles from "../teamSeasonStyles.js";
import type * as teams from "../teams.js";
import type * as vibes from "../vibes.js";
import type * as vibes_lexicon from "../vibes/lexicon.js";
import type * as vibes_scoring from "../vibes/scoring.js";
import type * as vibes_types from "../vibes/types.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  "admin/cleanupSeasonProfiles": typeof admin_cleanupSeasonProfiles;
  "ai/narrative": typeof ai_narrative;
  "ai/tools": typeof ai_tools;
  "algo/ability": typeof algo_ability;
  "algo/clubStyle": typeof algo_clubStyle;
  "algo/fit": typeof algo_fit;
  "algo/form": typeof algo_form;
  "algo/physical": typeof algo_physical;
  "algo/roles": typeof algo_roles;
  "algo/selfTest": typeof algo_selfTest;
  "algo/shape": typeof algo_shape;
  "algo/stats": typeof algo_stats;
  "algo/tendencies": typeof algo_tendencies;
  "algo/types": typeof algo_types;
  canvas: typeof canvas;
  canvases: typeof canvases;
  chatSessions: typeof chatSessions;
  clubContext: typeof clubContext;
  crons: typeof crons;
  fit: typeof fit;
  fitness: typeof fitness;
  "fitness/calculateGoalkeeperFit": typeof fitness_calculateGoalkeeperFit;
  "fitness/calculateLineupFit": typeof fitness_calculateLineupFit;
  "fitness/calculator": typeof fitness_calculator;
  "fitness/enhancedSynergy": typeof fitness_enhancedSynergy;
  "fitness/fitCalculatorPer90": typeof fitness_fitCalculatorPer90;
  "fitness/getFitData": typeof fitness_getFitData;
  "fitness/goalkeeperFit": typeof fitness_goalkeeperFit;
  "fitness/intelligentWeights": typeof fitness_intelligentWeights;
  "fitness/lowMinutesHandler": typeof fitness_lowMinutesHandler;
  "fitness/normalization": typeof fitness_normalization;
  "fitness/richFitCalculator": typeof fitness_richFitCalculator;
  "fitness/richLineupFit": typeof fitness_richLineupFit;
  "fitness/roleWeightsPer90": typeof fitness_roleWeightsPer90;
  "fitness/roles": typeof fitness_roles;
  "fitness/statMapper": typeof fitness_statMapper;
  "fitness/types": typeof fitness_types;
  "imports/fbref": typeof imports_fbref;
  "imports/fbrefTeamMap": typeof imports_fbrefTeamMap;
  "imports/playerNameMatcher": typeof imports_playerNameMatcher;
  "imports/statsbomb": typeof imports_statsbomb;
  "imports/teamNameMap": typeof imports_teamNameMap;
  "imports/types": typeof imports_types;
  "imports/utils": typeof imports_utils;
  "ingest/fbrefFetch": typeof ingest_fbrefFetch;
  "ingest/fbrefScrape": typeof ingest_fbrefScrape;
  "ingest/jobs": typeof ingest_jobs;
  "ingest/markstats": typeof ingest_markstats;
  "ingest/matchweekSync": typeof ingest_matchweekSync;
  "ingest/queue": typeof ingest_queue;
  "ingest/rateLimits": typeof ingest_rateLimits;
  "ingest/repairProvenance": typeof ingest_repairProvenance;
  "ingest/seedSquadSnapshot": typeof ingest_seedSquadSnapshot;
  "ingest/worker": typeof ingest_worker;
  "lab/fixtures": typeof lab_fixtures;
  "lab/form": typeof lab_form;
  "lab/goldenChecks": typeof lab_goldenChecks;
  "lab/matchLogRows": typeof lab_matchLogRows;
  "lab/math": typeof lab_math;
  "lib/canonicalStats": typeof lib_canonicalStats;
  "lib/markstats": typeof lib_markstats;
  "lib/markstatsSync": typeof lib_markstatsSync;
  managers: typeof managers;
  metrics: typeof metrics;
  playerMatchLogs: typeof playerMatchLogs;
  playerModels: typeof playerModels;
  playerSeasonStats: typeof playerSeasonStats;
  players: typeof players;
  profiles: typeof profiles;
  seasons: typeof seasons;
  systems: typeof systems;
  tactics: typeof tactics;
  teamSeasonStyles: typeof teamSeasonStyles;
  teams: typeof teams;
  vibes: typeof vibes;
  "vibes/lexicon": typeof vibes_lexicon;
  "vibes/scoring": typeof vibes_scoring;
  "vibes/types": typeof vibes_types;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
