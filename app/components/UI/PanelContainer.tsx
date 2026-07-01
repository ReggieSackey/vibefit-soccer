"use client";

import { useState, ReactNode, useRef, useEffect } from "react";
import { Minus, Maximize2, Users, ShoppingCart, MessageSquare, Layout } from "lucide-react";
import { ResizablePanel } from "./ResizablePanel";

// Center Panel Header Component with responsive icon switching
function CenterPanelHeader({
  header,
  headerIcon,
  isMinimized,
  onToggleMinimize,
}: {
  header?: ReactNode;
  headerIcon?: ReactNode;
  isMinimized: boolean;
  onToggleMinimize: () => void;
}) {
  const headerRef = useRef<HTMLDivElement>(null);
  const [showIconOnly, setShowIconOnly] = useState(false);
  const narrowThreshold = 400;

  useEffect(() => {
    if (!headerRef.current || isMinimized) return;

    const checkWidth = () => {
      const width = headerRef.current?.parentElement?.offsetWidth || 0;
      setShowIconOnly(width < narrowThreshold);
    };

    checkWidth();
    const resizeObserver = new ResizeObserver(checkWidth);
    if (headerRef.current.parentElement) {
      resizeObserver.observe(headerRef.current.parentElement);
    }

    return () => resizeObserver.disconnect();
  }, [isMinimized, narrowThreshold]);

  return (
    <div
      ref={headerRef}
      className="flex-shrink-0 flex items-center justify-between px-3 py-2 bg-[#111111] border-b border-[#00d9ff]/20"
    >
      {(header || headerIcon) && (
        <div className="flex-1 min-w-0 flex items-center gap-2">
          {showIconOnly && headerIcon ? (
            <div className="flex-shrink-0 text-[#00d9ff]" title={typeof header === 'string' ? header : "Starting XI"}>
              {headerIcon}
            </div>
          ) : (
            header && (
              <div className="flex-1 min-w-0 truncate text-white font-semibold">
                {header}
              </div>
            )
          )}
        </div>
      )}
      <button
        onClick={onToggleMinimize}
        className="p-1 hover:bg-[#1a1a1a] rounded-sm transition-colors text-[#b3b3b3] hover:text-[#00d9ff] flex-shrink-0 border border-transparent hover:border-[#00d9ff]/30"
        title={isMinimized ? "Expand" : "Minimize"}
      >
        {isMinimized ? (
          <Maximize2 size={16} />
        ) : (
          <Minus size={16} />
        )}
      </button>
    </div>
  );
}

interface PanelContainerProps {
  leftPanel: {
    content: ReactNode;
    defaultWidth: number;
    minWidth?: number;
    maxWidth?: number;
    header?: ReactNode;
    headerIcon?: ReactNode;
  };
  centerPanel: {
    content: ReactNode;
    minWidth?: number;
    header?: ReactNode;
    headerIcon?: ReactNode;
  };
  rightPanel: {
    content: ReactNode;
    defaultWidth: number;
    minWidth?: number;
    maxWidth?: number;
    header?: ReactNode;
    headerIcon?: ReactNode;
  };
  gap?: number; // Gap between panels in pixels
}

/**
 * Panel Container
 * Manages 3-panel layout with resizable panels and constant gaps
 */
export function PanelContainer({
  leftPanel,
  centerPanel,
  rightPanel,
  gap = 0, // Default no gap, but can be set
}: PanelContainerProps) {
  const [leftWidth, setLeftWidth] = useState(leftPanel.defaultWidth);
  const [rightWidth, setRightWidth] = useState(rightPanel.defaultWidth);
  const [isLeftMinimized, setIsLeftMinimized] = useState(false);
  const [isCenterMinimized, setIsCenterMinimized] = useState(false);
  const [isRightMinimized, setIsRightMinimized] = useState(false);

  return (
    <div className="flex flex-1 overflow-hidden" style={{ gap: `${gap || 8}px` }}>
      {/* Left Panel */}
      <ResizablePanel
        defaultWidth={leftWidth}
        minWidth={leftPanel.minWidth}
        maxWidth={leftPanel.maxWidth}
        side="both"
        onResize={setLeftWidth}
        header={leftPanel.header}
        headerIcon={leftPanel.headerIcon}
        isMinimized={isLeftMinimized}
        onToggleMinimize={() => setIsLeftMinimized(!isLeftMinimized)}
        className="flex-shrink-0 bg-gray-800/30 rounded-lg shadow-lg"
      >
        {leftPanel.content}
      </ResizablePanel>

      {/* Center Panel - Flexible but can be minimized */}
      <div
        ref={(el) => {
          if (el) {
            const currentWidth = el.offsetWidth;
            // Store width for icon switching logic
            (el as any).__currentWidth = currentWidth;
          }
        }}
        className={`flex flex-col min-w-0 overflow-hidden transition-all duration-200 relative bg-[#0f0f0f] rounded-sm border border-[#00d9ff]/20 grid-pattern ${
          isCenterMinimized ? "flex-shrink-0" : "flex-1"
        }`}
        style={{
          minWidth: isCenterMinimized ? 40 : (centerPanel.minWidth || 0),
          width: isCenterMinimized ? 40 : undefined,
        }}
      >
        {/* Resize Handle for Center Panel (left side) */}
        {!isCenterMinimized && (
          <div
            className="absolute top-0 bottom-0 -left-5 z-20 w-4 group cursor-w-resize"
            onMouseDown={(e) => {
              e.preventDefault();
              const startX = e.clientX;
              const startLeftWidth = leftWidth;
              
              const handleMouseMove = (e: MouseEvent) => {
                const delta = e.clientX - startX;
                const newLeftWidth = Math.max(
                  leftPanel.minWidth || 200,
                  Math.min(leftPanel.maxWidth || 500, startLeftWidth + delta)
                );
                setLeftWidth(newLeftWidth);
              };
              
              const handleMouseUp = () => {
                window.removeEventListener("mousemove", handleMouseMove);
                window.removeEventListener("mouseup", handleMouseUp);
              };
              
              window.addEventListener("mousemove", handleMouseMove);
              window.addEventListener("mouseup", handleMouseUp);
            }}
          >
            <div className="w-full h-full bg-transparent hover:bg-blue-500/30 transition-colors" />
          </div>
        )}

        {/* Center Panel Header */}
        <div className="flex-shrink-0 flex items-center justify-between px-3 py-2 bg-[#111111] border-b border-[#00d9ff]/20">
          {(centerPanel.header || centerPanel.headerIcon) && (
            <div className="flex-1 min-w-0 flex items-center gap-2">
              {centerPanel.headerIcon && (
                <div className="flex-shrink-0">
                  {centerPanel.headerIcon}
                </div>
              )}
              {centerPanel.header && (
                <div className="flex-1 min-w-0 truncate">
                  {centerPanel.header}
                </div>
              )}
            </div>
          )}
          <button
            onClick={() => setIsCenterMinimized(!isCenterMinimized)}
            className="p-1 hover:bg-[#1a1a1a] rounded-sm transition-colors text-[#b3b3b3] hover:text-[#00d9ff] flex-shrink-0 border border-transparent hover:border-[#00d9ff]/30"
            title={isCenterMinimized ? "Expand" : "Minimize"}
          >
            {isCenterMinimized ? (
              <Maximize2 size={16} />
            ) : (
              <Minus size={16} />
            )}
          </button>
        </div>

        {/* Center Panel Content */}
        {!isCenterMinimized && (
          <div className="flex-1 overflow-hidden">
            {centerPanel.content}
          </div>
        )}
      </div>

      {/* Right Panel */}
      <ResizablePanel
        defaultWidth={rightWidth}
        minWidth={rightPanel.minWidth}
        maxWidth={rightPanel.maxWidth}
        side="both"
        onResize={setRightWidth}
        header={rightPanel.header}
        headerIcon={rightPanel.headerIcon}
        isMinimized={isRightMinimized}
        onToggleMinimize={() => setIsRightMinimized(!isRightMinimized)}
        className="flex-shrink-0 bg-gray-800/30 rounded-lg shadow-lg"
      >
        {rightPanel.content}
      </ResizablePanel>
    </div>
  );
}

