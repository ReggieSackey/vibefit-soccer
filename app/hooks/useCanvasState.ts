"use client";

import { useState, useCallback } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";

/**
 * Player Assignment
 * Tracks which player is assigned to which role
 */
export interface PlayerAssignment {
  roleId: string;
  playerId: Id<"players">;
  /** Id of the squad row the player was taken from (a `playerSeasonStats` row). */
  rowId: string;
  playerName: string;
  position: string;
  fitScore: number;
}

/**
 * Enhanced Canvas State Hook
 * Manages player assignments, squad, and market interactions
 */
export function useCanvasState(
  clubId?: Id<"teams">,
  seasonId?: Id<"seasons">
) {
  const [assignments, setAssignments] = useState<PlayerAssignment[]>([]);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [draggedPlayerId, setDraggedPlayerId] = useState<string | null>(null);
  const [highlightedRoleId, setHighlightedRoleId] = useState<string | null>(null);
  
  // Market search state
  const [searchQuery, setSearchQuery] = useState("");
  const [positionFilter, setPositionFilter] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<"starting" | "bench" | "market">("starting");

  // Squad from the warehouse. (`api.teams.getSquad` reads the legacy `profiles`
  // table, which only has 2025/26 data — the 2026/27 stats live here.)
  const squad = useQuery(
    api.playerSeasonStats.getSquad,
    clubId && seasonId ? { teamId: clubId, seasonId } : "skip"
  );

  // Get market players (when searching)
  const marketPlayers = useQuery(
    api.canvas.getPlayersForCanvas,
    searchQuery && seasonId
      ? {
          seasonId,
          searchQuery,
          positionFilter: positionFilter || undefined,
          limit: 20,
        }
      : "skip"
  );

  // Separate starting XI from bench (this is simplified - would need squad status)
  // For now, treat all squad as bench until assigned
  const startingXI = squad?.filter(
    (p) => assignments.some((a) => a.playerId === p.playerId)
  ) || [];
  
  const bench = squad?.filter(
    (p) => !assignments.some((a) => a.playerId === p.playerId)
  ) || [];

  /**
   * Assign a player to a role
   */
  const assignPlayer = useCallback((assignment: PlayerAssignment) => {
    setAssignments((prev) => {
      // Remove any existing assignment for this role
      const filtered = prev.filter((a) => a.roleId !== assignment.roleId);
      return [...filtered, assignment];
    });
  }, []);

  /**
   * Remove a player from a role
   */
  const removePlayer = useCallback((roleId: string) => {
    setAssignments((prev) => prev.filter((a) => a.roleId !== roleId));
  }, []);

  /**
   * Get player assigned to a specific role
   */
  const getPlayerForRole = useCallback(
    (roleId: string): PlayerAssignment | undefined => {
      return assignments.find((a) => a.roleId === roleId);
    },
    [assignments]
  );

  /**
   * Check if a role is empty
   */
  const isRoleEmpty = useCallback(
    (roleId: string): boolean => {
      return !assignments.some((a) => a.roleId === roleId);
    },
    [assignments]
  );

  /**
   * Get all assigned player IDs
   */
  const getAssignedPlayerIds = useCallback((): string[] => {
    return assignments.map((a) => a.playerId);
  }, [assignments]);

  /**
   * Clear all assignments
   */
  const clearAllAssignments = useCallback(() => {
    setAssignments([]);
  }, []);

  /**
   * Select a player (for details panel)
   */
  const selectPlayer = useCallback((playerId: string | null) => {
    setSelectedPlayerId(playerId);
  }, []);

  /**
   * Start dragging a player
   */
  const startDrag = useCallback((playerId: string) => {
    setDraggedPlayerId(playerId);
  }, []);

  /**
   * End dragging
   */
  const endDrag = useCallback(() => {
    setDraggedPlayerId(null);
    setHighlightedRoleId(null);
  }, []);

  /**
   * Highlight a role (when hovering during drag)
   */
  const highlightRole = useCallback((roleId: string | null) => {
    setHighlightedRoleId(roleId);
  }, []);

  /**
   * Update fit scores for assigned players
   * Called after fit calculation completes
   */
  const updateFitScores = useCallback((
    fitScores: Array<{ roleId: string; playerId: string; fitScore: number }>
  ) => {
    setAssignments(prev => {
      const updated = prev.map(assignment => {
        const fitData = fitScores.find(
          fs => fs.roleId === assignment.roleId && fs.playerId === assignment.playerId
        );
        if (fitData && Math.abs(fitData.fitScore - assignment.fitScore) > 0.001) {
          return { ...assignment, fitScore: fitData.fitScore };
        }
        return assignment;
      });
      
      // Only update if something actually changed
      const hasChanges = updated.some((assignment, index) => 
        assignment.fitScore !== prev[index].fitScore
      );
      
      return hasChanges ? updated : prev;
    });
  }, []);

  return {
    // State
    assignments,
    selectedPlayerId,
    draggedPlayerId,
    highlightedRoleId,

    // Squad data
    startingXI,
    bench,
    squad,

    // Market search
    searchQuery,
    setSearchQuery,
    positionFilter,
    setPositionFilter,
    marketPlayers: marketPlayers?.players || [],
    
    // Active section
    activeSection,
    setActiveSection,

    // Actions
    assignPlayer,
    removePlayer,
    getPlayerForRole,
    isRoleEmpty,
    getAssignedPlayerIds,
    clearAllAssignments,
    selectPlayer,
    startDrag,
    endDrag,
    highlightRole,
    updateFitScores,
  };
}

