"use client";

import { useState, useRef, useCallback, useEffect, ReactNode } from "react";
import { ChevronLeft, ChevronRight, Minus, Maximize2, Users, ShoppingCart, MessageSquare, Layout } from "lucide-react";

interface ResizablePanelProps {
  children: ReactNode;
  defaultWidth: number; // in pixels
  minWidth?: number;
  maxWidth?: number;
  side: "left" | "right" | "center" | "both"; // Which side(s) the resize handle is on
  onResize?: (width: number) => void;
  className?: string;
  header?: ReactNode;
  isMinimized?: boolean;
  onToggleMinimize?: () => void;
  headerIcon?: ReactNode; // Icon to show when narrow
  narrowThreshold?: number; // Width below which to show icon instead of text
}

/**
 * Resizable Panel Component
 * Supports horizontal resizing and minimize/maximize functionality
 */
export function ResizablePanel({
  children,
  defaultWidth,
  minWidth = 200,
  maxWidth = 800,
  side,
  onResize,
  className = "",
  header,
  isMinimized = false,
  onToggleMinimize,
  headerIcon,
  narrowThreshold = 250,
}: ResizablePanelProps) {
  const [width, setWidth] = useState(defaultWidth);
  const [isResizing, setIsResizing] = useState(false);
  const [startX, setStartX] = useState(0);
  const [startWidth, setStartWidth] = useState(defaultWidth);
  const [resizeHandleSide, setResizeHandleSide] = useState<"left" | "right">("right");
  const panelRef = useRef<HTMLDivElement>(null);

  // Handle resize during drag
  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      const delta = resizeHandleSide === "right" 
        ? startX - e.clientX  // Right handle: dragging left increases width
        : e.clientX - startX; // Left handle: dragging right increases width
      
      const newWidth = Math.max(minWidth, Math.min(maxWidth, startWidth + delta));
      setWidth(newWidth);
      onResize?.(newWidth);
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isResizing, startX, startWidth, minWidth, maxWidth, resizeHandleSide, onResize]);

  // Reset width when defaultWidth changes
  useEffect(() => {
    setWidth(defaultWidth);
  }, [defaultWidth]);

  const minimizedWidth = 40; // Width when minimized (just enough for the header)

  return (
    <div
      ref={panelRef}
      className={`relative flex flex-col ${className}`}
      style={{
        width: isMinimized ? minimizedWidth : width,
        minWidth: isMinimized ? minimizedWidth : minWidth,
        maxWidth: isMinimized ? minimizedWidth : maxWidth,
        transition: isResizing ? "none" : "width 0.2s ease-out",
      }}
    >
      {/* Resize Handles */}
      {!isMinimized && (
        <>
          {/* Right Handle */}
          {(side === "right" || side === "both") && (
            <div
              className="absolute top-0 bottom-0 -right-5 z-30 w-4 group"
              onMouseDown={(e) => {
                e.preventDefault();
                setIsResizing(true);
                setStartX(e.clientX);
                setStartWidth(width);
                setResizeHandleSide("right");
              }}
              style={{ cursor: "w-resize" }}
            >
              <div
                className={`w-full h-full transition-colors rounded-sm ${
                  isResizing && resizeHandleSide === "right"
                    ? "bg-[#00d9ff]/80 glow-cyan" 
                    : "bg-transparent hover:bg-[#00d9ff]/40"
                }`}
              />
            </div>
          )}
          
          {/* Left Handle */}
          {(side === "left" || side === "both") && (
            <div
              className="absolute top-0 bottom-0 -left-5 z-30 w-4 group"
              onMouseDown={(e) => {
                e.preventDefault();
                setIsResizing(true);
                setStartX(e.clientX);
                setStartWidth(width);
                setResizeHandleSide("left");
              }}
              style={{ cursor: "e-resize" }}
            >
              <div
                className={`w-full h-full transition-colors rounded-sm ${
                  isResizing && resizeHandleSide === "left"
                    ? "bg-[#00d9ff]/80 glow-cyan" 
                    : "bg-transparent hover:bg-[#00d9ff]/40"
                }`}
              />
            </div>
          )}
        </>
      )}

      {/* Panel Content */}
      <div className="flex flex-col h-full overflow-hidden">
        {/* Header */}
        {(header || onToggleMinimize || headerIcon) && (
          <div className="flex-shrink-0 flex items-center justify-between px-3 py-2 bg-gray-800/50 border-b border-white/10">
            {(header || headerIcon) && (
              <div className="flex-1 min-w-0 flex items-center gap-2">
                {width < narrowThreshold && headerIcon ? (
                  <div className="flex-shrink-0" title={typeof header === 'string' ? header : undefined}>
                    {headerIcon}
                  </div>
                ) : (
                  header && (
                    <div className="flex-1 min-w-0 truncate">
                      {header}
                    </div>
                  )
                )}
              </div>
            )}
            {onToggleMinimize && (
              <button
                onClick={onToggleMinimize}
                className="p-1 hover:bg-white/10 rounded transition-colors text-gray-400 hover:text-white flex-shrink-0"
                title={isMinimized ? "Expand" : "Minimize"}
              >
                {isMinimized ? (
                  side === "left" ? <ChevronRight size={16} /> : <ChevronLeft size={16} />
                ) : (
                  <Minus size={16} />
                )}
              </button>
            )}
          </div>
        )}

        {/* Content */}
        <div className={`flex-1 overflow-hidden ${isMinimized ? "hidden" : ""}`}>
          {children}
        </div>
      </div>
    </div>
  );
}

