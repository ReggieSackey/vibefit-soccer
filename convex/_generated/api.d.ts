/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";
import type * as admin_cleanupSeasonProfiles from "../admin/cleanupSeasonProfiles.js";
import type * as ai_narrative from "../ai/narrative.js";
import type * as ai_tools from "../ai/tools.js";
import type * as canvas from "../canvas.js";
import type * as canvases from "../canvases.js";
import type * as chatSessions from "../chatSessions.js";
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
import type * as fitness from "../fitness.js";
import type * as imports_fbref from "../imports/fbref.js";
import type * as imports_fbrefTeamMap from "../imports/fbrefTeamMap.js";
import type * as imports_playerNameMatcher from "../imports/playerNameMatcher.js";
import type * as imports_statsbomb from "../imports/statsbomb.js";
import type * as imports_teamNameMap from "../imports/teamNameMap.js";
import type * as imports_types from "../imports/types.js";
import type * as imports_utils from "../imports/utils.js";
import type * as managers from "../managers.js";
import type * as metrics from "../metrics.js";
import type * as players from "../players.js";
import type * as profiles from "../profiles.js";
import type * as seasons from "../seasons.js";
import type * as tactics from "../tactics.js";
import type * as teams from "../teams.js";
import type * as vibes_lexicon from "../vibes/lexicon.js";
import type * as vibes_scoring from "../vibes/scoring.js";
import type * as vibes_types from "../vibes/types.js";
import type * as vibes from "../vibes.js";

/**
 * A utility for referencing Convex functions in your app's API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
declare const fullApi: ApiFromModules<{
  "admin/cleanupSeasonProfiles": typeof admin_cleanupSeasonProfiles;
  "ai/narrative": typeof ai_narrative;
  "ai/tools": typeof ai_tools;
  canvas: typeof canvas;
  canvases: typeof canvases;
  chatSessions: typeof chatSessions;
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
  fitness: typeof fitness;
  "imports/fbref": typeof imports_fbref;
  "imports/fbrefTeamMap": typeof imports_fbrefTeamMap;
  "imports/playerNameMatcher": typeof imports_playerNameMatcher;
  "imports/statsbomb": typeof imports_statsbomb;
  "imports/teamNameMap": typeof imports_teamNameMap;
  "imports/types": typeof imports_types;
  "imports/utils": typeof imports_utils;
  managers: typeof managers;
  metrics: typeof metrics;
  players: typeof players;
  profiles: typeof profiles;
  seasons: typeof seasons;
  tactics: typeof tactics;
  teams: typeof teams;
  "vibes/lexicon": typeof vibes_lexicon;
  "vibes/scoring": typeof vibes_scoring;
  "vibes/types": typeof vibes_types;
  vibes: typeof vibes;
}>;
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;
