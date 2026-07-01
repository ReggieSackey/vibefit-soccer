/**
 * PlayerMarket - Transfer market search
 * 
 * Allows searching and filtering all players in the database.
 * Users can drag players from here onto the canvas to test fit.
 */

"use client";

import { useState } from "react";
import { DraggablePlayerCard } from "../Player/DraggablePlayerCard";
import type { Doc } from "@/convex/_generated/dataModel";

interface MarketPlayer {
  player: Doc<"players">;
  profile: Doc<"profiles">;
  age?: number;
  archetype?: string;
  fitScore?: number;
}

interface PlayerMarketProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  positionFilter: string | null;
  onPositionFilterChange: (position: string | null) => void;
  players: Array<MarketPlayer>;
  onDragStart?: (player: MarketPlayer) => void;
}

const POSITIONS = [
  "GK",
  "CB",
  "LB",
  "RB",
  "LWB",
  "RWB",
  "CDM",
  "CM",
  "CAM",
  "LW",
  "RW",
  "CF",
];

export function PlayerMarket({
  searchQuery,
  onSearchChange,
  positionFilter,
  onPositionFilterChange,
  players,
  onDragStart,
}: PlayerMarketProps) {
  return (
    <div className="space-y-2">
      {/* Search Bar */}
      <div className="relative">
        <input
          type="text"
          placeholder="Search players..."
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          className="w-full px-3 py-2 text-sm bg-[#0f0f0f] text-white rounded-sm border border-[#00d9ff]/20 
                   placeholder-[#666666] focus:outline-none focus:ring-1 focus:ring-[#00d9ff] focus:border-[#00d9ff]/60 
                   transition"
        />
        {searchQuery && (
          <button
            onClick={() => onSearchChange("")}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-[#666666] hover:text-[#00d9ff] text-sm"
          >
            ✕
          </button>
        )}
      </div>
      
      {/* Position Filter */}
      <div className="flex gap-1 overflow-x-auto pb-1">
        <button
          onClick={() => onPositionFilterChange(null)}
          className={`px-2 py-1 rounded-sm text-xs font-medium whitespace-nowrap transition border ${
            !positionFilter
              ? "bg-[#0066ff] text-white border-[#00d9ff]/40"
              : "bg-[#0f0f0f] text-[#b3b3b3] hover:text-[#00d9ff] border-[#00d9ff]/20 hover:border-[#00d9ff]/40"
          }`}
        >
          All
        </button>
        {POSITIONS.map((pos) => (
          <button
            key={pos}
            onClick={() => onPositionFilterChange(pos)}
            className={`px-2 py-1 rounded-sm text-xs font-medium whitespace-nowrap transition border ${
              positionFilter === pos
                ? "bg-[#0066ff] text-white border-[#00d9ff]/40"
                : "bg-[#0f0f0f] text-[#b3b3b3] hover:text-[#00d9ff] border-[#00d9ff]/20 hover:border-[#00d9ff]/40"
            }`}
          >
            {pos}
          </button>
        ))}
      </div>
      
      {/* Player List */}
      {searchQuery && players.length === 0 ? (
        <div className="flex items-center justify-center h-24 border border-dashed border-[#00d9ff]/20 rounded-sm">
          <p className="text-[#666666] text-xs tech-text">
            No players found for &quot;{searchQuery}&quot;
          </p>
        </div>
      ) : !searchQuery ? (
        <div className="flex items-center justify-center h-24 border border-dashed border-[#00d9ff]/20 rounded-sm">
          <p className="text-[#666666] text-xs tech-text uppercase tracking-wider">
            Start typing to search for players...
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto pr-1">
          {players
            .filter(playerProfile => playerProfile.player !== null)
            .map((playerProfile) => (
              <DraggablePlayerCard
                key={playerProfile.profile._id}
                player={playerProfile.player!}
                profile={playerProfile.profile}
                fitScore={playerProfile.fitScore}
                onDragStart={() => onDragStart?.(playerProfile)}
                compact={true}
              />
            ))}
        </div>
      )}
      
      {/* Results Count */}
      {searchQuery && players.length > 0 && (
        <p className="text-xs text-[#666666] text-center tech-text uppercase tracking-wider">
          {players.length} player{players.length !== 1 ? "s" : ""}
        </p>
      )}
    </div>
  );
}

