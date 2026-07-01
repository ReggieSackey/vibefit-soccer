# Per90-Based Fit Calculation System

## Overview

This module implements a **tactic-aware fitness calculation system** that evaluates how well players fit specific roles based on their per90 statistics and the team's tactical approach.

## Status: Phase 1-4 Complete ✅

### Phase 1: Core Calculator ✅
**File:** `fitCalculatorPer90.ts`

Pure calculation engine that:
- ✅ Adjusts role requirements based on tactical sliders
- ✅ Calculates player-role fit using cosine similarity
- ✅ Applies penalties (minutes, foot, position)
- ✅ Computes team synergy (pairwise complementarity)
- ✅ Produces overall team score (70% fit + 30% synergy)

### Phase 2: Role Weights ✅
**File:** `roleWeightsPer90.ts`

Comprehensive role definitions for:
- ✅ **Defenders:** GK, CB, LB/RB, LWB/RWB
- ✅ **Midfielders:** CDM, CM, CAM
- ✅ **Attackers:** LW/RW, CF/ST
- ✅ **Lookup system:** Supports role IDs, numbers (6/8/10/9), partial matches
- ✅ **Side-specific:** L/R roles for foot matching

### Phase 3: Convex Queries ✅
**File:** `getFitData.ts`

Database queries for fit calculation:
- ✅ **getPlayersForFit:** Fetch player per90 stats
- ✅ **getTacticRoles:** Fetch tactic configuration
- ✅ **getAllPlayersForSeason:** Get all players for market/bench
- ✅ **getPlayerForFitByProfile:** Get single player data
- ✅ **getTeamTactic:** Get team's default tactic

### Phase 4: Convex Action ✅
**File:** `calculateLineupFit.ts`

Main API endpoints:
- ✅ **calculateFit:** Calculate full lineup fit scores
- ✅ **calculateSinglePlayerFit:** Calculate fit for one player-role
- ✅ **comparePlayersForRole:** Rank players for a position

## How It Works

### 1. Define Role Requirements
```typescript
const CF_WEIGHTS = {
  goals_per90: 0.40,           // Most important
  shots_on_target_per90: 0.25,
  shots_per90: 0.15,
  touches_att_pen_per90: 0.10,
  key_passes_per90: 0.05,
  pressures_att_3rd_per90: 0.05,
};
```

### 2. Apply Tactical Adjustments
```typescript
// High press tactic (0.9) increases pressing importance
const adjusted = adjustWeights(CF_WEIGHTS, {
  press: 0.9,
  directness: 0.7,
  width: 0.5,
  restDefenseRisk: 0.6,
}, 'cf');

// pressures_att_3rd_per90 weight increases from 0.05 to ~0.08
```

### 3. Calculate Fit (Frontend)
```typescript
import { useAction } from "convex/react";
import { api } from "@/convex/_generated/api";

// In your component
const calculateLineupFit = useAction(api.fitness.calculateLineupFit.calculateFit);

const result = await calculateLineupFit({
  lineup: [
    { roleId: 'cf', playerId: salahId },
    { roleId: 'lw', playerId: diazId },
    // ... more players
  ],
  tacticId: kloppTactic._id,
  seasonId: currentSeason._id,
});

// Returns:
// {
//   roleFits: [
//     { roleId: 'cf', playerId: 'k17...', playerName: 'Salah', fit: 0.756 },
//     { roleId: 'lw', playerId: 'k17...', playerName: 'Díaz', fit: 0.748 }
//   ],
//   synergy: 0.099,
//   teamScore: 0.548,
//   metadata: {
//     formation: '4-3-3',
//     playerCount: 11,
//     calculatedAt: 1697234567890
//   }
// }
```

## Tactical Sliders

### Press (0-1)
- **High (0.8-1.0):** Emphasizes pressing stats (pressures_per90, pressures_att_3rd_per90)
- **Low (0-0.3):** De-emphasizes pressing

### Directness (0-1)
- **High (0.8-1.0):** Values progressive passes/carries
- **Low (0-0.3):** De-emphasizes vertical play

### Width (0-1)
- **High (0.8-1.0):** Emphasizes crosses, switches, wide play
- **Low (0-0.3):** De-emphasizes width

### Rest Defense Risk (0-1)
- **High (0.8-1.0):** Requires better defensive awareness, penalizes errors more
- **Low (0-0.3):** Less emphasis on defensive solidity

## Example Results

### Liverpool 4-3-3 (Gegenpressing)
```
Formation: 4-3-3
Press: 95% | Directness: 75% | Width: 70% | Risk: 60%

Results:
  CB  - Van Dijk       86.8% █████████████████
  RB  - Trent AA       76.0% ███████████████
  CDM - Fabinho        76.8% ███████████████
  RW  - Salah          75.6% ███████████████
  CF  - Núñez          67.7% ██████████████

Team Score: 54.8%
Synergy: 9.9%
```

## API Structure

### Types
```typescript
type Player = {
  id: string;
  name: string;
  minutes: number;
  per90: Vec;          // Per90 stats from FBRef
  foot?: 'L'|'R'|'B';
  positions?: string[];
};

type Role = {
  id: string;
  label: string;
  baseW: Vec;          // Base stat weights
  position?: string;
  side?: 'L'|'R'|'C'|'any';
};

type Tactic = {
  formation: string;
  sliders: {
    press: number;
    directness: number;
    width: number;
    restDefenseRisk: number;
  };
};
```

### Main Functions
```typescript
// Calculate lineup fit
lineupFit(
  players: Array<{ roleId: string; player: Player }>,
  roles: Role[],
  tactic: Tactic
): LineupFitResult

// Get role weights
getRoleWeights(roleId: string): RoleWeights | null

// Get all role weights for a formation
getFormationRoleWeights(
  roles: Array<{ id: string; position: string; label: string }>,
  formation: string
): Map<string, RoleWeights>
```

## Testing

### Run Unit Tests
```bash
# Phase 1: Core calculator
pnpm exec tsx convex/fitness/fitCalculatorPer90.test.ts

# Phase 2: Role weights
pnpm exec tsx convex/fitness/roleWeightsPer90.test.ts

# Integration: Phase 1 + 2
pnpm exec tsx convex/fitness/integration.test.ts
```

### Test Coverage
- ✅ Weight adjustment by tactical sliders
- ✅ Cosine similarity calculation
- ✅ Penalty application (minutes, foot, position)
- ✅ Synergy calculation
- ✅ Empty/partial lineup handling
- ✅ All 17 positions defined
- ✅ Number-based lookup (6/8/10/9)
- ✅ Tactical comparison (gegenpressing vs possession)

## API Reference

### Actions (Call from Frontend)

#### `calculateFit`
Calculate fit for an entire lineup.

```typescript
const result = await calculateLineupFit({
  lineup: Array<{ roleId: string, playerId: Id<"players"> }>,
  tacticId: Id<"tactics">,
  seasonId: Id<"seasons">
});
```

#### `calculateSinglePlayerFit`
Calculate fit for one player in one role (useful for hover previews).

```typescript
const result = await calculateSinglePlayerFit({
  playerId: Id<"players">,
  roleId: string,
  tacticId: Id<"tactics">,
  seasonId: Id<"seasons">
});
// Returns: { fit: number, playerName: string, roleName: string }
```

#### `comparePlayersForRole`
Rank multiple players for the same role.

```typescript
const ranked = await comparePlayersForRole({
  playerIds: Array<Id<"players">>,
  roleId: string,
  tacticId: Id<"tactics">,
  seasonId: Id<"seasons">
});
// Returns: Array<{ playerId, playerName, fit, rank }>
```

### Queries (Call from Actions/Server)

See `getFitData.ts` for database queries:
- `getPlayersForFit`
- `getTacticRoles`
- `getAllPlayersForSeason`
- `getPlayerForFitByProfile`
- `getTeamTactic`

## Next Steps

### Phase 5: Frontend Integration (Next)
- Call API on drag-and-drop
- Update fit badges
- Display team score

### Phase 6: UI Enhancements (Pending)
- Color-coded fit badges
- Team score visualization
- Loading states
- Error handling

## Performance

- **Calculation:** O(n) for n players, O(n²) for synergy (max 55 pairs for 11 players)
- **Speed:** < 100ms for full lineup calculation
- **Pure functions:** No database access in calculator

## Key Features

- 🔥 **Tactic-aware:** Fits change based on tactical sliders
- 🔥 **Formation-agnostic:** Works with any formation
- 🔥 **Comprehensive:** All positions covered (GK to CF)
- 🔥 **Flexible:** Handles number-based (6/8/10/9) and string-based role IDs
- 🔥 **Penalties:** Accounts for minutes, foot preference, position
- 🔥 **Synergy:** Evaluates player complementarity
- 🔥 **Testable:** Pure functions, fully tested

## Example Use Cases

1. **Drag player onto canvas** → Calculate fit for that role + team score
2. **Change tactical sliders** → Recalculate all fits
3. **Compare tactics** → Same lineup, different tactics
4. **Player scouting** → Find best role for a new signing
5. **Lineup optimization** → Find highest-scoring XI

---

**Version:** 1.0  
**Last Updated:** October 14, 2025  
**Status:** Phase 1 & 2 Complete ✅

