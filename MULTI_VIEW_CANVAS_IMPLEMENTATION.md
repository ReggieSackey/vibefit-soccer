# MULTI_VIEW_CANVAS_IMPLEMENTATION.md

**Status:** Planning Phase  
**Priority:** P0 - Critical  
**Estimated Effort:** 4-5 weeks  
**Last Updated:** October 16, 2025

---

## 🎯 Desire & Problem Statement

### Current State
- Single tactical canvas view at `/club/[clubId]`
- AI chat on the right side
- Limited to one type of visualization (formation pitch)
- Cannot compare players visually
- Cannot analyze player fit in depth with charts
- No way to view team statistics graphically

### Desired State
- **Multi-view canvas system** with tabbed interface
- AI can programmatically switch views based on conversation
- Multiple simultaneous views (tabs) can be open
- Views include:
  - Tactical Canvas (existing)
  - Player Comparison (NEW)
  - Player Fit Analysis (NEW)
  - Team Statistics (NEW)
  - Formation Heatmap (FUTURE)
  - Scout Report (FUTURE)
- Fixed AI chat panel that orchestrates view changes
- Seamless UX with fast view switching (< 100ms)

### Success Criteria
1. ✅ User can manually create/switch/close view tabs
2. ✅ AI can switch views via tool calls
3. ✅ At least 3 view types fully implemented (Tactical, Comparison, Fit Analysis)
4. ✅ View state persists across conversation
5. ✅ Tab history maintained (can go back to previous views)
6. ✅ Performance: View switch < 100ms, chart render < 500ms

---

## 📐 System Architecture

### High-Level Flow

```
┌─────────────────────────────────────────────────────────────┐
│                    Club Page (Container)                     │
│  ┌─────────────────────────────┬──────────────────────────┐ │
│  │  LEFT: Dynamic Canvas       │  RIGHT: Fixed AI Chat    │ │
│  │  ┌──────────────────────┐   │  ┌──────────────────┐   │ │
│  │  │ ViewTabBar           │   │  │ Chat Messages    │   │ │
│  │  │ • Tab 1: Tactical    │   │  │ • User: "..."    │   │ │
│  │  │ • Tab 2: Comparison  │   │  │ • AI: "..."      │   │ │
│  │  │ • Tab 3: Fit         │   │  │                  │   │ │
│  │  └──────────────────────┘   │  │                  │   │ │
│  │  ┌──────────────────────┐   │  │                  │   │ │
│  │  │ Active View Content  │   │  │ [Chat controls]  │   │ │
│  │  │ (Dynamic Render)     │   │  └──────────────────┘   │ │
│  │  │                      │   │                          │ │
│  │  │  [View-specific UI]  │   │  AI can call tools to    │ │
│  │  │                      │   │  switch left panel views │ │
│  │  └──────────────────────┘   │                          │ │
│  └─────────────────────────────┴──────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

### State Management

```typescript
// Central state managed by useViewManager hook
interface ViewState {
  views: CanvasView[];        // All open views
  activeViewId: string;       // Currently visible view
  history: string[];          // View navigation history
}

interface CanvasView {
  id: string;                 // Unique identifier
  type: ViewType;             // View type
  title: string;              // Display name
  data?: ViewData;            // View-specific data
  isPinned: boolean;          // Prevent auto-close
  createdAt: number;          // Timestamp
}
```

---

## 🗄️ Database Schema Changes

### New Table: `canvasSessions`

```typescript
// convex/schema.ts
canvasSessions: defineTable({
  userId: v.optional(v.string()),
  clubId: v.id("teams"),
  seasonId: v.id("seasons"),
  tacticId: v.id("tactics"),
  
  // Active views
  views: v.array(
    v.object({
      id: v.string(),
      type: v.union(
        v.literal("tactical"),
        v.literal("comparison"),
        v.literal("fitAnalysis"),
        v.literal("teamStats"),
        v.literal("scoutReport"),
        v.literal("formationHeatmap")
      ),
      title: v.string(),
      data: v.optional(v.any()),
      isPinned: v.boolean(),
      createdAt: v.number(),
    })
  ),
  
  activeViewId: v.string(),
  lastModified: v.number(),
})
  .index("by_club_season", ["clubId", "seasonId"])
  .index("by_last_modified", ["lastModified"])
```

**Schema Update Process:**
1. Add table definition to `convex/schema.ts`
2. Convex auto-detects and migrates on push
3. Verify in Convex dashboard
4. No data loss (new table, no existing data)

---

## 🧩 Component Implementation

### Component 1: `useViewManager` Hook

**File:** `app/hooks/useViewManager.ts`

**Purpose:** Centralized view state management

**Interface:**
```typescript
export function useViewManager(initialView?: CanvasView): {
  views: CanvasView[];
  activeView: CanvasView;
  activeViewId: string;
  addView: (view: Omit<CanvasView, "id" | "createdAt">) => string;
  closeView: (viewId: string) => void;
  switchView: (viewId: string) => void;
  togglePin: (viewId: string) => void;
  goBack: () => void;
  history: string[];
}
```

**State Structure:**
```typescript
const [views, setViews] = useState<CanvasView[]>([
  initialView || {
    id: "tactical-main",
    type: "tactical",
    title: "Tactical Canvas",
    isPinned: true,
    createdAt: Date.now(),
  },
]);

const [activeViewId, setActiveViewId] = useState(
  initialView?.id || "tactical-main"
);

const [history, setHistory] = useState<string[]>([
  initialView?.id || "tactical-main"
]);
```

**Implementation Details:**

1. **`addView` Function:**
```typescript
const addView = useCallback((view: Omit<CanvasView, "id" | "createdAt">) => {
  const newView: CanvasView = {
    ...view,
    id: `${view.type}-${Date.now()}`,
    createdAt: Date.now(),
  };
  
  setViews(prev => {
    // Enforce max 10 tabs
    if (prev.length >= 10) {
      // Auto-close oldest unpinned tab
      const unpinned = prev.filter(v => !v.isPinned);
      if (unpinned.length > 0) {
        const oldest = unpinned.reduce((min, v) => 
          v.createdAt < min.createdAt ? v : min
        );
        console.warn(`Auto-closing oldest tab: ${oldest.title}`);
        return [...prev.filter(v => v.id !== oldest.id), newView];
      }
      console.warn('Cannot add view: max tabs reached and all pinned');
      return prev;
    }
    return [...prev, newView];
  });
  
  setActiveViewId(newView.id);
  setHistory(prev => [...prev.slice(-49), newView.id]); // Keep last 50
  
  return newView.id;
}, []);
```

2. **`closeView` Function:**
```typescript
const closeView = useCallback((viewId: string) => {
  setViews(prev => {
    const view = prev.find(v => v.id === viewId);
    
    // Prevent closing pinned views
    if (view?.isPinned) {
      console.warn('Cannot close pinned view');
      return prev;
    }
    
    // Keep at least one view
    if (prev.length <= 1) {
      console.warn('Cannot close last view');
      return prev;
    }
    
    const filtered = prev.filter(v => v.id !== viewId);
    
    // Switch to most recent view if closing active
    if (activeViewId === viewId && filtered.length > 0) {
      const lastInHistory = history
        .slice()
        .reverse()
        .find(id => filtered.some(v => v.id === id));
      
      setActiveViewId(lastInHistory || filtered[filtered.length - 1].id);
    }
    
    return filtered;
  });
  
  // Remove from history
  setHistory(prev => prev.filter(id => id !== viewId));
}, [activeViewId, history]);
```

3. **`switchView` Function:**
```typescript
const switchView = useCallback((viewId: string) => {
  if (!views.some(v => v.id === viewId)) {
    console.error(`View ${viewId} not found`);
    return;
  }
  
  setActiveViewId(viewId);
  setHistory(prev => [...prev.slice(-49), viewId]);
}, [views]);
```

4. **`togglePin` Function:**
```typescript
const togglePin = useCallback((viewId: string) => {
  setViews(prev =>
    prev.map(v =>
      v.id === viewId ? { ...v, isPinned: !v.isPinned } : v
    )
  );
}, []);
```

5. **`goBack` Function:**
```typescript
const goBack = useCallback(() => {
  if (history.length <= 1) return;
  
  const currentIndex = history.lastIndexOf(activeViewId);
  if (currentIndex > 0) {
    const previousId = history[currentIndex - 1];
    setActiveViewId(previousId);
  }
}, [history, activeViewId]);
```

**Edge Cases:**
- Closing last view → Keep at least 1 view (tactical)
- Closing active view → Switch to most recent in history
- Closing pinned view → Prevent, log warning
- Adding view when at max → Auto-close oldest unpinned
- Invalid viewId in operations → Log error, no-op
- Empty views array → Auto-initialize with tactical

**Error Handling:**
- All operations validate input
- Invalid operations log to console
- Never throw errors (degrade gracefully)
- Return early on invalid state

**Testing Requirements:**
```typescript
// Unit tests
describe('useViewManager', () => {
  test('initializes with default tactical view');
  test('addView creates view with unique ID');
  test('addView switches to new view');
  test('addView adds to history');
  test('addView enforces max 10 tabs');
  test('addView auto-closes oldest unpinned when at max');
  test('closeView removes view');
  test('closeView prevents closing last view');
  test('closeView prevents closing pinned view');
  test('closeView switches to history view when closing active');
  test('switchView changes activeViewId');
  test('switchView adds to history');
  test('switchView handles invalid viewId');
  test('togglePin changes pin state');
  test('goBack navigates to previous view');
  test('goBack does nothing at start of history');
  test('history maintains max 50 entries');
});
```

---

### Component 2: `ViewTabBar`

**File:** `app/components/Canvas/ViewTabBar.tsx`

**Purpose:** Horizontal tab bar for view navigation

**Props:**
```typescript
interface ViewTabBarProps {
  tabs: CanvasView[];
  activeTabId: string;
  onTabClick: (tabId: string) => void;
  onTabClose: (tabId: string) => void;
  onTabPin: (tabId: string) => void;
}
```

**Full Implementation:**
```typescript
"use client";

import { useCallback } from "react";

interface CanvasView {
  id: string;
  type: string;
  title: string;
  isPinned: boolean;
}

interface ViewTabBarProps {
  tabs: CanvasView[];
  activeTabId: string;
  onTabClick: (tabId: string) => void;
  onTabClose: (tabId: string) => void;
  onTabPin: (tabId: string) => void;
}

const VIEW_TYPE_COLORS: Record<string, string> = {
  tactical: "border-blue-500",
  comparison: "border-purple-500",
  fitAnalysis: "border-green-500",
  teamStats: "border-orange-500",
  scoutReport: "border-pink-500",
  formationHeatmap: "border-red-500",
};

const VIEW_TYPE_ICONS: Record<string, string> = {
  tactical: "🎯",
  comparison: "📊",
  fitAnalysis: "🎨",
  teamStats: "📈",
  scoutReport: "🔍",
  formationHeatmap: "🗺️",
};

export function ViewTabBar({
  tabs,
  activeTabId,
  onTabClick,
  onTabClose,
  onTabPin,
}: ViewTabBarProps) {
  const handleMiddleClick = useCallback(
    (e: React.MouseEvent, tabId: string) => {
      if (e.button === 1) {
        e.preventDefault();
        onTabClose(tabId);
      }
    },
    [onTabClose]
  );

  const truncateTitle = (title: string, maxLength: number = 20): string => {
    return title.length > maxLength ? `${title.slice(0, maxLength)}...` : title;
  };

  return (
    <div className="h-12 bg-gray-800 border-b border-gray-700 flex items-center overflow-x-auto">
      <div className="flex gap-1 px-2">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const icon = VIEW_TYPE_ICONS[tab.type] || "📄";
          const colorClass = VIEW_TYPE_COLORS[tab.type] || "border-gray-500";

          return (
            <div
              key={tab.id}
              className={`
                group relative flex items-center gap-2 px-3 py-2 rounded-t-lg
                min-w-[120px] max-w-[200px] cursor-pointer
                transition-all duration-150
                ${
                  isActive
                    ? `bg-gray-900 border-b-2 ${colorClass}`
                    : "bg-gray-800 hover:bg-gray-700 border-b-2 border-transparent"
                }
              `}
              onClick={() => onTabClick(tab.id)}
              onMouseDown={(e) => handleMiddleClick(e, tab.id)}
              role="tab"
              aria-selected={isActive}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onTabClick(tab.id);
                }
              }}
            >
              {/* Icon */}
              <span className="text-sm" aria-hidden="true">
                {icon}
              </span>

              {/* Title */}
              <span
                className={`text-sm font-medium flex-1 ${
                  isActive ? "text-white" : "text-gray-300"
                }`}
                title={tab.title}
              >
                {truncateTitle(tab.title)}
              </span>

              {/* Pin button */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onTabPin(tab.id);
                }}
                className={`
                  p-1 rounded hover:bg-gray-600 transition-opacity
                  ${tab.isPinned ? "opacity-100" : "opacity-0 group-hover:opacity-100"}
                `}
                aria-label={tab.isPinned ? "Unpin tab" : "Pin tab"}
                title={tab.isPinned ? "Unpin tab" : "Pin tab"}
              >
                <svg
                  className="w-3 h-3"
                  fill={tab.isPinned ? "currentColor" : "none"}
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"
                  />
                </svg>
              </button>

              {/* Close button (only if not pinned and not last tab) */}
              {!tab.isPinned && tabs.length > 1 && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onTabClose(tab.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-gray-600 transition-opacity"
                  aria-label="Close tab"
                  title="Close tab"
                >
                  <svg
                    className="w-3 h-3"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
```

**UI Specifications:**
- Height: 48px (fixed)
- Background: `bg-gray-800`
- Active tab: `border-b-2` with view-type color
- Hover: `bg-gray-700` for inactive tabs
- Icons: Emoji icons for each view type
- Title: Truncated at 20 characters with ellipsis
- Close button: Only visible on hover (except pinned)
- Pin button: Always visible when pinned, hover-visible otherwise

**Accessibility:**
- `role="tab"` on each tab
- `aria-selected` for active state
- `tabIndex={0}` for keyboard navigation
- Enter/Space to activate tab
- Descriptive `aria-label` for buttons
- Focus visible styles

**Interactions:**
- Click → Switch view
- Middle-click → Close view
- Click X → Close view
- Click pin → Toggle pin
- Keyboard Enter/Space → Switch view

**Responsive Behavior:**
- Horizontal scroll when tabs exceed viewport width
- `overflow-x-auto` with scrollbar
- Mobile: Reduce tab width (min 100px)

---

### Component 3: `PlayerComparisonView`

**File:** `app/components/Canvas/PlayerComparisonView.tsx`

**Purpose:** Side-by-side player comparison with charts

**Props:**
```typescript
interface PlayerComparisonViewProps {
  playerIds: Id<"players">[];
  seasonId: Id<"seasons">;
}
```

**Data Requirements:**
```typescript
// Convex query: api.players.compareMultiple
interface ComparisonData {
  players: Array<{
    player: Doc<"players">;
    profile: Doc<"profiles">;
    team?: Doc<"teams">;
  }>;
  comparisonMetrics: Array<{
    statName: string;
    displayName: string;
    values: number[];        // Per player
    winnerIndex: number;     // Index of player with best value
    category: string;        // "attacking" | "defending" | "technical"
  }>;
  radarData: {
    axes: string[];          // Attribute names
    playerData: number[][];  // Values per player per axis
  };
  narrative?: string;        // AI-generated summary
}
```

**Sub-Components:**

1. **PlayerStatCard:**
```typescript
interface PlayerStatCardProps {
  player: Doc<"players">;
  profile: Doc<"profiles">;
  team?: Doc<"teams">;
  highlightColor: string;
}

// Display:
// - Player photo (imageUrl or placeholder)
// - Name, age, nationality
// - Current team
// - Positions
// - Key stats (goals, assists, minutes)
```

2. **RadarChart:**
```typescript
interface RadarChartProps {
  data: {
    axes: string[];
    playerData: number[][];
  };
  playerNames: string[];
  colors: string[];
}

// Uses Recharts:
// - RadarChart, PolarGrid, PolarAngleAxis, Radar
// - Multiple Radar components for overlay
// - Responsive container
// - Tooltip on hover
```

3. **StatComparisonTable:**
```typescript
interface StatComparisonTableProps {
  metrics: ComparisonData['comparisonMetrics'];
  playerNames: string[];
}

// Table with:
// - Stat name column
// - Column per player
// - Color-coded cells (green = winner, red = lower)
// - Sortable by clicking column header
// - Category grouping (collapsible sections)
```

**Layout:**
```
┌───────────────────────────────────────────────────┐
│ Header: "Comparing N Players"                     │
├───────────────────────────────────────────────────┤
│ Player Cards (grid, 2-3 columns)                  │
│ ┌──────────┐ ┌──────────┐ ┌──────────┐          │
│ │ Player 1 │ │ Player 2 │ │ Player 3 │          │
│ └──────────┘ └──────────┘ └──────────┘          │
├───────────────────────────────────────────────────┤
│ Radar Chart (centered, 600x400)                  │
│         [Overlaid comparison]                     │
├───────────────────────────────────────────────────┤
│ Detailed Stat Table                               │
│ (Grouped by category, sortable)                   │
├───────────────────────────────────────────────────┤
│ AI Analysis (if available)                        │
│ • Strengths & Weaknesses                          │
│ • Recommendation                                  │
└───────────────────────────────────────────────────┘
```

**Full Implementation Skeleton:**
```typescript
"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { ResponsiveContainer, RadarChart, Radar, PolarGrid, PolarAngleAxis, Tooltip } from "recharts";

interface PlayerComparisonViewProps {
  playerIds: Id<"players">[];
  seasonId: Id<"seasons">;
}

export function PlayerComparisonView({ playerIds, seasonId }: PlayerComparisonViewProps) {
  // Fetch comparison data
  const data = useQuery(api.players.compareMultiple, {
    playerIds,
    seasonId,
  });

  // Loading state
  if (!data) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-blue-500 border-t-transparent mx-auto mb-4" />
          <p className="text-gray-400">Loading comparison...</p>
        </div>
      </div>
    );
  }

  // Error state
  if (!data.players || data.players.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <p className="text-red-400 text-lg mb-4">⚠️ No players found</p>
          <p className="text-gray-400">Unable to load comparison data</p>
        </div>
      </div>
    );
  }

  const colors = ["#3B82F6", "#8B5CF6", "#10B981", "#F59E0B"];

  return (
    <div className="h-full overflow-y-auto bg-gray-900 p-6">
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-white mb-2">
          Player Comparison
        </h2>
        <p className="text-gray-400">
          Comparing {data.players.length} players for {seasonId}
        </p>
      </div>

      {/* Player Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
        {data.players.map((p, idx) => (
          <PlayerStatCard
            key={p.player._id}
            player={p.player}
            profile={p.profile}
            team={p.team}
            highlightColor={colors[idx]}
          />
        ))}
      </div>

      {/* Radar Chart */}
      {data.radarData && (
        <div className="bg-gray-800 rounded-lg p-6 mb-8">
          <h3 className="text-lg font-semibold text-white mb-4">
            Attribute Comparison
          </h3>
          <ResponsiveContainer width="100%" height={400}>
            <RadarChart data={prepareRadarData(data.radarData)}>
              <PolarGrid stroke="#374151" />
              <PolarAngleAxis dataKey="axis" stroke="#9CA3AF" />
              {data.players.map((p, idx) => (
                <Radar
                  key={p.player._id}
                  name={p.player.name}
                  dataKey={`player${idx}`}
                  stroke={colors[idx]}
                  fill={colors[idx]}
                  fillOpacity={0.3}
                />
              ))}
              <Tooltip />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Stat Table */}
      <div className="bg-gray-800 rounded-lg p-6 mb-8">
        <h3 className="text-lg font-semibold text-white mb-4">
          Detailed Statistics
        </h3>
        <StatComparisonTable
          metrics={data.comparisonMetrics}
          playerNames={data.players.map(p => p.player.name)}
        />
      </div>

      {/* AI Analysis */}
      {data.narrative && (
        <div className="bg-gray-800 rounded-lg p-6">
          <h3 className="text-lg font-semibold text-white mb-4">
            AI Analysis
          </h3>
          <p className="text-gray-300 whitespace-pre-wrap">{data.narrative}</p>
        </div>
      )}
    </div>
  );
}

// Helper to prepare radar chart data
function prepareRadarData(radarData: any) {
  const { axes, playerData } = radarData;
  return axes.map((axis: string, idx: number) => {
    const entry: any = { axis };
    playerData.forEach((pData: number[], pIdx: number) => {
      entry[`player${pIdx}`] = pData[idx];
    });
    return entry;
  });
}
```

**Error Handling:**
- Player not found → Show in error state
- No profile data → "No data for this season"
- Fetch failure → Retry button
- Invalid playerIds → Error message

**Performance:**
- Memoize chart data transformation
- Lazy load charts (IntersectionObserver)
- Virtualize stat table if > 50 rows
- Debounce sort operations

---

### Component 4: `PlayerFitAnalysisView`

**File:** `app/components/Canvas/PlayerFitAnalysisView.tsx`

**Purpose:** Deep-dive analysis of player fit across all roles

**Props:**
```typescript
interface PlayerFitAnalysisViewProps {
  playerId: Id<"players">;
  tacticId: Id<"tactics">;
  seasonId: Id<"seasons">;
}
```

**Data Requirements:**
```typescript
// Convex action: api.fitness.analyzePlayerAcrossRoles
interface FitAnalysisData {
  player: Doc<"players">;
  profile: Doc<"profiles">;
  tactic: Doc<"tactics">;
  
  roleFits: Array<{
    roleId: string;
    roleLabel: string;
    position: string;
    fitScore: number;
    breakdown: {
      positionMatch: number;
      attributeMatch: number;
      vibeMatch: number;
    };
    strengths: string[];
    weaknesses: string[];
    confidence: number;
  }>;
  
  bestRole: {
    roleId: string;
    fitScore: number;
  };
  
  overallFit: number;
  recommendation: string;
}
```

**Layout:**
```
┌───────────────────────────────────────────────────┐
│ Player Header (large photo, key info)             │
├───────────────┬───────────────────────────────────┤
│ Role Fit      │ Attribute Breakdown              │
│ Matrix        │ (Spider chart)                   │
│ (Heatmap)     │ • Player attributes              │
│               │ • Role expectations              │
│               │ • Gap analysis                   │
├───────────────┴───────────────────────────────────┤
│ Detailed Role Breakdown (expandable list)         │
│ • Each role with fit score, strengths, weaknesses │
├───────────────────────────────────────────────────┤
│ Team Comparison                                   │
│ (Bar charts: player vs squad average)            │
├───────────────────────────────────────────────────┤
│ Play Style Tags (vibe chips)                      │
└───────────────────────────────────────────────────┘
```

**Sub-Components:**

1. **PlayerHeaderCard:**
```typescript
// Large card with:
// - Player photo (300x300)
// - Name, age, nationality, height, weight
// - Current team, positions
// - Season stats summary
```

2. **RoleFitMatrix:**
```typescript
// Formation diagram with heatmap overlay
// - SVG formation pitch
// - Each position colored by fit score
// - Click to highlight role details
// - Color scale: red (0) → yellow (0.5) → green (1)
```

3. **AttributeBreakdown:**
```typescript
// Spider chart comparing:
// - Player's actual attributes
// - Role's expected attributes
// - Gap visualization
```

4. **RoleDetailPanel:**
```typescript
// Expandable accordion per role
// Shows:
// - Fit score with breakdown
// - Strengths (green checkmarks)
// - Weaknesses (red X marks)
// - Confidence indicator
```

**Implementation Skeleton:**
```typescript
"use client";

import { useAction } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useEffect, useState } from "react";

interface PlayerFitAnalysisViewProps {
  playerId: Id<"players">;
  tacticId: Id<"tactics">;
  seasonId: Id<"seasons">;
}

export function PlayerFitAnalysisView({
  playerId,
  tacticId,
  seasonId,
}: PlayerFitAnalysisViewProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedRole, setSelectedRole] = useState<string | null>(null);
  
  const analyzePlayer = useAction(api.fitness.analyzePlayerAcrossRoles);

  useEffect(() => {
    async function fetchAnalysis() {
      setLoading(true);
      try {
        const result = await analyzePlayer({
          playerId,
          tacticId,
          seasonId,
        });
        setData(result);
      } catch (error) {
        console.error("Error analyzing player:", error);
      } finally {
        setLoading(false);
      }
    }
    fetchAnalysis();
  }, [playerId, tacticId, seasonId, analyzePlayer]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-green-500 border-t-transparent mx-auto mb-4" />
          <p className="text-gray-400">Analyzing player fit...</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-red-400">Failed to load analysis</p>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-gray-900 p-6">
      {/* Player Header */}
      <div className="bg-gray-800 rounded-lg p-6 mb-6">
        <div className="flex items-start gap-6">
          <img
            src={data.player.imageUrl || "/placeholder-player.png"}
            alt={data.player.name}
            className="w-32 h-32 rounded-lg object-cover"
          />
          <div className="flex-1">
            <h2 className="text-3xl font-bold text-white mb-2">
              {data.player.name}
            </h2>
            <p className="text-gray-400 mb-4">
              {data.player.positions.join(", ")} • Age {calculateAge(data.player.dob)}
            </p>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <p className="text-sm text-gray-500">Overall Fit</p>
                <p className="text-2xl font-bold text-green-400">
                  {Math.round(data.overallFit * 100)}%
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Best Role</p>
                <p className="text-lg font-semibold text-white">
                  {data.bestRole.roleId.toUpperCase()}
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Fit Score</p>
                <p className="text-2xl font-bold text-blue-400">
                  {Math.round(data.bestRole.fitScore * 100)}%
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Role Fit Matrix & Attribute Breakdown */}
      <div className="grid grid-cols-2 gap-6 mb-6">
        <div className="bg-gray-800 rounded-lg p-6">
          <h3 className="text-lg font-semibold text-white mb-4">
            Role Fit Matrix
          </h3>
          <RoleFitMatrix
            roleFits={data.roleFits}
            formation={data.tactic.formation}
            onRoleSelect={setSelectedRole}
            selectedRole={selectedRole}
          />
        </div>
        
        <div className="bg-gray-800 rounded-lg p-6">
          <h3 className="text-lg font-semibold text-white mb-4">
            Attribute Breakdown
          </h3>
          <AttributeBreakdown
            player={data.player}
            profile={data.profile}
            selectedRole={selectedRole}
          />
        </div>
      </div>

      {/* Detailed Role Analysis */}
      <div className="bg-gray-800 rounded-lg p-6 mb-6">
        <h3 className="text-lg font-semibold text-white mb-4">
          Role-by-Role Analysis
        </h3>
        <div className="space-y-2">
          {data.roleFits.map((role: any) => (
            <RoleDetailPanel key={role.roleId} role={role} />
          ))}
        </div>
      </div>

      {/* Recommendation */}
      <div className="bg-gray-800 rounded-lg p-6">
        <h3 className="text-lg font-semibold text-white mb-4">
          Recommendation
        </h3>
        <p className="text-gray-300 whitespace-pre-wrap">
          {data.recommendation}
        </p>
      </div>
    </div>
  );
}

function calculateAge(dob: string): number {
  const birthDate = new Date(dob);
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age;
}
```

---

### Component 5: `TeamStatsView`

**File:** `app/components/Canvas/TeamStatsView.tsx`

**Purpose:** Team-level statistics and squad analysis

**Props:**
```typescript
interface TeamStatsViewProps {
  teamId: Id<"teams">;
  seasonId: Id<"seasons">;
}
```

**Data Requirements:**
```typescript
// Convex query: api.teams.getDetailedStats
interface TeamStatsData {
  team: Doc<"teams">;
  
  aggregatedStats: {
    avgGoals: number;
    avgAssists: number;
    avgXG: number;
    avgPasses: number;
    avgTackles: number;
    // ... all per90 averages
  };
  
  squadBreakdown: {
    byPosition: Record<string, number>;
    byAge: {
      "U21": number;
      "21-25": number;
      "26-30": number;
      "30+": number;
    };
    byNationality: Record<string, number>;
  };
  
  fitDistribution: {
    excellent: number;   // 80-100%
    good: number;        // 60-80%
    average: number;     // 40-60%
    poor: number;        // <40%
  };
  
  topPerformers: Array<{
    player: Doc<"players">;
    stat: string;
    value: number;
  }>;
}
```

**Layout:**
```
┌───────────────────────────────────────────────────┐
│ Team Header (logo, name, league)                  │
├───────────────────────────────────────────────────┤
│ Key Metrics (big number cards)                    │
│ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐             │
│ │Goals │ │Passes│ │Tackles││ Fit  │             │
│ └──────┘ └──────┘ └──────┘ └──────┘             │
├───────────────────────────────────────────────────┤
│ Squad Breakdown (charts)                          │
│ ┌─────────────┬─────────────┐                    │
│ │Position Dist│ Age Dist    │                    │
│ │(Bar chart)  │(Histogram)  │                    │
│ └─────────────┴─────────────┘                    │
├───────────────────────────────────────────────────┤
│ Top Performers (table)                            │
│ • Goals: Player A (15)                            │
│ • Assists: Player B (12)                          │
│ • Passes: Player C (85.3)                         │
└───────────────────────────────────────────────────┘
```

**Implementation Notes:**
- Use Recharts for all charts
- Responsive grid layout
- Color-coded metrics (green = good, red = poor)
- Sortable tables
- Export to CSV functionality (future)

---

## 🔧 AI Tool Integration

### Tool 1: `switchCanvasView`

**File:** `convex/ai/tools.ts`

```typescript
import { action } from "../_generated/server";
import { v } from "convex/values";

export const switchCanvasView = action({
  args: {
    viewType: v.union(
      v.literal("tactical"),
      v.literal("comparison"),
      v.literal("fitAnalysis"),
      v.literal("teamStats"),
      v.literal("scoutReport"),
      v.literal("formationHeatmap")
    ),
    viewData: v.any(),
    shouldCreateNewTab: v.optional(v.boolean()),
    tabTitle: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    try {
      // Validate viewType
      if (!args.viewType) {
        return {
          success: false,
          error: "viewType is required",
        };
      }

      // Generate default title
      const title = args.tabTitle || getDefaultTitle(args.viewType);

      // Validate viewData
      const validation = validateViewData(args.viewType, args.viewData);
      if (!validation.valid) {
        return {
          success: false,
          error: validation.error,
        };
      }

      return {
        success: true,
        action: "switchView",
        viewType: args.viewType,
        viewData: args.viewData,
        createNewTab: args.shouldCreateNewTab ?? true,
        title,
      };
    } catch (error) {
      return {
        success: false,
        error: `Failed to switch view: ${error}`,
      };
    }
  },
});

function getDefaultTitle(viewType: string): string {
  const titles: Record<string, string> = {
    tactical: "Tactical Canvas",
    comparison: "Player Comparison",
    fitAnalysis: "Fit Analysis",
    teamStats: "Team Statistics",
    scoutReport: "Scout Report",
    formationHeatmap: "Formation Heatmap",
  };
  return titles[viewType] || "View";
}

interface ValidationResult {
  valid: boolean;
  error?: string;
}

function validateViewData(viewType: string, data: any): ValidationResult {
  switch (viewType) {
    case "comparison":
      if (!data?.playerIds || !Array.isArray(data.playerIds)) {
        return { valid: false, error: "playerIds array is required for comparison" };
      }
      if (data.playerIds.length < 2) {
        return { valid: false, error: "At least 2 players required for comparison" };
      }
      if (data.playerIds.length > 4) {
        return { valid: false, error: "Maximum 4 players can be compared" };
      }
      break;

    case "fitAnalysis":
      if (!data?.playerId) {
        return { valid: false, error: "playerId is required for fit analysis" };
      }
      if (!data?.tacticId) {
        return { valid: false, error: "tacticId is required for fit analysis" };
      }
      break;

    case "teamStats":
      if (!data?.teamId) {
        return { valid: false, error: "teamId is required for team stats" };
      }
      break;

    case "tactical":
      // No specific validation needed
      break;

    default:
      return { valid: false, error: `Unknown view type: ${viewType}` };
  }

  return { valid: true };
}
```

**Tool Registration in API Route:**

```typescript
// app/api/chat/route.ts
import { switchCanvasView } from "@/convex/ai/tools";

const tools = {
  switchCanvasView: {
    description: `Switch the canvas view to visualize different types of data.
    
Use this when the user wants to:
- Compare players: type="comparison", data={playerIds: [id1, id2, ...]}
- Analyze player fit: type="fitAnalysis", data={playerId: id, tacticId: id}
- View team stats: type="teamStats", data={teamId: id}
- Return to tactical canvas: type="tactical"

Examples:
- "Show me Haaland vs Kane" → switchCanvasView({viewType: "comparison", viewData: {playerIds: [id1, id2]}, tabTitle: "Haaland vs Kane"})
- "How would Bruno fit?" → switchCanvasView({viewType: "fitAnalysis", viewData: {playerId: id, tacticId: id}, tabTitle: "Bruno Fit Analysis"})
- "Show team statistics" → switchCanvasView({viewType: "teamStats", viewData: {teamId: id}})`,
    parameters: z.object({
      viewType: z.enum(["tactical", "comparison", "fitAnalysis", "teamStats", "scoutReport", "formationHeatmap"]),
      viewData: z.any(),
      shouldCreateNewTab: z.boolean().optional(),
      tabTitle: z.string().optional(),
    }),
    execute: async (args) => {
      return await switchCanvasView(args);
    },
  },
  // ... other tools
};
```

---

### Tool Response Handler (Client-Side)

**File:** `app/components/Chat/CanvasChatPanel.tsx` (Enhanced)

```typescript
useEffect(() => {
  // Watch for tool invocations in chat messages
  const lastMessage = chat.messages[chat.messages.length - 1];
  
  if (lastMessage?.role === "assistant" && lastMessage.toolInvocations) {
    lastMessage.toolInvocations.forEach((tool) => {
      if (tool.toolName === "switchCanvasView" && tool.state === "result") {
        const result = tool.result;
        
        if (!result.success) {
          console.error("View switch failed:", result.error);
          // Could show toast notification
          return;
        }
        
        // Trigger view change in parent
        onViewChange(result.viewType, result.viewData, result.title);
      }
    });
  }
}, [chat.messages, onViewChange]);
```

**Parent Component Handler:**

```typescript
// app/club/[clubId]/page.tsx
const handleViewChange = useCallback((
  viewType: string,
  viewData: any,
  title: string
) => {
  console.log(`Creating new view: ${viewType}`, viewData);
  
  const viewId = viewManager.addView({
    type: viewType as any,
    title,
    data: viewData,
    isPinned: false,
  });
  
  console.log(`View created with ID: ${viewId}`);
}, [viewManager]);
```

---

## 📋 Implementation Roadmap

### Sprint 1: Infrastructure (Days 1-5)
**Goal:** Multi-view foundation working

**Day 1-2:**
- [ ] Update schema with `canvasSessions`
- [ ] Deploy schema change
- [ ] Verify in Convex dashboard

**Day 3-4:**
- [ ] Create `useViewManager` hook
- [ ] Write unit tests
- [ ] Test all hook operations

**Day 5:**
- [ ] Build `ViewTabBar` component
- [ ] Test tab interactions
- [ ] Verify accessibility

**Deliverable:** Can manually create/switch/close tabs

---

### Sprint 2: AI Orchestration (Days 6-10)
**Goal:** AI can control views

**Day 6-7:**
- [ ] Create `switchCanvasView` tool
- [ ] Add validation logic
- [ ] Test tool in isolation

**Day 8-9:**
- [ ] Integrate tool in API route
- [ ] Add tool response handler
- [ ] Test AI-triggered switches

**Day 10:**
- [ ] Update system prompts
- [ ] End-to-end testing
- [ ] Bug fixes

**Deliverable:** AI switches views via chat

---

### Sprint 3: Player Comparison View (Days 11-17)
**Goal:** First functional view

**Day 11-12:**
- [ ] Create `api.players.compareMultiple` query
- [ ] Test data fetching
- [ ] Handle edge cases

**Day 13-14:**
- [ ] Build `PlayerStatCard` component
- [ ] Build `StatComparisonTable`
- [ ] Test components

**Day 15-16:**
- [ ] Integrate Recharts
- [ ] Build radar chart
- [ ] Polish UI

**Day 17:**
- [ ] Assemble full view
- [ ] End-to-end test
- [ ] Performance optimization

**Deliverable:** Full comparison view

---

### Sprint 4: Player Fit Analysis View (Days 18-24)
**Goal:** Second functional view

**Day 18-19:**
- [ ] Create `analyzePlayerAcrossRoles` action
- [ ] Test fit calculations
- [ ] Validate results

**Day 20-21:**
- [ ] Build `RoleFitMatrix` heatmap
- [ ] Build `AttributeBreakdown` chart
- [ ] Test visualizations

**Day 22-23:**
- [ ] Build detail panels
- [ ] Assemble full view
- [ ] Test interactions

**Day 24:**
- [ ] Integration testing
- [ ] Bug fixes
- [ ] Polish

**Deliverable:** Full fit analysis view

---

### Sprint 5: Team Stats View (Days 25-30)
**Goal:** Third functional view

**Day 25-26:**
- [ ] Create `getDetailedStats` query
- [ ] Test data aggregation
- [ ] Validate calculations

**Day 27-28:**
- [ ] Build chart components
- [ ] Build stat cards
- [ ] Test responsiveness

**Day 29-30:**
- [ ] Assemble full view
- [ ] End-to-end test
- [ ] Performance tuning

**Deliverable:** Full stats dashboard

---

### Sprint 6: Polish & Ship (Days 31-35)
**Goal:** Production-ready

**Day 31:**
- [ ] Add loading states
- [ ] Add empty states
- [ ] Add error boundaries

**Day 32:**
- [ ] Session persistence
- [ ] Test save/load
- [ ] Handle edge cases

**Day 33:**
- [ ] Accessibility audit
- [ ] Keyboard shortcuts
- [ ] Focus management

**Day 34:**
- [ ] Performance optimization
- [ ] Code review
- [ ] Documentation

**Day 35:**
- [ ] Final testing
- [ ] Deploy to production
- [ ] Monitor

**Deliverable:** Shipped feature ✅

---

## 🧪 Testing Strategy

### Unit Tests
```typescript
// app/hooks/__tests__/useViewManager.test.ts
describe('useViewManager', () => {
  test('initializes with tactical view');
  test('addView creates unique ID');
  test('closeView removes view');
  test('cannot close last view');
  test('cannot close pinned view');
  test('switchView changes active');
  test('togglePin changes state');
  test('goBack navigates history');
  test('enforces max 10 tabs');
});

// app/components/Canvas/__tests__/ViewTabBar.test.tsx
describe('ViewTabBar', () => {
  test('renders all tabs');
  test('highlights active tab');
  test('calls onTabClick');
  test('shows close button on hover');
  test('hides close for pinned');
  test('keyboard navigation works');
});
```

### Integration Tests
```typescript
describe('Multi-View System', () => {
  test('create and switch views');
  test('AI tool creates view');
  test('view data persists');
  test('session saves correctly');
});
```

### E2E Tests
```typescript
test('user workflow', async ({ page }) => {
  await page.goto('/club/123');
  await page.click('[data-testid="chat-input"]');
  await page.fill('[data-testid="chat-input"]', 'Compare Haaland and Kane');
  await page.click('[data-testid="send-button"]');
  await page.waitForSelector('[data-testid="comparison-view"]');
  expect(await page.textContent('h2')).toContain('Player Comparison');
});
```

---

## 🎯 Success Criteria Checklist

### Functional Requirements
- [ ] User can manually create tabs
- [ ] User can switch between tabs
- [ ] User can close tabs (not pinned)
- [ ] User can pin/unpin tabs
- [ ] AI can switch views via chat
- [ ] 3 view types fully functional
- [ ] Tab history works
- [ ] Back navigation works

### Performance Requirements
- [ ] View switch < 100ms
- [ ] Chart render < 500ms
- [ ] Data fetch < 2s
- [ ] No memory leaks
- [ ] Smooth animations (60fps)

### Quality Requirements
- [ ] 90%+ test coverage
- [ ] Zero console errors
- [ ] Lighthouse score > 90
- [ ] WCAG 2.1 AA compliant
- [ ] Works in Chrome, Firefox, Safari
- [ ] Mobile responsive

---

## ⚠️ Risk Mitigation

### Risk 1: Chart Performance
**Risk:** Recharts may be slow with large datasets  
**Mitigation:** 
- Lazy load charts
- Limit data points (max 100)
- Use memoization
- Consider react-chartjs-2 alternative

### Risk 2: Memory Leaks
**Risk:** Multiple views may cause memory issues  
**Mitigation:**
- Limit max 10 tabs
- Auto-close old tabs
- Proper cleanup in useEffect
- Monitor with Chrome DevTools

### Risk 3: State Synchronization
**Risk:** View state may desync from canvas state  
**Mitigation:**
- Single source of truth pattern
- Use context for shared state
- Validate data on view switch
- Add sync debugging tools

### Risk 4: AI Tool Reliability
**Risk:** AI may send invalid view data  
**Mitigation:**
- Strict validation in tool
- Graceful error handling
- Clear error messages
- Fallback to tactical view

---

## 📦 Dependencies

### Required Packages
```json
{
  "dependencies": {
    "recharts": "^2.10.3",
    "@dnd-kit/sortable": "^8.0.0",
    "react-virtualized": "^9.22.5"
  }
}
```

### Installation
```bash
npm install recharts @dnd-kit/sortable react-virtualized
```

---

## 📚 Future Enhancements

### Phase 2
- [ ] Formation Heatmap View
- [ ] Scout Report View
- [ ] Drag-to-reorder tabs
- [ ] View templates
- [ ] Export views (PDF/PNG)

### Phase 3
- [ ] Collaborative viewing
- [ ] Custom view builder
- [ ] Mobile app views
- [ ] Video integration

---

**END OF DOCUMENT**

