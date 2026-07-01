/**
 * PlayerBench - Squad substitutes display
 * 
 * Shows the bench (non-starting XI) players in a horizontal scroll.
 * Integrates with @dnd-kit for drag & drop functionality.
 */

"use client";

import { DraggablePlayerCard } from "../Player/DraggablePlayerCard";
import type { Doc } from "@/convex/_generated/dataModel";

interface PlayerBenchProps {
  players: Array<Doc<"profiles"> & { player: Doc<"players"> | null }>;
  onDragStart?: (player: Doc<"profiles"> & { player: Doc<"players"> | null }) => void;
}

export function PlayerBench({ players, onDragStart }: PlayerBenchProps) {
  if (players.length === 0) {
    return (
      <div className="flex items-center justify-center h-16 border border-dashed border-[#00d9ff]/20 rounded-sm">
        <p className="text-[#666666] italic text-xs tech-text uppercase tracking-wider">No substitutes available</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto pr-1">
      {players
        .filter(playerProfile => playerProfile.player !== null)
        .map((playerProfile) => (
          <DraggablePlayerCard
            key={playerProfile._id}
            player={playerProfile.player!}
            profile={playerProfile}
            fitScore={undefined} // Bench players don't have fit scores until placed
            onDragStart={() => onDragStart?.(playerProfile)}
            compact={true}
          />
        ))}
    </div>
  );
}

