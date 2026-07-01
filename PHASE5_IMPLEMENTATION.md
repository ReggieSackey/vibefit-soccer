# Phase 5: Canvas UI - Implementation Plan

## Overview

Phase 5 builds the **visual canvas interface** - an interactive formation board where users can drag players, see fit scores, analyze tactics, and build teams visually.

**Complexity**: HIGH (UI-heavy, drag-and-drop, real-time updates)  
**Estimated Time**: 12-16 hours across multiple sessions  
**Approach**: Build incrementally, test each chunk before moving forward

---

## Architecture Decision

### Tech Stack
- **Next.js 14** - Server components + client components
- **React 18** - UI framework
- **TailwindCSS** - Styling (already configured)
- **Convex React** - Real-time data (`useQuery`, `useMutation`)
- **@dnd-kit** - Modern drag-and-drop library
- **Framer Motion** (optional) - Animations

### Component Structure
```
app/
├── canvas/
│   └── page.tsx                    // Main canvas page
├── components/
│   ├── Canvas/
│   │   ├── FormationPitch.tsx      // SVG pitch with formations
│   │   ├── PlayerNode.tsx          // Draggable player on pitch
│   │   ├── RoleSlot.tsx            // Empty role slot (drop target)
│   │   └── SynergyLine.tsx         // Connection between players
│   ├── Panels/
│   │   ├── PlayerPanel.tsx         // Left: player search/list
│   │   ├── TacticalPanel.tsx       // Right: formation/tactics
│   │   └── AnalysisPanel.tsx       // Bottom: team analysis
│   ├── Player/
│   │   ├── PlayerCard.tsx          // Compact player card
│   │   ├── PlayerModal.tsx         // Detailed player view
│   │   └── VibeRadar.tsx           // Radar chart for vibes
│   └── UI/
│       ├── Badge.tsx               // Reusable badge
│       ├── FitScoreBadge.tsx       // Color-coded fit score
│       └── Button.tsx              // Styled button
```

---

## Task Breakdown (30 Chunks)

### 🟢 Phase 5.1: Foundation (Chunks 1-5)

#### ✅ Chunk 1: Project Setup & Dependencies
**Complexity**: Easy | **Time**: 15 min | **Dependencies**: None

**Tasks**:
- Install `@dnd-kit/core` and `@dnd-kit/utilities`
- Install `framer-motion` (optional)
- Create folder structure

**Files to Create**:
- `app/components/Canvas/` (folder)
- `app/components/Panels/` (folder)
- `app/components/Player/` (folder)
- `app/components/UI/` (folder)

**Test**: Folders exist, packages installed

---

#### ✅ Chunk 2: Basic Canvas Page Layout
**Complexity**: Easy | **Time**: 30 min | **Dependencies**: Chunk 1

**Tasks**:
- Create `/canvas` route
- Set up 3-column layout (player panel, canvas, tactical panel)
- Add header with title and action buttons
- Make responsive (stack on mobile)

**Files to Create**:
- `app/canvas/page.tsx`

**Test**: Page loads, layout displays correctly on desktop and mobile

**Implementation Notes**:
```tsx
// app/canvas/page.tsx
"use client";

export default function CanvasPage() {
  return (
    <div className="h-screen flex flex-col bg-gray-900 text-white">
      {/* Header */}
      <header className="bg-gray-800 border-b border-gray-700 p-4">
        <div className="flex justify-between items-center">
          <h1 className="text-2xl font-bold">VibeFit Canvas</h1>
          <div className="flex gap-2">
            <button className="px-4 py-2 bg-blue-600 rounded">Save</button>
            <button className="px-4 py-2 bg-gray-700 rounded">Share</button>
          </div>
        </div>
      </header>
      
      {/* Main Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left: Player Panel */}
        <div className="w-80 bg-gray-800 border-r border-gray-700 overflow-y-auto">
          <div className="p-4">Player Panel</div>
        </div>
        
        {/* Center: Canvas */}
        <div className="flex-1 bg-gray-900 overflow-auto">
          <div className="p-4">Canvas Area</div>
        </div>
        
        {/* Right: Tactical Panel */}
        <div className="w-80 bg-gray-800 border-l border-gray-700 overflow-y-auto">
          <div className="p-4">Tactical Panel</div>
        </div>
      </div>
    </div>
  );
}
```

---

#### ✅ Chunk 3: Reusable UI Components
**Complexity**: Easy | **Time**: 30 min | **Dependencies**: Chunk 1

**Tasks**:
- Create `Badge` component (for vibe tags)
- Create `FitScoreBadge` component (color-coded)
- Create styled `Button` component

**Files to Create**:
- `app/components/UI/Badge.tsx`
- `app/components/UI/FitScoreBadge.tsx`
- `app/components/UI/Button.tsx`

**Test**: Components render with different props, colors update correctly

**Implementation Notes**:
```tsx
// app/components/UI/FitScoreBadge.tsx
interface FitScoreBadgeProps {
  score: number; // 0-1
  size?: "sm" | "md" | "lg";
}

export function FitScoreBadge({ score, size = "md" }: FitScoreBadgeProps) {
  const percentage = Math.round(score * 100);
  
  // Color based on fit
  const color = 
    score >= 0.8 ? "bg-green-500" :
    score >= 0.65 ? "bg-blue-500" :
    score >= 0.5 ? "bg-yellow-500" :
    score >= 0.35 ? "bg-orange-500" :
    "bg-red-500";
  
  const sizes = {
    sm: "text-xs px-2 py-1",
    md: "text-sm px-3 py-1",
    lg: "text-base px-4 py-2",
  };
  
  return (
    <span className={`${color} ${sizes[size]} rounded-full font-bold text-white`}>
      {percentage}%
    </span>
  );
}
```

---

#### ✅ Chunk 4: Formation Data & Constants
**Complexity**: Medium | **Time**: 45 min | **Dependencies**: None

**Tasks**:
- Create formation coordinates for common formations
- Define formation constants (3-4-3, 4-3-3, 4-4-2, etc.)
- Calculate relative positions for SVG

**Files to Create**:
- `app/lib/formations.ts`

**Test**: Formation data is complete and positions are sensible

**Implementation Notes**:
```typescript
// app/lib/formations.ts
export interface FormationPosition {
  roleId: string;
  label: string;
  x: number; // 0-1 (percentage of pitch width)
  y: number; // 0-1 (percentage of pitch height)
}

export interface Formation {
  id: string;
  name: string;
  shape: string; // e.g., "3-4-3"
  positions: FormationPosition[];
}

export const FORMATIONS: Record<string, Formation> = {
  "3-4-3": {
    id: "3-4-3",
    name: "3-4-3 (Amorim)",
    shape: "3-4-3",
    positions: [
      // Back 3
      { roleId: "lcb", label: "LCB", x: 0.2, y: 0.25 },
      { roleId: "cb", label: "CB", x: 0.2, y: 0.5 },
      { roleId: "rcb", label: "RCB", x: 0.2, y: 0.75 },
      // Midfield 4
      { roleId: "lwb", label: "LWB", x: 0.4, y: 0.1 },
      { roleId: "lcm", label: "LCM", x: 0.5, y: 0.35 },
      { roleId: "rcm", label: "RCM", x: 0.5, y: 0.65 },
      { roleId: "rwb", label: "RWB", x: 0.4, y: 0.9 },
      // Front 3
      { roleId: "lw", label: "LW", x: 0.75, y: 0.2 },
      { roleId: "cf", label: "CF", x: 0.85, y: 0.5 },
      { roleId: "rw", label: "RW", x: 0.75, y: 0.8 },
    ],
  },
  // Add more formations...
};

export function getFormation(id: string): Formation | undefined {
  return FORMATIONS[id];
}
```

---

#### ✅ Chunk 5: Fetch Tactic from Convex
**Complexity**: Easy | **Time**: 20 min | **Dependencies**: Chunk 2

**Tasks**:
- Use `useQuery` to fetch Amorim tactic
- Display formation name in header
- Handle loading/error states

**Files to Modify**:
- `app/canvas/page.tsx`

**Test**: Tactic loads from Convex, displays in UI

**Implementation Notes**:
```tsx
"use client";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

export default function CanvasPage() {
  const tactics = useQuery(api.tactics.list, {});
  const tactic = tactics?.[0]; // Default to first (Amorim)
  
  if (!tactics) return <div>Loading...</div>;
  
  return (
    <div className="h-screen flex flex-col bg-gray-900 text-white">
      <header className="bg-gray-800 border-b border-gray-700 p-4">
        <h1 className="text-2xl font-bold">
          {tactic?.name || "VibeFit Canvas"}
        </h1>
      </header>
      {/* ... rest of layout */}
    </div>
  );
}
```

---

### 🟡 Phase 5.2: Canvas Core (Chunks 6-12)

#### ✅ Chunk 6: SVG Football Pitch
**Complexity**: Medium | **Time**: 1 hour | **Dependencies**: Chunk 4

**Tasks**:
- Create SVG pitch with grass pattern
- Add pitch markings (center circle, boxes, etc.)
- Make responsive (viewBox for scaling)
- Add grid/coordinates for debugging

**Files to Create**:
- `app/components/Canvas/FormationPitch.tsx`

**Test**: Pitch renders correctly, scales on window resize

**Implementation Notes**:
```tsx
// app/components/Canvas/FormationPitch.tsx
"use client";
import { ReactNode } from "react";

interface FormationPitchProps {
  children?: ReactNode;
}

export function FormationPitch({ children }: FormationPitchProps) {
  return (
    <svg
      viewBox="0 0 1000 600"
      className="w-full h-full"
      style={{ backgroundColor: "#2d5016" }}
    >
      {/* Grass pattern */}
      <defs>
        <pattern id="grass" width="40" height="40" patternUnits="userSpaceOnUse">
          <rect width="40" height="40" fill="#2d5016" />
          <rect width="40" height="40" fill="#275014" opacity="0.5" />
        </pattern>
      </defs>
      <rect width="1000" height="600" fill="url(#grass)" />
      
      {/* Pitch markings */}
      <g stroke="white" strokeWidth="2" fill="none">
        {/* Outer lines */}
        <rect x="50" y="50" width="900" height="500" />
        
        {/* Center line */}
        <line x1="500" y1="50" x2="500" y2="550" />
        
        {/* Center circle */}
        <circle cx="500" cy="300" r="80" />
        
        {/* Penalty boxes */}
        <rect x="50" y="175" width="150" height="250" />
        <rect x="800" y="175" width="150" height="250" />
        
        {/* Goal boxes */}
        <rect x="50" y="250" width="60" height="100" />
        <rect x="890" y="250" width="60" height="100" />
      </g>
      
      {/* Player nodes rendered here */}
      {children}
    </svg>
  );
}
```

---

#### ✅ Chunk 7: Role Slots (Drop Targets)
**Complexity**: Medium | **Time**: 1 hour | **Dependencies**: Chunk 6

**Tasks**:
- Create `RoleSlot` component
- Position slots based on formation data
- Style empty vs filled slots
- Add role label on hover

**Files to Create**:
- `app/components/Canvas/RoleSlot.tsx`

**Test**: Slots appear in correct formation positions

**Implementation Notes**:
```tsx
// app/components/Canvas/RoleSlot.tsx
interface RoleSlotProps {
  roleId: string;
  label: string;
  x: number; // 0-1
  y: number; // 0-1
  isEmpty: boolean;
  onDrop?: (roleId: string) => void;
}

export function RoleSlot({ roleId, label, x, y, isEmpty }: RoleSlotProps) {
  // Convert percentage to SVG coordinates
  const svgX = 50 + (x * 900);
  const svgY = 50 + (y * 500);
  
  return (
    <g data-role-id={roleId}>
      {/* Slot circle */}
      <circle
        cx={svgX}
        cy={svgY}
        r="30"
        fill={isEmpty ? "rgba(255,255,255,0.2)" : "rgba(59,130,246,0.3)"}
        stroke="white"
        strokeWidth="2"
        strokeDasharray={isEmpty ? "5,5" : "0"}
      />
      
      {/* Role label */}
      <text
        x={svgX}
        y={svgY + 50}
        textAnchor="middle"
        fill="white"
        fontSize="12"
        fontWeight="bold"
      >
        {label}
      </text>
    </g>
  );
}
```

---

#### ✅ Chunk 8: Player Node Component
**Complexity**: Medium | **Time**: 1 hour | **Dependencies**: Chunk 3, 7

**Tasks**:
- Create `PlayerNode` component
- Display player name, position, fit score
- Add avatar/icon placeholder
- Style based on fit score (color)

**Files to Create**:
- `app/components/Canvas/PlayerNode.tsx`

**Test**: Player nodes render with correct info and styling

**Implementation Notes**:
```tsx
// app/components/Canvas/PlayerNode.tsx
import { FitScoreBadge } from "../UI/FitScoreBadge";

interface PlayerNodeProps {
  playerId: string;
  playerName: string;
  position: string;
  fitScore: number; // 0-1
  x: number; // SVG coordinates
  y: number;
  isDragging?: boolean;
}

export function PlayerNode({
  playerName,
  position,
  fitScore,
  x,
  y,
  isDragging = false,
}: PlayerNodeProps) {
  const fitColor =
    fitScore >= 0.8 ? "#22c55e" :
    fitScore >= 0.65 ? "#3b82f6" :
    fitScore >= 0.5 ? "#eab308" :
    fitScore >= 0.35 ? "#f97316" :
    "#ef4444";
  
  return (
    <g
      transform={`translate(${x}, ${y})`}
      opacity={isDragging ? 0.5 : 1}
      style={{ cursor: "grab" }}
    >
      {/* Player circle */}
      <circle
        r="35"
        fill={fitColor}
        stroke="white"
        strokeWidth="3"
      />
      
      {/* Player name */}
      <text
        y="-45"
        textAnchor="middle"
        fill="white"
        fontSize="14"
        fontWeight="bold"
      >
        {playerName}
      </text>
      
      {/* Position */}
      <text
        y="5"
        textAnchor="middle"
        fill="white"
        fontSize="12"
        fontWeight="bold"
      >
        {position}
      </text>
      
      {/* Fit score badge */}
      <foreignObject x="-30" y="40" width="60" height="25">
        <div className="flex justify-center">
          <FitScoreBadge score={fitScore} size="sm" />
        </div>
      </foreignObject>
    </g>
  );
}
```

---

#### ✅ Chunk 9: Static Formation Display
**Complexity**: Easy | **Time**: 30 min | **Dependencies**: Chunk 6, 7, 8

**Tasks**:
- Combine pitch + slots + players
- Display Amorim formation with role slots
- Add mock player data for testing

**Files to Modify**:
- `app/canvas/page.tsx`

**Test**: Formation displays correctly with slots and sample players

---

#### ✅ Chunk 10: Canvas State Management
**Complexity**: Medium | **Time**: 45 min | **Dependencies**: Chunk 9

**Tasks**:
- Create canvas state (placements)
- Store player-to-role mappings
- Add helper functions (placePlayer, removePlayer)
- Initialize from Convex canvas or empty

**Files to Create**:
- `app/hooks/useCanvasState.ts`

**Test**: State updates correctly when players are placed/removed

**Implementation Notes**:
```tsx
// app/hooks/useCanvasState.ts
import { useState } from "react";

export interface Placement {
  roleId: string;
  profileId: string | null;
  fitScore?: number;
}

export function useCanvasState(initialPlacements: Placement[] = []) {
  const [placements, setPlacements] = useState<Placement[]>(initialPlacements);
  
  const placePlayer = (roleId: string, profileId: string, fitScore?: number) => {
    setPlacements(prev =>
      prev.map(p =>
        p.roleId === roleId
          ? { ...p, profileId, fitScore }
          : p
      )
    );
  };
  
  const removePlayer = (roleId: string) => {
    setPlacements(prev =>
      prev.map(p =>
        p.roleId === roleId
          ? { ...p, profileId: null, fitScore: undefined }
          : p
      )
    );
  };
  
  const getPlacement = (roleId: string) => {
    return placements.find(p => p.roleId === roleId);
  };
  
  return {
    placements,
    placePlayer,
    removePlayer,
    getPlacement,
  };
}
```

---

#### ✅ Chunk 11: Drag-and-Drop Setup (@dnd-kit)
**Complexity**: Hard | **Time**: 2 hours | **Dependencies**: Chunk 8, 10

**Tasks**:
- Set up `DndContext` from @dnd-kit
- Make `PlayerNode` draggable
- Make `RoleSlot` droppable
- Handle drag events (onDragEnd)
- Update canvas state on drop

**Files to Modify**:
- `app/canvas/page.tsx`
- `app/components/Canvas/PlayerNode.tsx`
- `app/components/Canvas/RoleSlot.tsx`

**Test**: Players can be dragged onto slots, state updates

**Implementation Notes**:
```tsx
// Key concepts:
// 1. Wrap canvas in <DndContext>
// 2. Wrap draggable items in <Draggable>
// 3. Wrap drop targets in <Droppable>
// 4. Handle onDragEnd to update state

import {
  DndContext,
  DragEndEvent,
  useDraggable,
  useDroppable,
} from "@dnd-kit/core";

function onDragEnd(event: DragEndEvent) {
  const { active, over } = event;
  
  if (over) {
    const profileId = active.id as string;
    const roleId = over.id as string;
    
    // Calculate fit score for this placement
    // placePlayer(roleId, profileId, fitScore);
  }
}
```

---

#### ✅ Chunk 12: Drag Preview & Visual Feedback
**Complexity**: Medium | **Time**: 45 min | **Dependencies**: Chunk 11

**Tasks**:
- Add drag overlay (ghost of dragged player)
- Highlight valid drop targets on drag
- Show "invalid" cursor for bad drops
- Animate drop transitions

**Files to Modify**:
- `app/canvas/page.tsx`

**Test**: Drag feels smooth, visual feedback is clear

---

### 🟠 Phase 5.3: Player Panel (Chunks 13-17)

#### ✅ Chunk 13: Player List from Convex
**Complexity**: Easy | **Time**: 30 min | **Dependencies**: Chunk 5

**Tasks**:
- Fetch players with vibes from Convex
- Display in scrollable list
- Show basic info (name, position, fit)

**Files to Create**:
- `app/components/Panels/PlayerPanel.tsx`

**Test**: Players load and display correctly

---

#### ✅ Chunk 14: Player Card Component
**Complexity**: Medium | **Time**: 45 min | **Dependencies**: Chunk 3, 13

**Tasks**:
- Create compact `PlayerCard`
- Show name, position, top vibe badges
- Show fit score for selected role
- Make draggable (integrate with DnD)

**Files to Create**:
- `app/components/Player/PlayerCard.tsx`

**Test**: Cards display player info, can be dragged

---

#### ✅ Chunk 15: Player Search & Filter
**Complexity**: Medium | **Time**: 1 hour | **Dependencies**: Chunk 13

**Tasks**:
- Add search input (filter by name)
- Add position filter dropdown
- Add vibe tag filter (checkboxes)
- Update list based on filters

**Files to Modify**:
- `app/components/Panels/PlayerPanel.tsx`

**Test**: Filters work, list updates correctly

---

#### ✅ Chunk 16: Sort by Fit Score
**Complexity**: Easy | **Time**: 20 min | **Dependencies**: Chunk 15

**Tasks**:
- Add "Sort by" dropdown
- Sort options: Fit (high-low), Name (A-Z)
- Calculate fit for selected role
- Update sort when role selected on canvas

**Files to Modify**:
- `app/components/Panels/PlayerPanel.tsx`

**Test**: Sorting works, fit scores calculated correctly

---

#### ✅ Chunk 17: "Best Fit" Button per Role
**Complexity**: Medium | **Time**: 45 min | **Dependencies**: Chunk 11, 16

**Tasks**:
- Add button to each role slot
- Click to auto-fill with best available player
- Use `api.fitness.findBestPlayersForRole`
- Animate player placement

**Files to Modify**:
- `app/components/Canvas/RoleSlot.tsx`

**Test**: Auto-fill places correct player, fit score shown

---

### 🔴 Phase 5.4: Tactical Panel (Chunks 18-21)

#### ✅ Chunk 18: Formation Selector
**Complexity**: Easy | **Time**: 30 min | **Dependencies**: Chunk 4

**Tasks**:
- Add dropdown to select formation
- Load formations from constants
- Switch formation (preserve placements if possible)
- Update canvas layout

**Files to Create**:
- `app/components/Panels/TacticalPanel.tsx`

**Test**: Formation switches correctly

---

#### ✅ Chunk 19: Manager Presets
**Complexity**: Easy | **Time**: 20 min | **Dependencies**: Chunk 5, 18

**Tasks**:
- List available tactics from Convex
- Click to load tactic (formation + sliders)
- Update canvas and tactical sliders

**Files to Modify**:
- `app/components/Panels/TacticalPanel.tsx`

**Test**: Selecting a manager loads their tactic

---

#### ✅ Chunk 20: Tactical Sliders
**Complexity**: Medium | **Time**: 45 min | **Dependencies**: Chunk 19

**Tasks**:
- Create slider component (reusable)
- Add 4 sliders (press, directness, width, restDefenseRisk)
- Update values on change
- Recalculate fit scores when sliders change

**Files to Modify**:
- `app/components/Panels/TacticalPanel.tsx`

**Test**: Sliders work, fit scores update

---

#### ✅ Chunk 21: Save/Load Canvas
**Complexity**: Medium | **Time**: 1 hour | **Dependencies**: Chunk 10, 20

**Tasks**:
- Add "Save Canvas" button
- Create mutation to save to Convex
- Load saved canvas on page load
- Show save success/error toast

**Files to Modify**:
- `app/canvas/page.tsx`

**Test**: Canvas saves and loads correctly

---

### 🟣 Phase 5.5: Analysis & Extras (Chunks 22-30)

#### ✅ Chunk 22: Overall Team Fit Score
**Complexity**: Easy | **Time**: 20 min | **Dependencies**: Chunk 10

**Tasks**:
- Calculate average fit across all placements
- Display in header or analysis panel
- Color-code (green/yellow/red)

**Files to Create**:
- `app/components/Panels/AnalysisPanel.tsx`

**Test**: Team fit calculates correctly

---

#### ✅ Chunk 23: Position-by-Position Breakdown
**Complexity**: Medium | **Time**: 45 min | **Dependencies**: Chunk 22

**Tasks**:
- List all roles with fit scores
- Show empty roles as warnings
- Click role to highlight on canvas
- Show suggested improvements

**Files to Modify**:
- `app/components/Panels/AnalysisPanel.tsx`

**Test**: Breakdown displays correctly

---

#### ✅ Chunk 24: Team Strengths/Weaknesses
**Complexity**: Medium | **Time**: 1 hour | **Dependencies**: Chunk 22

**Tasks**:
- Identify team vibes (aggregate player vibes)
- List strengths (vibes > 0.6 average)
- List weaknesses (vibes < 0.4 average)
- Suggest players to address weaknesses

**Files to Modify**:
- `app/components/Panels/AnalysisPanel.tsx`

**Test**: Strengths and weaknesses identified correctly

---

#### ✅ Chunk 25: Synergy Lines (Visual)
**Complexity**: Hard | **Time**: 1.5 hours | **Dependencies**: Chunk 8

**Tasks**:
- Calculate synergies between adjacent players
- Draw SVG lines between nodes
- Color lines by synergy (green/gray/red)
- Add thickness based on strength
- Show synergy factors on hover

**Files to Create**:
- `app/components/Canvas/SynergyLine.tsx`

**Test**: Lines draw correctly, colors/thickness accurate

---

#### ✅ Chunk 26: Player Detail Modal
**Complexity**: Medium | **Time**: 1 hour | **Dependencies**: Chunk 8

**Tasks**:
- Click player to open modal
- Show full vibe profile
- Show fit breakdown for current role
- Show alternative roles

**Files to Create**:
- `app/components/Player/PlayerModal.tsx`

**Test**: Modal opens, displays full player data

---

#### ✅ Chunk 27: Vibe Radar Chart
**Complexity**: Hard | **Time**: 1.5 hours | **Dependencies**: Chunk 26

**Tasks**:
- Create radar chart component
- Plot player vibes on 14 axes
- Overlay role expectations
- Make interactive (hover for values)

**Files to Create**:
- `app/components/Player/VibeRadar.tsx`

**Test**: Radar chart displays correctly

---

#### ✅ Chunk 28: Share Canvas (URL)
**Complexity**: Medium | **Time**: 45 min | **Dependencies**: Chunk 21

**Tasks**:
- Generate shareable URL (canvas ID)
- Copy to clipboard
- Load canvas from URL param
- Show "Viewing shared canvas" toast

**Files to Modify**:
- `app/canvas/page.tsx`

**Test**: Canvas can be shared and loaded via URL

---

#### ✅ Chunk 29: Export to Image
**Complexity**: Hard | **Time**: 1 hour | **Dependencies**: Chunk 6

**Tasks**:
- Use `html-to-image` library
- Capture canvas as PNG
- Download image
- Add VibeFit watermark

**Files to Modify**:
- `app/canvas/page.tsx`

**Test**: Image exports correctly

---

#### ✅ Chunk 30: Polish & Responsive Design
**Complexity**: Medium | **Time**: 2 hours | **Dependencies**: All previous

**Tasks**:
- Test on mobile (make panels collapsible)
- Add loading skeletons
- Add error boundaries
- Improve animations
- Add keyboard shortcuts
- Performance optimization (React.memo, useMemo)

**Files to Modify**: All components

**Test**: Works smoothly on all devices

---

## Implementation Order

### Session 1 (2-3 hours): Foundation
- Chunks 1-5: Setup, layout, basic data

### Session 2 (3-4 hours): Canvas Core
- Chunks 6-9: Pitch, slots, nodes, static display

### Session 3 (3-4 hours): Drag & Drop
- Chunks 10-12: State, DnD, interactions

### Session 4 (2-3 hours): Player Panel
- Chunks 13-17: List, filters, search, auto-fill

### Session 5 (2-3 hours): Tactical Panel
- Chunks 18-21: Formation picker, presets, save/load

### Session 6 (3-4 hours): Analysis & Extras
- Chunks 22-30: Analysis, synergies, modals, polish

**Total**: 15-21 hours across 6 sessions

---

## Testing Strategy

### Per-Chunk Testing
- Visual inspection
- Interactive testing (click, drag)
- Data accuracy verification
- Console error check

### Integration Testing
- Full flow: drag player → calculate fit → display
- Save → reload → verify state
- Formation switch → verify layout
- Filter → verify results

### Performance Testing
- Render time for 11 players
- Drag smoothness
- Large player list (100+ players)

---

## Success Criteria

✅ **Core Functionality**:
- [ ] Formation displays correctly
- [ ] Players can be dragged onto roles
- [ ] Fit scores calculate and display
- [ ] Canvas saves and loads

✅ **User Experience**:
- [ ] Drag feels smooth (60fps)
- [ ] Filters work intuitively
- [ ] Responsive on mobile
- [ ] Clear visual feedback

✅ **Data Accuracy**:
- [ ] Fit scores match Phase 3 calculations
- [ ] Synergies calculated correctly
- [ ] Team analysis is accurate

---

## Next Steps After Phase 5

1. **Phase 6**: Advanced features (historical tracking, comparison, etc.)
2. **Phase 7**: Production deployment (Vercel, auth, analytics)
3. **Phase 8**: Content (more player data, formations, tactics)

---

## Notes for Development

- Start with **visual placeholders** (boxes/circles) before perfect styling
- **Test each chunk** before moving forward
- Use **mock data** when Convex is slow
- **Commit after each chunk** for easy rollback
- Ask for help on hard chunks (DnD, charts)

---

**Ready to begin?** Let's start with Session 1 (Chunks 1-5)! 🚀

