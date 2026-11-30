"use client";

import { useState, useRef, useCallback, useEffect, ReactNode } from "react";
import { ZoomIn, ZoomOut, RotateCcw } from "lucide-react";

interface ZoomablePitchProps {
  children: ReactNode;
  initialZoom?: number; // Defaults to 1.2 (slightly zoomed in); pass 1 to show the whole pitch
}

/**
 * Wrapper component that adds zoom and pan functionality to the pitch
 */
export function ZoomablePitch({ children, initialZoom = 1.2 }: ZoomablePitchProps) {
  const [zoom, setZoom] = useState(initialZoom); // Start slightly zoomed in for better readability
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const minZoom = 0.6;
  const maxZoom = 2.5;
  const zoomStep = 0.15;

  const handleZoomIn = useCallback(() => {
    setZoom((prev) => Math.min(prev + zoomStep, maxZoom));
  }, [maxZoom, zoomStep]);

  const handleZoomOut = useCallback(() => {
    setZoom((prev) => Math.max(prev - zoomStep, minZoom));
  }, [minZoom, zoomStep]);

  const handleReset = useCallback(() => {
    setZoom(initialZoom); // Reset to the starting zoom level
    setPanX(0);
    setPanY(0);
  }, [initialZoom]);

  // Track spacebar for panning and handle global mouse events for panning
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        setIsSpacePressed(true);
        // Only prevent default if we're in the zoomable container
        if (containerRef.current?.contains(document.activeElement)) {
          e.preventDefault();
        }
      }
    };
    
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false);
        setIsPanning(false);
      }
    };

    // Global mouse move handler for panning (works even if events are stopped)
    const handleGlobalMouseMove = (e: MouseEvent) => {
      if (isPanning) {
        const newPanX = e.clientX - panStart.x;
        const newPanY = e.clientY - panStart.y;
        setPanX(newPanX);
        setPanY(newPanY);
      }
    };

    // Global mouse up handler to stop panning
    const handleGlobalMouseUp = () => {
      if (isPanning) {
        setIsPanning(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('mousemove', handleGlobalMouseMove);
    window.addEventListener('mouseup', handleGlobalMouseUp);
    
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      window.removeEventListener('mouseup', handleGlobalMouseUp);
    };
  }, [isPanning, panStart]);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    // Don't pan if clicking on a button or interactive element
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('[role="button"]')) {
      return;
    }

    // Check if clicking on a draggable/droppable element
    // PlayerNode has: className="player-node cursor-grab", data-player-id
    // RoleSlot has: className="role-slot", data-role-id
    const isDraggableElement = 
      target.closest('.player-node') ||
      target.closest('.role-slot') ||
      target.closest('[data-player-id]') ||
      target.closest('[data-role-id]') ||
      target.closest('.cursor-grab') ||
      target.closest('.cursor-grabbing');
    
    // For left-click: only allow panning if:
    // 1. We're zoomed in (zoom > 1)
    // 2. NOT clicking on a draggable/droppable element
    // 3. NOT using spacebar (spacebar + click is handled separately)
    const isLeftClickOnEmptySpace = 
      e.button === 0 && 
      zoom > 1 && 
      !isDraggableElement && 
      !isSpacePressed &&
      !e.altKey && 
      !e.ctrlKey && 
      !e.metaKey;

    // Allow panning with:
    // - Left click on empty space (when zoomed)
    // - Middle mouse button (wheel click)
    // - Spacebar + left click
    // - Right mouse button
    // - Alt/Ctrl/Cmd + left click (when zoomed)
    const shouldPan = 
      isLeftClickOnEmptySpace ||
      e.button === 1 || // Middle mouse button
      (e.button === 0 && isSpacePressed) || // Spacebar + left click
      (e.button === 0 && zoom > 1 && (e.altKey || e.ctrlKey || e.metaKey)) || // Modifier + left click when zoomed
      e.button === 2; // Right mouse button

    if (shouldPan) {
      setIsPanning(true);
      // Store the initial mouse position and current pan offset
      setPanStart({ 
        x: e.clientX - panX, 
        y: e.clientY - panY 
      });
      e.preventDefault();
      e.stopPropagation();
      return false;
    }
  }, [panX, panY, isSpacePressed, zoom]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (isPanning) {
      // Calculate new pan position based on mouse movement
      const newPanX = e.clientX - panStart.x;
      const newPanY = e.clientY - panStart.y;
      setPanX(newPanX);
      setPanY(newPanY);
      e.preventDefault();
      e.stopPropagation();
      return false;
    }
  }, [isPanning, panStart]);

  const handleMouseUp = useCallback((e: React.MouseEvent) => {
    if (isPanning) {
      setIsPanning(false);
      e.preventDefault();
      e.stopPropagation();
    }
  }, [isPanning]);

  const handleWheel = useCallback((e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -zoomStep : zoomStep;
      setZoom((prev) => Math.max(minZoom, Math.min(maxZoom, prev + delta)));
    }
  }, [minZoom, maxZoom, zoomStep]);

  return (
    <div 
      ref={containerRef}
      className="relative w-full h-full overflow-hidden"
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onWheel={handleWheel}
      onContextMenu={(e) => e.preventDefault()} // Prevent right-click menu when panning
      style={{
        cursor: isPanning || isSpacePressed ? 'grabbing' : (zoom > 1 ? (isSpacePressed ? 'grabbing' : 'grab') : 'default'),
        userSelect: 'none' // Prevent text selection while panning
      }}
    >
      {/* Zoom Controls */}
      <div className="absolute top-2 right-2 z-10 flex flex-col gap-1 bg-[#111111] backdrop-blur-sm rounded-sm p-1 border border-[#00d9ff]/20 grid-pattern-dense">
        <button
          onClick={handleZoomIn}
          disabled={zoom >= maxZoom}
          className="p-1.5 hover:bg-white/10 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          title="Zoom In (Ctrl/Cmd + Scroll)"
        >
          <ZoomIn size={16} className="text-white" />
        </button>
        <button
          onClick={handleZoomOut}
          disabled={zoom <= minZoom}
          className="p-1.5 hover:bg-white/10 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          title="Zoom Out (Ctrl/Cmd + Scroll)"
        >
          <ZoomOut size={16} className="text-white" />
        </button>
        <div className="h-px bg-white/20 my-1" />
        <button
          onClick={handleReset}
          className="p-1.5 hover:bg-white/10 rounded transition-colors"
          title="Reset View"
        >
          <RotateCcw size={16} className="text-white" />
        </button>
      </div>

      {/* Panning Instructions */}
      {zoom > 1 && !isPanning && !isSpacePressed && (
        <div className="absolute bottom-2 left-2 z-10 bg-[#111111] backdrop-blur-sm rounded-sm px-2 py-1 text-xs text-[#b3b3b3] border border-[#00d9ff]/20 hud-indicator">
          <div className="flex items-center gap-2 tech-text">
            <span className="uppercase tracking-wider">Click and drag empty space to pan</span>
          </div>
        </div>
      )}
      
      {/* Active Panning Indicator */}
      {isPanning && (
        <div className="absolute bottom-2 left-2 z-10 bg-[#0066ff]/20 backdrop-blur-sm rounded-sm px-2 py-1 text-xs text-[#00d9ff] border border-[#0066ff]/50 hud-indicator">
          <span className="uppercase tracking-wider tech-text">Panning...</span>
        </div>
      )}

      {/* Zoom Level Indicator */}
      {zoom !== initialZoom && (
        <div className="absolute top-2 left-2 z-10 bg-gray-900/90 backdrop-blur-sm rounded px-2 py-1 text-xs text-gray-200 border border-white/20 shadow-lg">
          {Math.round(zoom * 100)}%
        </div>
      )}

      {/* Zoomable Content */}
      <div
        className="w-full h-full"
        style={{
          transform: `translate(${panX}px, ${panY}px) scale(${zoom})`,
          transformOrigin: '50% 50%',
          transition: isPanning ? 'none' : 'transform 0.15s ease-out',
          willChange: isPanning ? 'transform' : 'auto'
        }}
      >
        {children}
      </div>
    </div>
  );
}

