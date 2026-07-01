# Club Picker Implementation Plan

## 🎯 Overview

Transform VibeFit Soccer from a generic canvas to a club-based system where users:
1. Select a club from a league
2. See the club's manager tactics and current squad
3. Use AI to analyze, optimize, and test transfers
4. Drag & drop players from bench and market onto formation

---

## 🏗️ Architecture Changes

### Data Model
```
teams (NEW)
  ├── name, league, country
  ├── managerId, tacticId
  └── external[] for API imports

profiles (MODIFY)
  └── + teamId (optional) - links player to squad

User Flow
  / or /clubs → /club/[clubId]
```

### UI Structure
```
/club/[clubId]
  ├── Left Panel (Scrollable)
  │   ├── 1. Formation Canvas (Starting XI)
  │   ├── 2. Substitutes Bench (Squad)
  │   └── 3. Transfer Market (All Players)
  └── Right Panel (Fixed)
      └── AI Chat (with canvas manipulation tools)
```

---

## 📋 Implementation Phases

### **PHASE 1: Database Foundation** ✅
**Goal**: Add teams table and update schema
**Dependencies**: None
**Files**:
- `convex/schema.ts` - Add teams table
- `convex/teams.ts` - CRUD operations
- `convex/_generated/*` - Auto-regenerated

**Quality Checks**:
- [ ] Schema compiles without errors
- [ ] All indexes created correctly
- [ ] Can create/query teams via dev dashboard

---

### **PHASE 2: AI Tools (Canvas Manipulation)** 🤖
**Goal**: Enable AI to modify canvas via natural language
**Dependencies**: Phase 1 (teams data)
**Files**:
- `convex/ai/tools.ts` - Add 4 new tools

**New Tools**:
1. `placePlayerOnCanvas` - "Put Haaland at CF"
2. `removePlayerFromCanvas` - "Remove Rashford"
3. `swapPlayersOnCanvas` - "Swap Rashford with Garnacho"
4. `suggestLineupOptimizations` - "Optimize my lineup"

**Quality Checks**:
- [ ] All tools have proper Convex validators
- [ ] Error handling for missing players
- [ ] Tools return structured responses
- [ ] No side effects if player not found

**Technical Notes**:
- Use `ctx.runQuery` for reads, `ctx.runMutation` for writes
- Always fuzzy match player names (case-insensitive)
- Return fit scores with each placement
- Handle edge cases (empty roles, invalid swaps)

---

### **PHASE 3: UI Components** 🎨
**Goal**: Build reusable components for bench and market
**Dependencies**: Phase 1 (teams data)
**Files**:
- `app/components/Canvas/PlayerBench.tsx` (NEW)
- `app/components/Canvas/PlayerMarket.tsx` (NEW)
- `app/hooks/useCanvasState.ts` (UPDATE)

**Component Specs**:

#### PlayerBench
```typescript
Props:
  - players: Profile[] (squad members)
  - onDragStart: (player) => void

Features:
  - Horizontal scroll
  - Shows player cards with fit scores
  - Draggable to formation
```

#### PlayerMarket
```typescript
Props:
  - searchQuery: string
  - onSearchChange: (query) => void
  - positionFilter: string | null
  - onPositionFilterChange: (pos) => void
  - players: Profile[]
  - onDragStart: (player) => void

Features:
  - Search bar with real-time filtering
  - Position filter buttons
  - Grid layout with virtual scrolling
  - Shows players from ALL teams
```

#### useCanvasState (Enhanced)
```typescript
Returns:
  - startingXI: Profile[]
  - bench: Profile[]
  - searchQuery: string
  - setSearchQuery: (q) => void
  - positionFilter: string | null
  - setPositionFilter: (p) => void
  - marketPlayers: Profile[]
```

**Quality Checks**:
- [ ] Components use proper TypeScript types
- [ ] Drag & drop uses @dnd-kit correctly
- [ ] Real-time updates via Convex subscriptions
- [ ] Loading states handled
- [ ] Empty states handled

---

### **PHASE 4: Routes & Pages** 🚀
**Goal**: Create club picker and club-specific canvas
**Dependencies**: Phase 3 (UI components)
**Files**:
- `app/clubs/page.tsx` (NEW)
- `app/club/[clubId]/page.tsx` (NEW)
- `app/api/chat/route.ts` (UPDATE)

**Route Specs**:

#### `/clubs` - Club Picker
```typescript
Features:
  - League dropdown selector
  - Team grid with badges
  - Click to navigate to /club/[clubId]
  - Beautiful gradient background
```

#### `/club/[clubId]` - Club Canvas
```typescript
Layout:
  - 60% left: Canvas + Bench + Market
  - 40% right: AI Chat
  
Features:
  - Shows club name, manager, tactic
  - Real-time fit score calculations
  - Drag & drop between all sections
  - AI chat with canvas tools enabled
```

#### Chat API Update
```typescript
Changes:
  - Accept canvasId in request
  - Add canvas manipulation tools
  - Include club context in system prompt
  - Stream tool calls back to UI
```

**Quality Checks**:
- [ ] Dynamic routes work correctly
- [ ] useRouter navigation smooth
- [ ] Chat tools properly integrated
- [ ] Tool results stream back to UI
- [ ] Error boundaries in place

**AI SDK Integration**:
```typescript
// Proper tool definition
tools: {
  placePlayer: {
    description: "Place a player on the canvas",
    parameters: z.object({
      playerName: z.string().describe("Player name to place"),
      roleId: z.string().describe("Role ID like 'cf', 'lwb'"),
    }),
    execute: async ({ playerName, roleId }) => {
      // Must use ConvexHttpClient, not useAction
      const result = await convexClient.action(
        api.ai.tools.placePlayerOnCanvas,
        { canvasId, playerName, roleId, seasonId }
      );
      return result;
    },
  },
}
```

---

### **PHASE 5: Data & Testing** 🧪
**Goal**: Seed teams and test complete flow
**Dependencies**: All previous phases
**Files**:
- `convex/seedTeams.ts` (NEW)
- Manual testing checklist

**Seed Data**:
```typescript
Teams to create:
  - Manchester United (Premier League)
  - Real Madrid (La Liga)
  - Bayern Munich (Bundesliga)

Each team:
  - Link to tactic (manager system)
  - 25 players in squad
  - Mark 11 as starting XI
```

**Testing Checklist**:
- [ ] Club picker shows all leagues
- [ ] Selecting club loads canvas
- [ ] Starting XI displays on pitch
- [ ] Bench shows substitutes
- [ ] Market search works
- [ ] Drag & drop works
- [ ] AI can place players ("Put Haaland at CF")
- [ ] AI can analyze ("How does Rashford fit?")
- [ ] AI can optimize ("Improve my lineup")
- [ ] Real-time fit scores update

---

## 🔐 Technical Best Practices

### React Patterns
```typescript
// ✅ DO: Use proper TypeScript types
interface PlayerBenchProps {
  players: Array<Profile & { player: Player }>;
  onDragStart: (player: Profile) => void;
}

// ✅ DO: Handle loading states
if (!club || !tactic) {
  return <LoadingSpinner />;
}

// ✅ DO: Use Convex's "skip" pattern
const squad = useQuery(
  api.teams.getSquad,
  club ? { teamId: club._id, seasonId } : "skip"
);

// ❌ DON'T: Call hooks conditionally
// ❌ DON'T: Mutate props directly
// ❌ DON'T: Forget error boundaries
```

### AI SDK Patterns
```typescript
// ✅ DO: Use proper tool parameter validation
parameters: z.object({
  playerName: z.string().describe("Full player name"),
  roleId: z.string().describe("Role ID from tactic"),
}),

// ✅ DO: Handle async tool execution properly
execute: async (params) => {
  try {
    const result = await convexClient.action(...);
    return result;
  } catch (error) {
    return { success: false, error: error.message };
  }
},

// ✅ DO: Stream responses back to UI
const result = streamText({
  model: anthropic("claude-3-5-sonnet-20241022"),
  messages,
  tools,
});
return result.toDataStreamResponse();

// ❌ DON'T: Use React hooks in tool execute
// ❌ DON'T: Forget to handle tool errors
// ❌ DON'T: Block on tool execution
```

### Convex Patterns
```typescript
// ✅ DO: Use proper validators
export const getSquad = query({
  args: {
    teamId: v.id("teams"),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args) => {
    // Implementation
  },
});

// ✅ DO: Enrich related data
const enriched = await Promise.all(
  profiles.map(async (profile) => {
    const player = await ctx.db.get(profile.playerId);
    return { ...profile, player };
  })
);

// ✅ DO: Use indexes for queries
.withIndex("by_team_season", (q) => 
  q.eq("teamId", teamId).eq("seasonId", seasonId)
)

// ❌ DON'T: Scan entire table
// ❌ DON'T: Use mutation in query
// ❌ DON'T: Return undefined (return null)
```

---

## 🚨 Common Pitfalls to Avoid

### 1. **AI Tool Execution Context**
❌ **WRONG**: Using React hooks in tool.execute
```typescript
execute: async () => {
  const data = useQuery(api.something); // ❌ Hooks in async function
}
```

✅ **RIGHT**: Use ConvexHttpClient
```typescript
execute: async () => {
  const result = await convexClient.action(api.something, args);
}
```

### 2. **Convex Query Dependencies**
❌ **WRONG**: Calling query with undefined args
```typescript
const squad = useQuery(api.teams.getSquad, { 
  teamId: club._id, // ❌ club might be undefined
});
```

✅ **RIGHT**: Use "skip" pattern
```typescript
const squad = useQuery(
  api.teams.getSquad,
  club ? { teamId: club._id } : "skip"
);
```

### 3. **Type Safety**
❌ **WRONG**: Using `any` everywhere
```typescript
const handleDrag = (player: any) => { // ❌
  // ...
}
```

✅ **RIGHT**: Proper types
```typescript
import { Doc } from "@/convex/_generated/dataModel";

const handleDrag = (player: Doc<"players">) => {
  // ...
}
```

---

## 📊 Success Metrics

After implementation:
- ✅ All TypeScript compiles with 0 errors
- ✅ No React warnings in console
- ✅ All Convex functions properly typed
- ✅ AI tools execute without errors
- ✅ Drag & drop smooth (60 FPS)
- ✅ Real-time updates < 100ms
- ✅ Chat responses stream properly
- ✅ Complete flow works end-to-end

---

## 🎯 Execution Order

1. **Phase 1** (30 min) - Schema changes, teams CRUD
2. **Phase 2** (45 min) - AI tools with proper error handling
3. **Phase 3** (60 min) - UI components with drag & drop
4. **Phase 4** (60 min) - Routes and chat integration
5. **Phase 5** (30 min) - Seed data and testing

**Total Estimated Time**: 3.5 hours
**Buffer for debugging**: 1 hour
**Total**: 4.5 hours

---

Let's build this right! 🚀

