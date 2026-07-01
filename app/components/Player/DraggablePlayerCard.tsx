"use client";

import { useDraggable } from "@dnd-kit/core";
import { FitScoreBadge } from "../UI/FitScoreBadge";
import { Badge } from "../UI/Badge";
import type { Doc } from "@/convex/_generated/dataModel";

interface DraggablePlayerCardProps {
  player: Doc<"players">;
  profile: Doc<"profiles">;
  fitScore?: number;
  isAssigned?: boolean;
  compact?: boolean; // Smaller version for market
  onDragStart?: () => void;
}

/**
 * Draggable Player Card
 * Shows in the player panel, can be dragged onto formation
 */
export function DraggablePlayerCard({
  player,
  profile,
  fitScore,
  isAssigned = false,
  compact = false,
  onDragStart,
}: DraggablePlayerCardProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: player._id,
    disabled: isAssigned, // Can't drag if already assigned
    data: { player, profile }, // Pass data for drop handling
  });

  // Calculate age
  let age: number | undefined;
  if (player.dob) {
    const birthYear = new Date(player.dob).getFullYear();
    const currentYear = new Date().getFullYear();
    age = currentYear - birthYear;
  }

  const handleDragStart = () => {
    onDragStart?.();
  };

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onDragStart={handleDragStart}
      className={`
        bg-[#0f0f0f] rounded-sm border border-[#00d9ff]/20 ${compact ? "p-1.5" : "p-3"}
        ${isAssigned ? "opacity-50 cursor-not-allowed" : "cursor-grab active:cursor-grabbing hover:bg-[#1a1a1a] hover:border-[#00d9ff]/40 glow-cyan-hover"}
        ${isDragging ? "opacity-50" : ""}
        transition-all duration-200
      `}
    >
      <div className={`flex items-start justify-between ${compact ? "mb-0" : "mb-2"}`}>
        <div className="flex-1 min-w-0">
          <h3 className={`font-semibold text-white truncate ${compact ? "text-xs" : "text-sm"}`}>
            {player.name}
          </h3>
          <div className={`flex items-center gap-1.5 ${compact ? "mt-0.5" : "mt-1"}`}>
            <Badge variant="default" size={compact ? "xs" : "sm"}>
              {player.positions[0]}
            </Badge>
            {age && (
              <span className={`text-[#666666] tech-text ${compact ? "text-[10px]" : "text-xs"}`}>{age}y</span>
            )}
          </div>
        </div>
        {fitScore !== undefined && (
          <FitScoreBadge score={fitScore} size={compact ? "xs" : "sm"} />
        )}
      </div>
      
      {isAssigned && (
        <div className={`text-[#666666] tech-text ${compact ? "text-[10px] mt-1" : "text-xs mt-2"}`}>
          ✓ Already on pitch
        </div>
      )}
    </div>
  );
}

