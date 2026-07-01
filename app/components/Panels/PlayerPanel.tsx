"use client";

import { useState } from "react";
import { DraggablePlayerCard } from "../Player/DraggablePlayerCard";
import { Id } from "@/convex/_generated/dataModel";

interface Player {
  _id: Id<"players">;
  name: string;
  positions: string[];
  dob?: string;
}

interface Profile {
  _id: Id<"profiles">;
}

interface PlayerWithProfile {
  player: Player;
  profile: Profile | null;
  age?: number;
  archetype?: string;
  fitScore?: number;
}

type SortOption = "name" | "fitScore" | "age" | "position";

interface PlayerPanelProps {
  players: PlayerWithProfile[];
  assignedPlayerIds: string[];
  searchQuery: string;
  onSearchChange: (query: string) => void;
  positionFilter: string;
  onPositionFilterChange: (position: string) => void;
  availablePositions: string[];
  sortBy?: SortOption;
  onSortChange?: (sort: SortOption) => void;
}

export function PlayerPanel({
  players,
  assignedPlayerIds,
  searchQuery,
  onSearchChange,
  positionFilter,
  onPositionFilterChange,
  availablePositions,
  sortBy = "name",
  onSortChange,
}: PlayerPanelProps) {
  // Sort players
  const sortedPlayers = [...players].sort((a, b) => {
    switch (sortBy) {
      case "fitScore":
        return (b.fitScore || 0) - (a.fitScore || 0);
      case "age":
        return (a.age || 99) - (b.age || 99);
      case "position":
        return a.player.positions[0].localeCompare(b.player.positions[0]);
      case "name":
      default:
        return a.player.name.localeCompare(b.player.name);
    }
  });
  
  return (
    <aside className="w-80 bg-gray-800 border-r border-gray-700 overflow-y-auto flex-shrink-0">
      <div className="p-4">
        <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
          <span>👥</span>
          <span>Available Players</span>
          <span className="text-sm font-normal text-gray-400">
            ({players.length})
          </span>
        </h2>
        
        {/* Search */}
        <div className="mb-4">
          <input
            type="text"
            placeholder="Search players..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        
        {/* Position Filter */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-400 mb-2">
            Position
          </label>
          <select
            value={positionFilter}
            onChange={(e) => onPositionFilterChange(e.target.value)}
            className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Positions</option>
            {availablePositions.map((pos) => (
              <option key={pos} value={pos}>
                {pos}
              </option>
            ))}
          </select>
        </div>
        
        {/* Sort By */}
        {onSortChange && (
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-400 mb-2">
              Sort By
            </label>
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
              className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="name">Name (A-Z)</option>
              <option value="fitScore">Fit Score (High-Low)</option>
              <option value="age">Age (Young-Old)</option>
              <option value="position">Position</option>
            </select>
          </div>
        )}
        
        <p className="text-sm text-gray-400 mb-4">
          Drag players onto the pitch
        </p>
        
        {/* Player List */}
        <div className="space-y-2">
          {sortedPlayers.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <p>No players found</p>
              {(searchQuery || positionFilter) && (
                <button
                  onClick={() => {
                    onSearchChange("");
                    onPositionFilterChange("");
                  }}
                  className="mt-2 text-blue-400 hover:text-blue-300 text-sm"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            sortedPlayers.map(({ player, profile, fitScore }) => {
              const isAssigned = assignedPlayerIds.includes(player._id);
              
              // Skip if no profile (shouldn't happen but safety check)
              if (!profile) return null;
              
              return (
                <DraggablePlayerCard
                  key={player._id}
                  player={player as any}
                  profile={profile as any}
                  fitScore={fitScore}
                  isAssigned={isAssigned}
                />
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
}

