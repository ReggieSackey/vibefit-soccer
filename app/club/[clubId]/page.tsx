/**
 * Club Canvas Page
 * 
 * Main tactical analysis page for a specific club.
 * Layout: Formation + Bench + Market (left) | AI Chat (right)
 */

"use client";

import { use, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { User, Users, MessageSquare, Layout } from "lucide-react";
import { FormationPitch } from "@/app/components/Canvas/FormationPitch";
import { ZoomablePitch } from "@/app/components/Canvas/ZoomablePitch";
import { RoleSlot } from "@/app/components/Canvas/RoleSlot";
import { PlayerNode } from "@/app/components/Canvas/PlayerNode";
import { PlayerBench } from "@/app/components/Canvas/PlayerBench";
import { PlayerMarket } from "@/app/components/Canvas/PlayerMarket";
import { CanvasChatPanel } from "@/app/components/Chat/CanvasChatPanel";
import {
  ObservedShapePanel,
  shapeToFormation,
  type ObservedShape,
} from "@/app/components/Canvas/ObservedShapePanel";
import { useCanvasState } from "@/app/hooks/useCanvasState";
import { useContextProvider } from "@/app/hooks/useContextProvider";
import { useRouter } from "next/navigation";
import { getFormationFromTactic } from "@/app/lib/formations";
import { PanelContainer } from "@/app/components/UI/PanelContainer";
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  useSensor,
  useSensors,
  PointerSensor,
  DragStartEvent,
  DragOverEvent,
} from "@dnd-kit/core";

interface ClubPageProps {
  params: Promise<{
    clubId: string;
  }>;
}

type CenterTab = "observed" | "canvas";

export default function ClubPage({ params }: ClubPageProps) {
  const router = useRouter();
  const { clubId } = use(params);
  const clubIdTyped = clubId as Id<"teams">;
  
  // Get club with tactic
  const club = useQuery(api.teams.getWithTactic, { id: clubIdTyped });
  
  // Current season for THIS club's league (season rows are per-competition)
  const currentSeason = useQuery(api.seasons.currentForTeam, { teamId: clubIdTyped });

  // Real shape from the passing network for this club + season (may be absent)
  const styleRow = useQuery(api.teamSeasonStyles.getByTeamSeason, {
    teamId: clubIdTyped,
    seasonId: currentSeason?._id,
  });
  const observedShape = (styleRow?.observedShape ?? null) as ObservedShape | null;

  // The tactical system the fit engine scores against (built from the observed
  // shape by the shape loader). Needed by fit.evaluateLineup.
  const system = useQuery(api.systems.getByTeamSeason, {
    teamId: clubIdTyped,
    seasonId: currentSeason?._id,
  });

  // Centre panel tab. The real observed shape is the default once it has loaded,
  // otherwise the drag-and-drop canvas. Once the user picks a tab we keep it.
  const [pickedTab, setPickedTab] = useState<CenterTab | null>(null);
  const centerTab: CenterTab = pickedTab ?? (observedShape ? "observed" : "canvas");

  // Canvas state management
  const canvasState = useCanvasState(
    clubIdTyped,
    currentSeason?._id as Id<"seasons"> | undefined
  );

  // The pitch the interactive canvas draws. Prefer the club's REAL observed
  // shape; fall back to the old template for clubs that have a tactic but no
  // pass-network data yet.
  const formation = observedShape
    ? shapeToFormation(observedShape)
    : club?.tactic
      ? getFormationFromTactic(club.tactic.formation)
      : null;

  // Configure drag sensors (require 5px movement to start drag)
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    })
  );

  // Fit scores for the current lineup, from the fit engine.
  //
  // This is a reactive query rather than a debounced action: Convex caches the
  // result and only refetches when the lineup actually changes, so dragging a
  // player around never fires stale requests. The engine is evaluated against
  // the club's observed system, so a player is scored in the real slot.
  const lineupKey = canvasState.assignments.map((a) => `${a.roleId}:${a.playerId}`).join(",");
  const canEvaluate = Boolean(system && currentSeason && lineupKey);
  const fitResult = useQuery(
    api.fit.evaluateLineup,
    canEvaluate && system
      ? {
          lineup: canvasState.assignments.map((a) => ({
            roleId: a.roleId,
            playerId: a.playerId,
          })),
          systemId: system._id,
          seasonId: currentSeason?._id,
        }
      : "skip"
  );

  // Per-slot fit, keyed by "roleId:playerId". Slots the engine couldn't score
  // (no model — e.g. goalkeepers) are simply absent, and render unscored.
  const fitBySlot = new Map<string, number>();
  for (const r of fitResult?.results ?? []) {
    if (typeof r.fit === "number") fitBySlot.set(`${r.roleId ?? ""}:${r.playerId}`, r.fit);
  }

  // Team fit = mean of the slots that were scored (what the engine can see).
  const scoredFits = canvasState.assignments
    .map((a) => fitBySlot.get(`${a.roleId}:${a.playerId}`))
    .filter((f): f is number => typeof f === "number");
  const teamFitScore =
    scoredFits.length > 0 ? scoredFits.reduce((a, b) => a + b, 0) / scoredFits.length : null;
  const isCalculatingFit = canEvaluate && fitResult === undefined;

  // Handle drag start
  const handleDragStart = (event: DragStartEvent) => {
    const playerId = event.active.id as string;
    canvasState.startDrag(playerId);
  };

  // Handle drag over (hovering over drop targets)
  const handleDragOver = (event: DragOverEvent) => {
    const roleId = event.over?.id as string | null;
    canvasState.highlightRole(roleId);
  };

  // Handle drag end (drop)
  const handleDragEnd = (event: DragEndEvent) => {
    const playerId = event.active.id as string;
    const roleId = event.over?.id as string;

    if (roleId) {
      // Find player in either squad or market
      // Both are season-stats rows joined with their player
      const squadPlayer = canvasState.squad?.find((p) => p.playerId === playerId);
      const marketPlayer = canvasState.marketPlayers?.find((p) => p.player._id === playerId);
      
      if (squadPlayer && squadPlayer.player) {
        canvasState.assignPlayer({
          roleId,
          playerId: squadPlayer.player._id,
          rowId: squadPlayer._id,
          playerName: squadPlayer.player.name,
          position: squadPlayer.player.positions[0],
          fitScore: 0.5, // Initial value, will be updated by fit calculation
        });
      } else if (marketPlayer) {
        canvasState.assignPlayer({
          roleId,
          playerId: marketPlayer.player._id,
          rowId: marketPlayer.profile._id,
          playerName: marketPlayer.player.name,
          position: marketPlayer.player.positions[0],
          fitScore: 0.5, // Initial value, will be updated by fit calculation
        });
      }
    }

    canvasState.endDrag();
  };

  // Context provider for chat
  const contextProvider = useContextProvider({
    clubData: club,
    seasonData: currentSeason,
    tacticData: club?.tactic || undefined,
    canvasState: {
      assignments: canvasState.assignments,
      squad: canvasState.squad,
      startingXI: canvasState.startingXI,
      bench: canvasState.bench,
    },
    teamFitScore,
  });

  // Loading state
  if (!club || !currentSeason) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[#0a0a0a]">
        <div className="text-center">
          <div className="animate-spin rounded-sm h-16 w-16 border border-[#00d9ff]/30 border-t-[#00d9ff] mx-auto mb-4" />
          <p className="text-[#b3b3b3] text-lg tech-text uppercase tracking-wider">Loading club data...</p>
        </div>
      </div>
    );
  }

  // Clubs without an old-style tactic can still have a real observed shape,
  // so only block when there is nothing at all to show.
  if (!club.tactic && !observedShape) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[#0a0a0a]">
        <div className="text-center max-w-md">
          <div className="bg-[#ef4444]/10 border border-[#ef4444]/50 rounded-sm p-8 mb-4 grid-pattern">
            <h2 className="text-2xl font-bold text-white mb-2">No Tactic Found</h2>
            <p className="text-[#b3b3b3]">
              This club doesn&apos;t have a tactical system set up yet.
            </p>
          </div>
          <button
            onClick={() => router.push("/clubs")}
            className="px-6 py-3 bg-[#0066ff] hover:bg-[#0052cc] text-white rounded-sm border border-[#00d9ff]/30 transition glow-cyan-hover"
          >
            ← Back to Clubs
          </button>
        </div>
      </div>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
    >
      <div className="flex flex-col h-screen bg-[#0a0a0a] overflow-hidden">
        {/* Header */}
        <div className="flex-shrink-0 bg-[#111111] border-b border-[#00d9ff]/20 grid-pattern-dense px-6 py-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                onClick={() => router.push("/clubs")}
                className="text-[#b3b3b3] hover:text-[#00d9ff] flex items-center gap-2 transition text-sm border border-transparent hover:border-[#00d9ff]/30 px-2 py-1 rounded-sm"
              >
                ← Back
              </button>
              <div className="flex items-center gap-3">
                <h1 className="text-lg font-bold text-white">{club.name}</h1>
                <span className="text-[#666666]">•</span>
                <span className="text-[#b3b3b3] text-sm tech-text">
                  {observedShape?.formation ?? club.tactic?.formation ?? "No formation"}
                </span>
                <span className="text-[#666666]">•</span>
                <span className="text-[#b3b3b3] text-sm tech-text">{currentSeason.year}</span>
              </div>
            </div>
            
            {/* Stats Badges */}
            <div className="flex gap-2">
              {/* Observed-shape confidence */}
              {observedShape && (
                <div
                  className="bg-[#0f0f0f] rounded-sm px-2 py-1 border border-[#00d9ff]/20 flex items-center gap-1 hud-indicator"
                  title={`This shape was the team's most common setup in ${observedShape.games} of ${observedShape.gamesTotal} games with passing-network data.`}
                >
                  <p className="text-xs text-[#666666]">Shape</p>
                  <p className="text-sm font-bold text-[#00d9ff] tech-text">
                    {Math.round(observedShape.confidence * 100)}%
                  </p>
                </div>
              )}
              {/* Squad Size */}
              <div className="bg-[#0f0f0f] rounded-sm px-2 py-1 border border-[#00d9ff]/20 flex items-center gap-1 hud-indicator">
                <p className="text-xs text-[#666666]">Squad</p>
                <p className="text-sm font-bold text-[#00d9ff] tech-text">
                  {canvasState.squad?.length || 0}
                </p>
              </div>
              
              {/* Team Fit Score */}
              {teamFitScore !== null && (
                <div className="bg-[#0f0f0f] rounded-sm px-2 py-1 border border-[#00d9ff]/20 flex items-center gap-1 hud-indicator">
                  <p className="text-xs text-[#666666]">Team Fit</p>
                  <div className="flex items-center gap-1">
                    <p className={`text-sm font-bold tech-text ${
                      teamFitScore >= 0.7 ? 'text-[#00d9ff]' :
                      teamFitScore >= 0.5 ? 'text-[#7c3aed]' :
                      'text-[#fbbf24]'
                    }`}>
                      {Math.round(teamFitScore * 100)}%
                    </p>
                    {isCalculatingFit && (
                      <div className="animate-spin rounded-sm h-2 w-2 border border-[#00d9ff]/30 border-t-[#00d9ff]" />
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Main Content - 3 Column Layout with Resizable Panels */}
        <PanelContainer
          gap={8}
          leftPanel={{
            defaultWidth: 260,
            minWidth: 200,
            maxWidth: 500,
            header: (
              <h2 className="text-sm font-bold text-white">Squad & Market</h2>
            ),
            headerIcon: <Users size={18} className="text-white" />,
            content: (
              <div className="overflow-y-auto p-3 space-y-3 h-full">
                {/* SUBSTITUTES BENCH */}
                <div className="bg-white/5 rounded-lg p-3 border border-white/10">
                  <h2 className="text-sm font-bold text-white mb-2">
                    Substitutes ({canvasState.bench.length})
                  </h2>
                  <p className="text-xs text-gray-400 mb-3">
                    Drag players onto the formation
                  </p>
                  <PlayerBench
                    players={canvasState.bench}
                    onDragStart={(player) => canvasState.startDrag(player.playerId)}
                  />
                </div>

                {/* TRANSFER MARKET */}
                <div className="bg-[#0f0f0f] rounded-sm p-3 border border-[#00d9ff]/20 grid-pattern-dense">
                  <h2 className="text-sm font-bold text-white mb-2">Transfer Market</h2>
                  <p className="text-xs text-[#666666] mb-3 tech-text uppercase tracking-wider">
                    Test players from other clubs
                  </p>
                  <PlayerMarket
                    searchQuery={canvasState.searchQuery}
                    onSearchChange={canvasState.setSearchQuery}
                    positionFilter={canvasState.positionFilter}
                    onPositionFilterChange={canvasState.setPositionFilter}
                    players={canvasState.marketPlayers}
                    onDragStart={(player) => canvasState.startDrag(player.player._id)}
                  />
                </div>
              </div>
            ),
          }}
          centerPanel={{
            minWidth: 300,
            header: (
              <div className="flex items-center justify-between w-full">
                {/* Tab switcher: real observed shape vs. the drag-and-drop canvas */}
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setPickedTab("observed")}
                    disabled={!observedShape}
                    className={`px-3 py-1 text-xs font-bold uppercase tracking-wider rounded-sm transition border ${
                      centerTab === "observed"
                        ? "bg-[#00d9ff]/15 text-[#00d9ff] border-[#00d9ff]/50"
                        : "text-[#b3b3b3] border-transparent hover:text-white hover:border-[#00d9ff]/30"
                    } ${!observedShape ? "opacity-40 cursor-not-allowed" : ""}`}
                  >
                    Observed Shape
                  </button>
                  <button
                    onClick={() => setPickedTab("canvas")}
                    disabled={!formation}
                    className={`px-3 py-1 text-xs font-bold uppercase tracking-wider rounded-sm transition border ${
                      centerTab === "canvas"
                        ? "bg-[#00d9ff]/15 text-[#00d9ff] border-[#00d9ff]/50"
                        : "text-[#b3b3b3] border-transparent hover:text-white hover:border-[#00d9ff]/30"
                    } ${!formation ? "opacity-40 cursor-not-allowed" : ""}`}
                  >
                    Starting XI
                  </button>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  {centerTab === "canvas" && (
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-2 rounded-full bg-green-500" />
                      <span className="text-gray-300">
                        {canvasState.assignments.length}/11 positions filled
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ),
            headerIcon: <Layout size={18} className="text-white" />,
            content: (
              centerTab === "observed" && observedShape ? (
                <div className="flex flex-col p-3 overflow-hidden min-h-0 h-full">
                  <div className="bg-[#0a0a0a] rounded-sm p-3 border border-[#00d9ff]/20 flex-1 flex flex-col min-h-0 grid-pattern">
                    <ObservedShapePanel shape={observedShape} />
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-[#666666]">
                    Observed in {observedShape.games} of {observedShape.gamesTotal}{" "}
                    {currentSeason.year} games with passing-network data, from markstats.
                    Positions are average locations <span className="text-[#b3b3b3]">in possession</span>,
                    so full-backs push up level with the midfield. This is what the team
                    actually did, not a preset template.
                  </p>
                </div>
              ) : (
              <div className="flex flex-col p-3 overflow-hidden min-h-0 h-full">
                {/* TACTICAL FORMATION */}
                <div className="bg-[#0a0a0a] rounded-sm p-3 border border-[#00d9ff]/20 flex-1 flex flex-col min-h-0 grid-pattern">
                  {formation ? (
                    <div className="flex-1 flex items-center justify-center min-h-0 overflow-hidden relative">
                      <ZoomablePitch>
                        <FormationPitch>
                          {/* Goalkeeper slot. The old templates omit the keeper
                              (they list 10 outfield roles), so add one here.
                              The observed shape already includes a real `gk`
                              slot, so don't draw a second one on top of it. */}
                          {!formation.positions.some((p) => p.roleId === "gk") && (
                            <>
                          <RoleSlot
                            key="gk"
                            roleId="gk"
                            label="GK"
                            x={0.5}
                            y={0.92}
                            isEmpty={canvasState.isRoleEmpty("gk")}
                            isHighlighted={canvasState.highlightedRoleId === "gk"}
                          />

                          {/* Goalkeeper player node if assigned */}
                          {(() => {
                            const gkAssignment = canvasState.getPlayerForRole("gk");
                            if (gkAssignment) {
                              return (
                                <PlayerNode
                                  key="gk-player"
                                  playerId={gkAssignment.playerId}
                                  playerName={gkAssignment.playerName}
                                  position={gkAssignment.position}
                                  roleLabel="GK"
                                  fitScore={fitBySlot.get(`gk:${gkAssignment.playerId}`) ?? 0.5}
                                  x={0.5}
                                  y={0.92}
                                  isSelected={canvasState.selectedPlayerId === gkAssignment.playerId}
                                />
                              );
                            }
                            return null;
                          })()}
                            </>
                          )}
                          
                          {/* Render role slots */}
                          {formation.positions.map((pos) => {
                            const isEmpty = canvasState.isRoleEmpty(pos.roleId);

                            return (
                              <RoleSlot
                                key={pos.roleId}
                                roleId={pos.roleId}
                                label={pos.label}
                                x={pos.x}
                                y={pos.y}
                                isEmpty={isEmpty}
                                isHighlighted={canvasState.highlightedRoleId === pos.roleId}
                              />
                            );
                          })}
                          
                          {/* Render assigned players */}
                          {canvasState.assignments.map((assignment) => {
                            const rolePosition = formation.positions.find(
                              (pos) => pos.roleId === assignment.roleId
                            );
                            
                            if (!rolePosition) return null;
                            
                            return (
                              <PlayerNode
                                key={assignment.roleId}
                                playerId={assignment.playerId}
                                playerName={assignment.playerName}
                                position={assignment.position}
                                roleLabel={rolePosition.label}
                                fitScore={fitBySlot.get(`${assignment.roleId}:${assignment.playerId}`) ?? 0.5}
                                x={rolePosition.x}
                                y={rolePosition.y}
                                isSelected={canvasState.selectedPlayerId === assignment.playerId}
                              />
                            );
                          })}
                        </FormationPitch>
                      </ZoomablePitch>
                    </div>
                  ) : (
                    <div className="flex-1 flex items-center justify-center">
                      <p className="text-[#666666] tech-text uppercase tracking-wider">No formation data available</p>
                    </div>
                  )}
                </div>
              </div>
              )
            ),
          }}
          rightPanel={{
            defaultWidth: 400,
            minWidth: 300,
            maxWidth: 600,
            header: (
              <h2 className="text-sm font-bold text-white">AI Assistant</h2>
            ),
            headerIcon: <MessageSquare size={18} className="text-white" />,
            content: (
              <div className="h-full bg-[#0a0a0a] overflow-hidden">
                <CanvasChatPanel
                  getContext={contextProvider.getContext}
                  isContextValid={contextProvider.isContextValid}
                  validateContext={contextProvider.validateContext}
                  clubId={clubIdTyped}
                  seasonId={currentSeason._id}
                />
              </div>
            ),
          }}
        />
      </div>

    {/* Drag Overlay - shows what's being dragged */}
    <DragOverlay>
      {canvasState.draggedPlayerId && (() => {
        const squadPlayer = canvasState.squad?.find(
          (p) => p.player?._id === canvasState.draggedPlayerId
        );
        const marketPlayer = canvasState.marketPlayers?.find(
          (p) => p.player?._id === canvasState.draggedPlayerId
        );
        const playerData = squadPlayer || marketPlayer;
        
        if (!playerData?.player) return null;
        
        return (
          <div className="bg-blue-500 text-white px-4 py-2 rounded-lg shadow-2xl font-semibold flex items-center gap-2">
            <User size={16} />
            <span>{playerData.player.name}</span>
            <span className="text-xs opacity-75">
              ({playerData.player.positions[0]})
            </span>
          </div>
        );
      })()}
    </DragOverlay>
  </DndContext>
  );
}

