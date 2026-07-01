# Testing getFitData Queries

## Overview

These queries fetch data from the Convex database in the format required by the fit calculator.

## Manual Testing Commands

### Test 1: Get Tactic Roles

```bash
# Replace <tacticId> with an actual tactic ID from your database
npx convex run fitness/getFitData:getTacticRoles '{"tacticId":"<tacticId>"}'
```

**Expected Output:**
```json
{
  "formation": "3-4-3",
  "sliders": {
    "press": 0.75,
    "directness": 0.65,
    "width": 0.8,
    "restDefenseRisk": 0.7
  },
  "roles": [
    { "id": "lwb", "label": "Left Wing-Back", "position": "LWB" },
    // ... more roles
  ]
}
```

### Test 2: Get Players For Fit

```bash
# Replace <playerId> and <seasonId> with actual IDs
npx convex run fitness/getFitData:getPlayersForFit '{
  "playerIds": ["<playerId1>", "<playerId2>"],
  "seasonId": "<seasonId>"
}'
```

**Expected Output:**
```json
[
  {
    "id": "k17...",
    "name": "Mohamed Salah",
    "team": "Liverpool",
    "minutes": 2800,
    "per90": {
      "goals_per90": 0.65,
      "shots_per90": 3.5,
      "key_passes_per90": 1.8,
      // ... more per90 stats
    },
    "foot": "L",
    "positions": ["RW", "CF"]
  }
]
```

### Test 3: Get All Players for Season

```bash
# Get all players with per90 stats for a season
npx convex run fitness/getFitData:getAllPlayersForSeason '{
  "seasonId": "<seasonId>",
  "limit": 10
}'
```

### Test 4: Get Team's Tactic

```bash
# Get a team's default tactic
npx convex run fitness/getFitData:getTeamTactic '{"teamId":"<teamId>"}'
```

## Integration Test Script

Here's a script to test the queries programmatically:

```typescript
// test-queries.ts
import { ConvexHttpClient } from "convex/browser";
import { api } from "../_generated/api";

const client = new ConvexHttpClient(process.env.CONVEX_URL!);

async function testQueries() {
  // Replace these with actual IDs from your database
  const tacticId = "k17..." as any;
  const seasonId = "k17..." as any;
  const playerIds = ["k17...", "k17..."] as any[];
  
  console.log("Testing getTacticRoles...");
  const tactic = await client.query(api.fitness.getFitData.getTacticRoles, {
    tacticId,
  });
  console.log("✅ Tactic:", tactic);
  
  console.log("\nTesting getPlayersForFit...");
  const players = await client.query(api.fitness.getFitData.getPlayersForFit, {
    playerIds,
    seasonId,
  });
  console.log("✅ Players:", players.length);
  console.log("  Sample:", players[0]);
}

testQueries().catch(console.error);
```

## Validation Checklist

When testing, verify:

### getTacticRoles
- [ ] Returns formation string
- [ ] Returns sliders (all values 0-1)
- [ ] Returns roles array
- [ ] Each role has id, label, position
- [ ] Throws error if tactic not found

### getPlayersForFit
- [ ] Returns array of player data
- [ ] Each player has all required fields
- [ ] per90 object contains stats
- [ ] minutes is a number
- [ ] foot is 'L', 'R', or 'B'
- [ ] positions is an array of strings
- [ ] Skips players without per90 data
- [ ] Handles missing players gracefully

### getAllPlayersForSeason
- [ ] Returns multiple players
- [ ] Respects limit parameter
- [ ] Filters by teamId if provided
- [ ] Only includes players with per90 stats

### getPlayerForFitByProfile
- [ ] Returns single player data
- [ ] Returns null if profile not found
- [ ] Returns null if no per90 stats

### getTeamTactic
- [ ] Returns team's tactic if assigned
- [ ] Returns null if no tactic assigned
- [ ] Throws error if team not found

## Common Issues

### "Player not found"
- Player ID doesn't exist in database
- Check spelling/formatting of ID

### "No per90 stats"
- Profile exists but doesn't have metrics.per90
- Run FBRef import script to populate per90 data

### "Tactic not found"
- Tactic ID is invalid
- Team doesn't have tacticId set
- Create/assign a tactic first

## Next Steps After Testing

Once queries are working:
1. ✅ Phase 3 complete
2. Move to Phase 4: Create calculateLineupFit action
3. Wire up queries in the action
4. Test end-to-end calculation

