"use client";

import { percentToSvg } from "@/app/lib/formations";
import { FitScoreBadge } from "../UI/FitScoreBadge";
import { useDraggable } from "@dnd-kit/core";

interface PlayerNodeProps {
  playerId: string;
  playerName: string;
  position: string;
  roleLabel?: string; // Tactical role label (e.g., "CF", "LW", "CB")
  fitScore?: number; // 0-1
  x: number; // 0-1 percentage
  y: number; // 0-1 percentage
  isDragging?: boolean;
  isSelected?: boolean;
}

/**
 * Player Node Component
 * Visual representation of a player on the pitch
 */
export function PlayerNode({
  playerId,
  playerName,
  position,
  roleLabel,
  fitScore = 0.5,
  x,
  y,
  isDragging: isDraggingProp = false,
  isSelected = false,
}: PlayerNodeProps) {
  // Make this player draggable
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: playerId,
  });
  
  // Convert percentage to SVG coordinates
  const { x: svgX, y: svgY } = percentToSvg(x, y);
  
  const isBeingDragged = isDragging || isDraggingProp;
  
  // Color based on fit score - tech aesthetic
  const getFillColor = (score: number) => {
    if (score >= 0.8) return "#00d9ff"; // cyan
    if (score >= 0.65) return "#0066ff"; // blue
    if (score >= 0.5) return "#7c3aed"; // purple
    if (score >= 0.35) return "#fbbf24"; // yellow
    return "#ef4444"; // red
  };

  const getStrokeColor = (score: number) => {
    if (score >= 0.8) return "#00d9ff"; // cyan
    if (score >= 0.65) return "#0066ff"; // blue
    if (score >= 0.5) return "#a78bfa"; // purple-light
    if (score >= 0.35) return "#fbbf24"; // yellow
    return "#ef4444"; // red
  };

  return (
    <g
      ref={setNodeRef as any}
      data-player-id={playerId}
      className="player-node cursor-grab active:cursor-grabbing"
      opacity={isBeingDragged ? 0.5 : 1}
      filter="url(#node-glow)"
      style={{ transition: 'all 0.2s ease' }}
      {...listeners}
      {...attributes}
    >
      {/* Selection ring - tech style */}
      {isSelected && (
        <circle
          cx={svgX}
          cy={svgY}
          r="52"
          fill="none"
          stroke="#00d9ff"
          strokeWidth="2"
          strokeDasharray="4,4"
          className="animate-pulse"
          opacity="0.8"
        />
      )}
      
      {/* Player circle - geometric tech style */}
      <rect
        x={svgX - 35}
        y={svgY - 35}
        width="70"
        height="70"
        rx="4"
        fill={getFillColor(fitScore)}
        fillOpacity="0.2"
        stroke={getStrokeColor(fitScore)}
        strokeWidth="2"
        className="transition-all duration-200"
      />
      <circle
        cx={svgX}
        cy={svgY}
        r="30"
        fill={getFillColor(fitScore)}
        fillOpacity="0.3"
        stroke={getStrokeColor(fitScore)}
        strokeWidth="2"
        className="transition-all duration-200"
      />
      
      {/* Player name (above node) - large and highly visible */}
      <text
        x={svgX}
        y={svgY - 70}
        textAnchor="middle"
        fill="#ffffff"
        fontSize="20"
        fontWeight="800"
        className="pointer-events-none select-none"
        style={{ 
          fontFamily: 'var(--font-inter), -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
          paintOrder: 'stroke',
          stroke: 'rgba(0, 0, 0, 0.95)',
          strokeWidth: '4px',
          strokeLinejoin: 'round',
          letterSpacing: '0.01em',
        }}
      >
        {playerName.split(' ').pop()} {/* Last name only */}
      </text>
      
      {/* Role label and fit score combined (below node) - on same line */}
      <foreignObject 
        x={svgX - 60} 
        y={svgY + 50} 
        width="120" 
        height="30"
        className="pointer-events-none"
      >
        <div className="flex items-center justify-center gap-2">
          <span
            className="text-white font-bold text-sm"
            style={{
              fontFamily: 'var(--font-inter), -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
              textShadow: '0 1px 3px rgba(0, 0, 0, 0.9), 0 0 2px rgba(0, 0, 0, 0.9)',
            }}
          >
            {roleLabel || position}
          </span>
          {fitScore !== undefined && (
            <>
              <span className="text-white/60">•</span>
              <FitScoreBadge score={fitScore} size="sm" />
            </>
          )}
        </div>
      </foreignObject>
    </g>
  );
}

