"use client";

import { percentToSvg } from "@/app/lib/formations";
import { useDroppable } from "@dnd-kit/core";

interface RoleSlotProps {
  roleId: string;
  label: string;
  x: number; // 0-1 percentage
  y: number; // 0-1 percentage
  isEmpty: boolean;
  isHighlighted?: boolean;
}

/**
 * Role Slot Component
 * Shows empty position slots on the formation
 */
export function RoleSlot({ 
  roleId, 
  label, 
  x, 
  y, 
  isEmpty,
  isHighlighted = false 
}: RoleSlotProps) {
  // Make this slot droppable
  const { setNodeRef, isOver } = useDroppable({
    id: roleId,
  });
  
  // Convert percentage to SVG coordinates
  const { x: svgX, y: svgY } = percentToSvg(x, y);
  
  // Highlight if hovering during drag
  const shouldHighlight = isHighlighted || isOver;
  
  return (
    <g data-role-id={roleId} className="role-slot" ref={setNodeRef as any}>
      {/* Slot - tech geometric style */}
      <rect
        x={svgX - 40}
        y={svgY - 40}
        width="80"
        height="80"
        rx="2"
        fill={
          shouldHighlight 
            ? "rgba(0, 217, 255, 0.2)" 
            : isEmpty 
              ? "rgba(0, 217, 255, 0.05)" 
              : "rgba(0, 217, 255, 0.1)"
        }
        stroke={shouldHighlight ? "#00d9ff" : "rgba(0, 217, 255, 0.4)"}
        strokeWidth={shouldHighlight ? "2" : "1"}
        strokeDasharray={isEmpty ? "4,4" : "0"}
        className="transition-all duration-200"
      />
      <circle
        cx={svgX}
        cy={svgY}
        r="30"
        fill="none"
        stroke={shouldHighlight ? "#00d9ff" : "rgba(0, 217, 255, 0.3)"}
        strokeWidth="1"
        strokeDasharray={isEmpty ? "3,3" : "0"}
        className="transition-all duration-200"
      />
      
      {/* Role label (below slot) - only show when empty */}
      {isEmpty && (
        <text
          x={svgX}
          y={svgY + 65}
          textAnchor="middle"
          fill="#ffffff"
          fontSize="13"
          fontWeight="700"
          className="pointer-events-none select-none"
          style={{
            fontFamily: 'var(--font-inter), -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
            paintOrder: 'stroke',
            stroke: 'rgba(0, 0, 0, 0.9)',
            strokeWidth: '3px',
            strokeLinejoin: 'round',
            letterSpacing: '0.02em',
          }}
        >
          {label}
        </text>
      )}
      
      {/* Empty state indicator - tech style */}
      {isEmpty && (
        <text
          x={svgX}
          y={svgY + 8}
          textAnchor="middle"
          fill="rgba(0, 217, 255, 0.5)"
          fontSize="28"
          className="pointer-events-none select-none"
          style={{
            fontFamily: 'var(--font-inter), -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
            fontWeight: '300',
          }}
        >
          +
        </text>
      )}
    </g>
  );
}

