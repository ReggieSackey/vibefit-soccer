"use client";

import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { 
  Football, 
  Sparkles, 
  Save, 
  Share2, 
  User, 
  Settings, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle 
} from "lucide-react";
import { getFormationFromTactic } from "@/app/lib/formations";
import { FormationPitch } from "@/app/components/Canvas/FormationPitch";
import { RoleSlot } from "@/app/components/Canvas/RoleSlot";
import { PlayerNode } from "@/app/components/Canvas/PlayerNode";
import { PlayerPanel } from "@/app/components/Panels/PlayerPanel";
import { TacticalInsights } from "@/app/components/Panels/TacticalInsights";
import { CanvasChatPanel } from "@/app/components/Chat/CanvasChatPanel";
import { useCanvasState } from "@/app/hooks/useCanvasState";
import { useState } from "react";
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

export default function CanvasPage() {
  const tactics = useQuery(api.tactics.list, {});
  const [selectedTacticId, setSelectedTacticId] = useState<string | null>(null);
  
  // Select tactic (default to first)
  const tactic = selectedTacticId 
    ? tactics?.find(t => t._id === selectedTacticId)
    : tactics?.[0];
    
  const formation = tactic ? getFormationFromTactic(tactic.formation) : null;
  
  // Get seasons for chat context
  const seasons = useQuery(api.seasons.list, {});
  const currentSeason = seasons?.[0];
  
  // Local tactical slider state (overrides tactic defaults)
  const [localSliders, setLocalSliders] = useState<{
    press: number;
    width: number;
    directness: number;
  } | null>(null);
  
  // Get effective sliders (local overrides or tactic defaults)
  const effectiveSliders = localSliders || tactic?.sliders || {
    press: 0.5,
    width: 0.5,
    directness: 0.5,
  };
  
  // Reset local sliders when tactic changes
  const handleTacticChange = (tacticId: string) => {
    setSelectedTacticId(tacticId);
    setLocalSliders(null); // Reset to tactic defaults
    canvasState.clearAllAssignments();
  };
  
  // Canvas state management
  const canvasState = useCanvasState();
  
  // Player panel filters
  const [searchQuery, setSearchQuery] = useState("");
  const [positionFilter, setPositionFilter] = useState("");
  const [sortBy, setSortBy] = useState<"name" | "fitScore" | "age" | "position">("name");
  
  // Fetch real players from Convex (with fit scores if tactic selected)
  const playersData = useQuery(api.canvas.getPlayersForCanvas, {
    searchQuery,
    positionFilter: positionFilter || undefined,
    limit: 50, // Limit to keep UI responsive
    tacticId: tactic?._id,
    // TODO: Add roleId filter when user selects a specific role
  });
  
  const availablePositions = useQuery(api.canvas.getAvailablePositions, {}) || [];
  
  // Save canvas
  const saveCanvas = useMutation(api.canvas.saveCanvas);
  const [canvasId, setCanvasId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  
  // Chat panel state
  const [isChatOpen, setIsChatOpen] = useState(false);
  
  // Handle save
  const handleSave = async () => {
    if (!tactic || !formation) return;
    
    setIsSaving(true);
    setSaveMessage(null);
    
    try {
      // Convert assignments to placements
      const placements = formation.positions.map((pos) => {
        const assignment = canvasState.getPlayerForRole(pos.roleId);
        return {
          roleId: pos.roleId,
          x: pos.x,
          y: pos.y,
          playerId: assignment?.playerId,
          profileId: assignment?.profileId,
          fitScore: assignment?.fitScore,
        };
      });
      
      const savedId = await saveCanvas({
        canvasId: canvasId as any, // Type assertion for optional ID
        tacticId: tactic._id,
        placements,
        name: `${tactic.formation} Lineup - ${new Date().toLocaleDateString()}`,
      });
      
      if (!canvasId) {
        setCanvasId(savedId as any);
      }
      
      setSaveMessage("Lineup saved successfully!");
      setTimeout(() => setSaveMessage(null), 3000);
    } catch (error) {
      console.error("Failed to save canvas:", error);
      setSaveMessage("Failed to save lineup");
      setTimeout(() => setSaveMessage(null), 3000);
    } finally {
      setIsSaving(false);
    }
  };
  
  // Configure drag sensors (require 5px movement to start drag)
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    })
  );
  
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
    
    if (roleId && playersData) {
      // Find the player data
      const playerData = playersData.players.find((p) => p.player._id === playerId);
      
      if (playerData && playerData.profile) {
        canvasState.assignPlayer({
          roleId,
          playerId: playerData.player._id,
          profileId: playerData.profile._id,
          playerName: playerData.player.name,
          position: playerData.player.positions[0],
          fitScore: playerData.fitScore || 0.5, // Use calculated fit score
        });
      }
    }
    
    canvasState.endDrag();
  };
  
  if (!tactics) {
    return (
      <div className="h-screen flex items-center justify-center bg-gray-900 text-white">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <p className="text-gray-400">Loading VibeFit Canvas...</p>
        </div>
      </div>
    );
  }
  
  if (!tactic) {
    return (
      <div className="h-screen flex items-center justify-center bg-gray-900 text-white">
        <div className="text-center">
          <div className="flex items-center justify-center gap-2 text-xl text-red-400 mb-4">
            <AlertTriangle size={24} />
            <p>No tactics found</p>
          </div>
          <p className="text-gray-400">Please run seed data first</p>
          <code className="block mt-4 text-sm bg-gray-800 p-3 rounded">
            npx convex run seed:seedAll
          </code>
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
      <div className="h-screen flex flex-col bg-gray-900 text-white overflow-hidden">
        {/* Header */}
        <header className="bg-gray-800 border-b border-gray-700 px-6 py-4 flex-shrink-0">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent flex items-center gap-2">
              <Football size={28} className="text-blue-400" />
              VibeFit Canvas
            </h1>
            <p className="text-sm text-gray-400 mt-1">
              {tactic?.name || "Tactical Formation Builder"}
            </p>
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => setIsChatOpen(!isChatOpen)}
              className={`px-4 py-2 rounded-lg font-semibold transition-colors ${
                isChatOpen
                  ? "bg-purple-700 hover:bg-purple-800"
                  : "bg-purple-600 hover:bg-purple-700"
              }`}
            >
              <Sparkles size={18} className="inline mr-2" />
              {isChatOpen ? "Close AI" : "AI Assistant"}
            </button>
            <button className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg font-semibold transition-colors flex items-center gap-2">
              <Save size={18} />
              Save
            </button>
            <button className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg font-semibold transition-colors flex items-center gap-2">
              <Share2 size={18} />
              Share
            </button>
          </div>
        </div>
      </header>
      
      {/* Main Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left: Player Panel */}
        {!playersData ? (
          <aside className="w-80 bg-gray-800 border-r border-gray-700 flex items-center justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
          </aside>
        ) : (
          <PlayerPanel
            players={playersData.players}
            assignedPlayerIds={canvasState.getAssignedPlayerIds()}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            positionFilter={positionFilter}
            onPositionFilterChange={setPositionFilter}
            availablePositions={availablePositions}
            sortBy={sortBy}
            onSortChange={setSortBy}
          />
        )}
        
        {/* Center: Canvas */}
        <main className="flex-1 bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 overflow-auto">
          <div className="h-full flex items-center justify-center p-4">
            {formation ? (
              <FormationPitch>
                {/* Goalkeeper slot - always present in goal */}
                <RoleSlot
                  key="gk"
                  roleId="gk"
                  label="GK"
                  x={0.08}
                  y={0.5}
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
                        fitScore={gkAssignment.fitScore}
                        x={0.08}
                        y={0.5}
                        isSelected={canvasState.selectedPlayerId === gkAssignment.playerId}
                      />
                    );
                  }
                  return null;
                })()}
                
                {/* Render role slots */}
                {formation.positions.map((pos) => {
                  const assignment = canvasState.getPlayerForRole(pos.roleId);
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
                      fitScore={assignment.fitScore}
                      x={rolePosition.x}
                      y={rolePosition.y}
                      isSelected={canvasState.selectedPlayerId === assignment.playerId}
                    />
                  );
                })}
              </FormationPitch>
            ) : (
              <div className="text-center">
                <Football size={64} className="mx-auto mb-4 text-gray-600" />
                <p className="text-gray-400">No formation data available</p>
              </div>
            )}
          </div>
        </main>
        
        {/* Drag Overlay - shows what's being dragged */}
        <DragOverlay>
          {canvasState.draggedPlayerId && playersData && (() => {
            const playerData = playersData.players.find(
              (p) => p.player._id === canvasState.draggedPlayerId
            );
            if (!playerData) return null;
            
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
        
        {/* Right: Tactical Panel */}
        <aside className="w-80 bg-gray-800 border-l border-gray-700 overflow-y-auto flex-shrink-0">
          <div className="p-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Settings size={18} />
                <span>Tactics</span>
              </h2>
              <button
                onClick={handleSave}
                disabled={isSaving || !tactic}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors"
              >
                {isSaving ? (
                  "Saving..."
                ) : (
                  <>
                    <Save size={16} className="inline mr-1" />
                    Save
                  </>
                )}
              </button>
            </div>
            
            {/* Save message */}
            {saveMessage && (
              <div className={`mb-4 p-3 rounded-lg text-sm flex items-center gap-2 ${
                saveMessage.includes("successfully")
                  ? "bg-green-900/50 text-green-200 border border-green-700"
                  : "bg-red-900/50 text-red-200 border border-red-700"
              }`}>
                {saveMessage.includes("successfully") ? (
                  <CheckCircle2 size={16} />
                ) : (
                  <XCircle size={16} />
                )}
                {saveMessage}
              </div>
            )}
            
            <div className="space-y-6">
              {/* Formation Switcher */}
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-2">
                  Formation
                </label>
                {tactics && tactics.length > 1 ? (
                  <select
                    value={tactic?._id || ""}
                    onChange={(e) => handleTacticChange(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {tactics.map((t) => (
                      <option key={t._id} value={t._id}>
                        {t.formation} - {t.manager}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="bg-gray-900 p-3 rounded-lg">
                    <div className="text-white font-semibold text-lg">
                      {tactic.formation}
                    </div>
                    <div className="text-gray-400 text-sm mt-1">
                      {formation?.positions.length || 11} positions
                    </div>
                  </div>
                )}
              </div>
              
              {/* Manager */}
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-2">
                  Manager
                </label>
                <div className="bg-gray-900 p-3 rounded-lg">
                  <div className="text-white font-semibold">
                    {tactic.managerId.replace(/_/g, " ").replace(/\b\w/g, l => l.toUpperCase())}
                  </div>
                </div>
              </div>
              
              {/* Tactical Sliders */}
              <div>
                <div className="flex justify-between items-center mb-3">
                  <label className="block text-sm font-medium text-gray-400">
                    Tactical Style
                  </label>
                  {localSliders && (
                    <button
                      onClick={() => setLocalSliders(null)}
                      className="text-xs text-blue-400 hover:text-blue-300"
                    >
                      Reset
                    </button>
                  )}
                </div>
                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-gray-300">Press</span>
                      <span className="text-white font-semibold">
                        {Math.round(effectiveSliders.press * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={effectiveSliders.press * 100}
                      onChange={(e) =>
                        setLocalSliders({
                          ...effectiveSliders,
                          press: parseInt(e.target.value) / 100,
                        })
                      }
                      className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
                    />
                  </div>
                  
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-gray-300">Width</span>
                      <span className="text-white font-semibold">
                        {Math.round(effectiveSliders.width * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={effectiveSliders.width * 100}
                      onChange={(e) =>
                        setLocalSliders({
                          ...effectiveSliders,
                          width: parseInt(e.target.value) / 100,
                        })
                      }
                      className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-green-500"
                    />
                  </div>
                  
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-gray-300">Directness</span>
                      <span className="text-white font-semibold">
                        {Math.round(effectiveSliders.directness * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={effectiveSliders.directness * 100}
                      onChange={(e) =>
                        setLocalSliders({
                          ...effectiveSliders,
                          directness: parseInt(e.target.value) / 100,
                        })
                      }
                      className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-purple-500"
                    />
                  </div>
                </div>
              </div>
              
              {/* Notes */}
              {tactic.notes && (
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">
                    Notes
                  </label>
                  <div className="bg-gray-900 p-3 rounded-lg text-sm text-gray-300">
                    {tactic.notes}
                  </div>
                </div>
              )}
              
              {/* Tactical Insights */}
              <TacticalInsights
                assignments={canvasState.assignments}
                totalRoles={formation?.positions.length || 11}
              />
            </div>
          </div>
        </aside>
      </div>
      </div>
      
      {/* AI Chat Panel */}
      {isChatOpen && tactic && currentSeason && (
        <div className="fixed inset-y-0 right-0 w-[480px] bg-gray-900 border-l border-gray-700 shadow-2xl z-50">
          <div className="flex items-center justify-between p-4 border-b border-gray-700">
            <h2 className="text-lg font-bold text-white">AI Assistant</h2>
            <button
              onClick={() => setIsChatOpen(false)}
              className="text-gray-400 hover:text-white transition"
            >
              ✕
            </button>
          </div>
          <CanvasChatPanel
            clubId={"" as any} // Canvas page has no club context
            seasonId={currentSeason._id}
            currentSquad={[]}
            tactic={tactic}
          />
        </div>
      )}
    </DndContext>
  );
}

