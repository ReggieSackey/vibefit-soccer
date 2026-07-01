# Manual Testing for Phase 3 Queries

## Testing via Convex Dashboard

The easiest way to test these queries is through the Convex Dashboard:

1. Go to your Convex Dashboard: https://dashboard.convex.dev
2. Select your project: `vibefit-soccer`
3. Go to the "Functions" tab
4. Navigate to `fitness/getFitData`

### Test 1: `getTacticRoles`

**Function:** `fitness/getFitData:getTacticRoles`

**Args:**
```json
{
  "tacticId": "jn779kzt0n0k3njtvr034662bh7sdwm7"
}
```
*Replace with an actual tactic ID from your `tactics` table*

**Expected Result:**
```json
{
  "formation": "4-3-3",
  "sliders": {
    "press": 0.5,
    "directness": 0.5,
    "width": 0.5,
    "restDefenseRisk": 0.5
  },
  "roles": [
    {
      "id": "gk",
      "label": "Goalkeeper",
      "position": "GK"
    },
    // ... more roles
  ]
}
```

### Test 2: `getAllPlayersForSeason`

**Function:** `fitness/getFitData:getAllPlayersForSeason`

**Args:**
```json
{
  "seasonId": "jh75z9cfddhndgksg26ssngf357scr09",
  "teamId": "js779xhd0fm4c7e35jzxa12vg97sc4nh",
  "limit": 5
}
```
*Replace with actual season and team IDs*

**Expected Result:**
```json
[
  {
    "id": "player_id_1",
    "name": "Player Name",
    "team": "Team Name",
    "minutes": 2500,
    "per90": {
      "goals_per90": 0.5,
      "shots_per90": 3.2,
      // ... more stats
    },
    "foot": "R",
    "positions": ["CF", "ST"]
  },
  // ... more players
]
```

### Test 3: `getPlayersForFit`

**Function:** `fitness/getFitData:getPlayersForFit`

**Args:**
```json
{
  "playerIds": ["player_id_1", "player_id_2"],
  "seasonId": "season_id"
}
```

**Expected Result:**
Same format as `getAllPlayersForSeason` but only for specified players.

### Test 4: `getTeamTactic`

**Function:** `fitness/getFitData:getTeamTactic`

**Args:**
```json
{
  "teamId": "team_id"
}
```

**Expected Result:**
Same format as `getTacticRoles`.

## Getting IDs for Testing

### Get a Season ID
```
In Dashboard → Data → seasons table
Pick any season, copy the _id field
```

### Get a Team ID
```
In Dashboard → Data → teams table
Pick any team (e.g., Arsenal, Liverpool), copy the _id field
```

### Get a Tactic ID
```
In Dashboard → Data → tactics table
Pick any tactic, copy the _id field
OR
Get it from a team's tacticId field
```

### Get Player IDs
```
In Dashboard → Data → profiles table
Filter by your seasonId
Pick any profiles, copy the playerId field
```

## Validation Checklist

For each query, verify:

- ✅ Returns expected data structure
- ✅ All required fields present
- ✅ per90 stats populated
- ✅ No errors in console
- ✅ Handles missing data gracefully

## Common Test Scenarios

### Scenario 1: Full Team Fit Data
1. Get a teamId
2. Call `getAllPlayersForSeason` with that team
3. Pick 11 player IDs from results
4. Call `getPlayersForFit` with those IDs
5. Get the team's tactic with `getTeamTactic`
6. Verify all data needed for fit calculation is present

### Scenario 2: Individual Player
1. Get a player ID from `profiles` table
2. Get the corresponding profileId
3. Call `getPlayerForFitByProfile`
4. Verify per90 stats are present

### Scenario 3: Empty Results
1. Call `getPlayersForFit` with invalid player IDs
2. Verify it returns empty array (not error)
3. Call `getAllPlayersForSeason` with a season that has no profiles
4. Verify it returns empty array

## Success Criteria

✅ Phase 3 is complete when:
1. All 5 queries run without errors
2. Queries return data in correct format
3. per90 stats are populated
4. Error cases handled gracefully
5. No TypeScript errors

## Next Phase

Once Phase 3 is verified:
- Move to Phase 4: Create `calculateLineupFit` action
- This action will call these queries and use the calculator
- Then we'll have end-to-end fit calculation working!

