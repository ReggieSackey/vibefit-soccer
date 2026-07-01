"use client";

import { useMemo } from "react";
import { Id, Doc } from "@/convex/_generated/dataModel";
import { PlayerAssignment } from "./useCanvasState";

/**
 * Serializable context sent with each message
 * DESIGN RULE: Only data AI needs, not entire objects
 */
export interface ChatContext {
  // Immutable identifiers
  clubId: Id<"teams">;
  seasonId: Id<"seasons">;
  tacticId: Id<"tactics">;
  
  // Metadata (changes rarely)
  club: {
    name: string;
    league: string;
    manager?: string;
  };
  
  season: {
    year: string;
    comp: string;
  };
  
  tactic: {
    name: string;
    formation: string;
    roles: Array<{
      id: string;
      position: string;
      label: string;
    }>;
  };
  
  // Dynamic canvas state (changes frequently)
  canvas: {
    assignments: Array<{
      roleId: string;
      playerId: Id<"players">;
      playerName: string;
      position: string;
      fitScore: number;
    }>;
    totalRoles: number;
    filledRoles: number;
    teamFitScore: number | null;
  };
  
  // Squad context
  squad: {
    totalPlayers: number;
    assignedPlayers: number;
    benchPlayers: number;
  };
  
  // Active view context (default to tactical view)
  activeView: {
    type: string;
    title: string;
    data?: {
      playerIds?: Id<"players">[];
      roleId?: string;
      [key: string]: any;
    };
  };
  
  // Timestamp for debugging
  contextTimestamp: number;
}

interface UseContextProviderProps {
  clubData: Doc<"teams"> | null | undefined;
  seasonData: Doc<"seasons"> | null | undefined;
  tacticData: Doc<"tactics"> | null | undefined;
  canvasState: {
    assignments: PlayerAssignment[];
    squad: Array<Doc<"profiles"> & { player: Doc<"players"> | null }> | null | undefined;
    startingXI: Array<Doc<"profiles"> & { player: Doc<"players"> | null }> | null | undefined;
    bench: Array<Doc<"profiles"> & { player: Doc<"players"> | null }> | null | undefined;
  };
  viewState?: {
    activeView: {
      id: string;
      type: string;
      title: string;
      data?: any;
    };
  };
  teamFitScore: number | null;
}

export function useContextProvider({
  clubData,
  seasonData,
  tacticData,
  canvasState,
  viewState,
  teamFitScore,
}: UseContextProviderProps) {
  /**
   * Compute context from live state
   * useMemo prevents unnecessary recomputation
   */
  const context: ChatContext | null = useMemo(() => {
    // Guard: require minimum data
    if (!clubData || !seasonData || !tacticData) {
      console.warn("Context provider: Missing required data");
      return null;
    }

    // Default view state if not provided
    const defaultView = {
      id: "tactical",
      type: "tactical",
      title: "Tactical Canvas",
      data: {},
    };
    const activeViewState = viewState?.activeView || defaultView;

    const ctx: ChatContext = {
      // IDs
      clubId: clubData._id,
      seasonId: seasonData._id,
      tacticId: tacticData._id,

      // Metadata
      club: {
        name: clubData.name,
        league: clubData.league,
        manager: clubData.managerId || undefined,
      },

      season: {
        year: seasonData.year,
        comp: seasonData.comp,
      },

      tactic: {
        name: tacticData.name,
        formation: tacticData.formation,
        roles: tacticData.roles.map((r) => ({
          id: r.id,
          position: r.position,
          label: r.label,
        })),
      },

      // Canvas state (always fresh)
      canvas: {
        assignments: canvasState.assignments.map((a) => ({
          roleId: a.roleId,
          playerId: a.playerId,
          playerName: a.playerName,
          position: a.position,
          fitScore: a.fitScore,
        })),
        totalRoles: tacticData.roles.length + 1, // +1 for GK
        filledRoles: canvasState.assignments.length,
        teamFitScore,
      },

      // Squad context
      squad: {
        totalPlayers: canvasState.squad?.length || 0,
        assignedPlayers: canvasState.startingXI?.length || 0,
        benchPlayers: canvasState.bench?.length || 0,
      },

      // Active view
      activeView: {
        type: activeViewState.type,
        title: activeViewState.title,
        data: activeViewState.data,
      },

      // Timestamp
      contextTimestamp: Date.now(),
    };

    return ctx;
  }, [
    clubData,
    seasonData,
    tacticData,
    canvasState.assignments,
    canvasState.squad,
    canvasState.startingXI,
    canvasState.bench,
    viewState?.activeView,
    teamFitScore,
  ]);

  /**
   * Returns function that always gives fresh context
   * Critical: Even async operations get latest data
   */
  const getContext = useMemo(() => () => context, [context]);

  /**
   * Validator: Check context completeness
   */
  const isContextValid = useMemo(() => context !== null, [context]);

  /**
   * Debug helper: Human-readable summary
   */
  const getContextSummary = useMemo(
    () => () => {
      if (!context) return "No context available";

      return `
Context Summary:
- Club: ${context.club.name} (${context.club.league})
- Season: ${context.season.year}
- Tactic: ${context.tactic.name} (${context.tactic.formation})
- Canvas: ${context.canvas.filledRoles}/${context.canvas.totalRoles} roles filled
- Team Fit: ${
        context.canvas.teamFitScore
          ? `${Math.round(context.canvas.teamFitScore * 100)}%`
          : "Not calculated"
      }
- Squad: ${context.squad.totalPlayers} players (${context.squad.benchPlayers} on bench)
- Active View: ${context.activeView.type} - "${context.activeView.title}"
- Timestamp: ${new Date(context.contextTimestamp).toISOString()}
      `.trim();
    },
    [context]
  );

  /**
   * Validation function: Throws on invalid context
   */
  const validateContext = useMemo(
    () => () => {
      if (!context) {
        throw new Error("Context is null");
      }

      const issues: string[] = [];

      // Validate IDs
      if (!context.clubId) issues.push("Missing clubId");
      if (!context.seasonId) issues.push("Missing seasonId");
      if (!context.tacticId) issues.push("Missing tacticId");

      // Validate canvas state
      if (context.canvas.filledRoles > context.canvas.totalRoles) {
        issues.push("Invalid canvas: more filled than total roles");
      }
      if (context.canvas.filledRoles < 0) {
        issues.push("Invalid canvas: negative filled roles");
      }

      // Validate squad
      if (context.squad.totalPlayers < 0) {
        issues.push("Invalid squad: negative total players");
      }

      if (issues.length > 0) {
        throw new Error(`Context validation failed: ${issues.join(", ")}`);
      }

      return true;
    },
    [context]
  );

  return {
    context,
    getContext,
    isContextValid,
    getContextSummary,
    validateContext,
  };
}




