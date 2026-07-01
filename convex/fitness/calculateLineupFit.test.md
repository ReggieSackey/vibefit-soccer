# Testing Calculate Lineup Fit Action

## Overview

The `calculateLineupFit` action is the main API endpoint for the tactic-aware fit system. It combines:
- Phase 3 queries (fetch data)
- Phase 2 role weights (stat requirements)
- Phase 1 calculator (compute fit)

## Testing via Convex Dashboard

### Test 1: Calculate Full Lineup Fit

**Function:** `fitness/calculateLineupFit:calculateFit`

**Args Example:**
```json
{
  "lineup": [
    {
      "roleId": "gk",
      "playerId": "<goalkeeper_id>"
    },
    {
      "roleId": "cb",
      "playerId": "<center_back_id>"
    },
    {
      "roleId": "lb",
      "playerId": "<left_back_id>"
    },
    {
      "roleId": "rb",
      "playerId": "<right_back_id>"
    },
    {
      "roleId": "cdm",
      "playerId": "<defensive_mid_id>"
    },
    {
      "roleId": "cm",
      "playerId": "<central_mid_id>"
    },
    {
      "roleId": "cam",
      "playerId": "<attacking_mid_id>"
    },
    {
      "roleId": "lw",
      "playerId": "<left_winger_id>"
    },
    {
      "roleId": "rw",
      "playerId": "<right_winger_id>"
    },
    {
      "roleId": "cf",
      "playerId": "<striker_id>"
    }
  ],
  "tacticId": "<tactic_id>",
  "seasonId": "<season_id>"
}
```

**Expected Result:**
```json
{
  "roleFits": [
    {
      "roleId": "gk",
      "playerId": "k17...",
      "playerName": "Player Name",
      "fit": 0.75
    },
    // ... more role fits
  ],
  "synergy": 0.12,
  "teamScore": 0.68,
  "metadata": {
    "formation": "4-3-3",
    "playerCount": 10,
    "calculatedAt": 1697234567890
  }
}
```

**Validation:**
- ✅ `roleFits` array has one entry per lineup item
- ✅ Each fit score is between 0 and 1
- ✅ `synergy` is between 0 and 1
- ✅ `teamScore` is between 0 and 1
- ✅ `metadata.formation` matches tactic
- ✅ `metadata.playerCount` matches lineup length

### Test 2: Calculate Single Player Fit

**Function:** `fitness/calculateLineupFit:calculateSinglePlayerFit`

**Args:**
```json
{
  "playerId": "<player_id>",
  "roleId": "cf",
  "tacticId": "<tactic_id>",
  "seasonId": "<season_id>"
}
```

**Expected Result:**
```json
{
  "fit": 0.85,
  "playerName": "Mohamed Salah",
  "roleName": "Center Forward"
}
```

**Validation:**
- ✅ `fit` is between 0 and 1
- ✅ `playerName` matches player
- ✅ `roleName` matches role

### Test 3: Compare Players for Role

**Function:** `fitness/calculateLineupFit:comparePlayersForRole`

**Args:**
```json
{
  "playerIds": ["<player1>", "<player2>", "<player3>"],
  "roleId": "cf",
  "tacticId": "<tactic_id>",
  "seasonId": "<season_id>"
}
```

**Expected Result:**
```json
[
  {
    "playerId": "k17...",
    "playerName": "Player A",
    "fit": 0.92,
    "rank": 1
  },
  {
    "playerId": "k17...",
    "playerName": "Player B",
    "fit": 0.78,
    "rank": 2
  },
  {
    "playerId": "k17...",
    "playerName": "Player C",
    "fit": 0.65,
    "rank": 3
  }
]
```

**Validation:**
- ✅ Results sorted by fit (descending)
- ✅ Rank 1 has highest fit
- ✅ All fits between 0 and 1

## Getting Test Data

### Step 1: Get Season and Tactic IDs

```
Dashboard → Data → seasons
Pick: Premier League 2024/2025
Copy: _id

Dashboard → Data → tactics  
Pick: Any tactic (e.g., "Default 4-3-3")
Copy: _id
```

### Step 2: Get Player IDs for a Team

```
Dashboard → Data → profiles
Filter: seasonId = <your_season_id>
Filter: teamId = <a_team_id>
Pick 11 players
Copy: playerId for each
```

### Step 3: Match Players to Roles

Look at the tactic's roles:
```
Dashboard → Data → tactics → <your_tactic> → roles
```

Map each player to appropriate role based on their positions.

## Test Scenarios

### Scenario 1: High-Fit Lineup
- Pick players that match their roles well
- Expected: teamScore > 0.7, most individual fits > 0.7

### Scenario 2: Low-Fit Lineup
- Pick players in wrong positions (e.g., striker as goalkeeper)
- Expected: teamScore < 0.4, low individual fits

### Scenario 3: Mixed Lineup
- Some good fits, some poor fits
- Expected: teamScore around 0.5-0.6

### Scenario 4: Different Tactics
- Same lineup with two different tactics
- Expected: Different fit scores due to slider differences

### Scenario 5: Empty Lineup
```json
{
  "lineup": [],
  "tacticId": "<tactic_id>",
  "seasonId": "<season_id>"
}
```
Expected: Returns 0 scores, doesn't crash

### Scenario 6: Player Without Per90 Data
- Use a player that doesn't have per90 stats
- Expected: Error or player skipped

## Common Errors and Solutions

### "No player data found"
**Cause:** Players don't have per90 stats for this season
**Solution:** 
1. Run FBRef import to populate per90 data
2. Or use players from a season that has data

### "Role not found in formation"
**Cause:** roleId doesn't match any role in the tactic
**Solution:**
1. Check tactic.roles array
2. Use correct roleId (e.g., "cf" not "striker")

### "Tactic not found"
**Cause:** Invalid tacticId
**Solution:** Use valid tactic ID from database

### "No role weights defined"
**Cause:** Formation not supported in roleWeightsPer90.ts
**Solution:** 
1. Check that formation has role weight definitions
2. Common formations (4-3-3, 3-4-3) are already supported

## Performance Testing

### Measure Response Time
1. Open browser DevTools → Network tab
2. Call action from frontend
3. Check time to complete
4. Should be < 500ms for 11 players

### Stress Test
Try with different lineup sizes:
- 1 player: Should work
- 11 players: Standard case
- 20 players: Should still work (but slow)

## Integration with Frontend

Once tested in dashboard, integrate with frontend:

```typescript
// In React component
import { useAction } from "convex/react";
import { api } from "@/convex/_generated/api";

const calculateLineupFit = useAction(api.fitness.calculateLineupFit.calculateFit);

// When lineup changes
useEffect(() => {
  async function updateFit() {
    const result = await calculateLineupFit({
      lineup: assignments.map(a => ({
        roleId: a.roleId,
        playerId: a.playerId,
      })),
      tacticId: tactic._id,
      seasonId: season._id,
    });
    
    setTeamScore(result.teamScore);
    // Update individual fit badges
  }
  
  updateFit();
}, [assignments]);
```

## Success Criteria

✅ Phase 4 is complete when:
1. `calculateFit` works with 11-player lineup
2. Returns valid fit scores (0-1 range)
3. Different tactics produce different scores
4. `calculateSinglePlayerFit` works
5. `comparePlayersForRole` ranks correctly
6. No errors in console
7. Response time < 500ms

## Next Phase

After Phase 4 is verified:
- Move to Phase 5: Frontend Integration
- Wire up the action to club/canvas pages
- Update fit badges in real-time
- Display team score

