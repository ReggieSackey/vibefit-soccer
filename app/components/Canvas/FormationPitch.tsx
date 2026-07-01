"use client";

import { ReactNode } from "react";

interface FormationPitchProps {
  children?: ReactNode;
  width?: number;
  height?: number;
}

/**
 * SVG Football Pitch Component
 * Renders a professional-looking football pitch with markings
 */
export function FormationPitch({ 
  children, 
  width = 800, 
  height = 1200 
}: FormationPitchProps) {
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-full"
      preserveAspectRatio="xMidYMid meet"
      style={{ 
        display: 'block'
      }}
    >
      {/* Definitions */}
      <defs>
        {/* Grass pattern - subtle alternating stripes */}
        <pattern
          id="grass-stripes"
          width={width}
          height="100"
          patternUnits="userSpaceOnUse"
        >
          <rect width={width} height="50" fill="#2d5016" />
          <rect y="50" width={width} height="50" fill="#2a4d15" />
        </pattern>
        
        {/* Tech glow for player nodes */}
        <filter id="node-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur in="SourceAlpha" stdDeviation="2" result="blur" />
          <feOffset dx="0" dy="0" result="offsetblur" />
          <feFlood floodColor="#00d9ff" floodOpacity="0.3" />
          <feComposite in2="offsetblur" operator="in" />
          <feMerge>
            <feMergeNode />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Pitch background with grass stripes */}
      <rect width={width} height={height} fill="url(#grass-stripes)" />
      
      {/* Pitch markings - technical style */}
      <g stroke="rgba(255, 255, 255, 0.6)" strokeWidth="1.5" fill="none">
        {/* Outer boundary */}
        <rect x="50" y="50" width="700" height="1100" />
        
        {/* Center line */}
        <line x1="50" y1="600" x2="750" y2="600" />
        
        {/* Center circle */}
        <circle cx="400" cy="600" r="80" />
        <circle cx="400" cy="600" r="2" fill="rgba(255, 255, 255, 0.8)" />
        
        {/* Bottom penalty area */}
        <rect x="250" y="50" width="300" height="150" />
        
        {/* Bottom goal area */}
        <rect x="350" y="50" width="100" height="60" />
        
        {/* Bottom penalty spot */}
        <circle cx="400" cy="160" r="2" fill="rgba(255, 255, 255, 0.8)" />
        
        {/* Bottom penalty arc */}
        <path
          d="M 320 160 A 80 80 0 0 0 480 160"
          fill="none"
        />
        
        {/* Top penalty area */}
        <rect x="250" y="1000" width="300" height="150" />
        
        {/* Top goal area */}
        <rect x="350" y="1090" width="100" height="60" />
        
        {/* Top penalty spot */}
        <circle cx="400" cy="1040" r="2" fill="rgba(255, 255, 255, 0.8)" />
        
        {/* Top penalty arc */}
        <path
          d="M 320 1040 A 80 80 0 0 1 480 1040"
          fill="none"
        />
        
        {/* Corner arcs */}
        <path d="M 60 50 A 10 10 0 0 1 50 60" />
        <path d="M 740 50 A 10 10 0 0 0 750 60" />
        <path d="M 50 1140 A 10 10 0 0 1 60 1150" />
        <path d="M 750 1140 A 10 10 0 0 0 740 1150" />
      </g>
      
      {/* Goals */}
      <g stroke="rgba(255, 255, 255, 0.8)" strokeWidth="2" fill="none">
        {/* Bottom goal */}
        <rect x="340" y="30" width="120" height="20" />
        
        {/* Top goal */}
        <rect x="340" y="1150" width="120" height="20" />
      </g>
      
      {/* Children (player nodes, role slots, synergy lines) */}
      <g className="formation-elements">
        {children}
      </g>
    </svg>
  );
}

