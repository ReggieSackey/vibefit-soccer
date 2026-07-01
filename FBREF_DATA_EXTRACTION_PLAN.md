# FBRef Data Extraction - Complete Plan

## **ACTUAL 2025/26 PREMIER LEAGUE TEAMS**

Based on scraping https://fbref.com/en/comps/9/Premier-League-Stats:

1. Arsenal ✅
2. Aston Villa ✅
3. Bournemouth ✅
4. Brentford ✅
5. Brighton and Hove Albion ✅
6. **Burnley** ✅ (PROMOTED - need to add)
7. Chelsea ✅
8. Crystal Palace ✅
9. Everton ✅
10. Fulham ✅
11. **Leeds United** ❌ (PROMOTED - need to add)
12. Liverpool ✅
13. Manchester City ✅
14. Manchester United ✅
15. Newcastle United ✅
16. Nottingham Forest ✅
17. **Sunderland** ❌ (PROMOTED - need to add)
18. Tottenham Hotspur ✅
19. West Ham United ✅
20. Wolverhampton Wanderers ✅

**Teams to Move to Championship:**
- Leicester City (currently marked as PL - WRONG)
- Ipswich Town (currently marked as PL - WRONG)
- Southampton (currently marked as PL - WRONG)

---

## **DATA SOURCES & EXTRACTION**

### **1. Match Report Pages** 
URL: `https://fbref.com/en/matches/{matchId}/{team1}-{team2}-{date}-{competition}`

**Extractable Data:**
- ✅ Formation used (e.g., "3-4-3", "4-1-4-1")
- ✅ Starting XI with positions
- ✅ Bench players
- ✅ Substitutions (who/when)
- ✅ Goals (scorer, assister, time)
- ✅ Cards (yellow/red, player, time)
- ✅ Match stats per player:
  - Minutes, goals, assists, shots, shots on target
  - Cards, fouls, offsides, crosses
  - Tackles won, interceptions
  - PKs won/conceded

**Use For:**
- Formation frequency analysis
- Position versatility per player
- Match-by-match tactical patterns

---

### **2. Team Match Log Pages**

Base URL: `https://fbref.com/en/squads/{teamId}/2025-2026/matchlogs/all_comps/{category}/`

#### **A. Defense Match Logs** (`/defense/`)
**Stats Per Match + Aggregated:**
- Tackles (total, won, by third: def/mid/att)
- Challenges (dribblers tackled, attempts, %, lost)
- Blocks (total, shots blocked, passes blocked)
- Interceptions
- Clearances
- Errors leading to shots

**Tactical Calculations:**
```typescript
highPress = tackles_att_3rd / total_tackles
midPress = tackles_mid_3rd / total_tackles
lowBlock = tackles_def_3rd / total_tackles
aggression = (tackles + challenges) / 90
```

#### **B. Shooting Match Logs** (`/shooting/`)
**Stats Per Match:**
- Shots (total, on target, %)
- Goals
- xG (expected goals)
- npxG (non-penalty xG)
- xG per shot
- Goals per shot
- Distance of shots

**Tactical Calculations:**
```typescript
shotVolume = shots_per90
shotQuality = xg_per_shot
finishing = (goals / xg) // Overperformance
longRangeShots = shots_from_distance_per90
```

#### **C. Passing Match Logs** (`/passing/`)
**Stats Per Match:**
- Passes (total, completed, %)
- Pass distance (short/medium/long, completion % for each)
- Progressive passes
- Passes into final third
- Passes into penalty area
- xA (expected assists)
- Assisted shots

**Tactical Calculations:**
```typescript
possession = pass_completion_pct
buildupSpeed = progressive_passes_per90
finalThirdPenetration = passes_into_final_third_per90
directness = passes_long / passes_total
```

#### **D. Passing Types Match Logs** (`/passing_types/`)
**Stats Per Match:**
- Pass types (ground, low, high)
- Corners (total, in-swinging, out-swinging, straight)
- Crosses
- Through balls
- Switches

**Tactical Calculations:**
```typescript
width = (crosses + switches) / passes_total
penetration = through_balls_per90
setPlayReliance = corner_kicks_per90
```

#### **E. GCA (Goal/Shot Creation) Match Logs** (`/gca/`)
**Stats Per Match:**
- SCA (shot-creating actions)
- GCA (goal-creating actions)
- Types: passes, dribbles, shots, fouls drawn, defensive actions

**Tactical Calculations:**
```typescript
creativity = sca_per90
efficiency = gca / sca
playStyle = {
  passing: sca_passes / sca_total,
  dribbling: sca_dribbles / sca_total,
  directShooting: sca_shots / sca_total
}
```

#### **F. Goalkeeper Match Logs** (`/keeper/`)
**Stats Per Match:**
- Shots on target against
- Goals against
- Saves, save %
- PSxG (post-shot xG)
- Distribution (passes, throws, launches, %, avg length)

**Tactical Calculations:**
```typescript
gkSweeping = (passes_launched / passes_total)
gkDistribution = passes_avg_length
gkShotStopping = save_pct
gkReflexes = (saves - expected_saves) // From PSxG
```

---

### **3. Individual Player Pages**
URL: `https://fbref.com/en/players/{playerId}/{playerName}`

**Extractable Data:**

#### **Bio Section:**
- ✅ Birth date: `"birthDate": "1999-08-12"` (JSON-LD)
- ✅ Height: `189cm` 
- ✅ Weight: `88kg`
- ✅ Position: `DF (CB)`
- ✅ Foot: `Right`
- ✅ Image: `https://fbref.com/req/202302030/images/headshots/{playerId}_2022.jpg`

#### **Season Stats Tables:**
All available per season with BOTH totals AND per90:

1. **Standard Stats** (`stats_standard_dom_lg`)
   - Minutes, appearances, goals, assists, PKs, cards

2. **Shooting** (`stats_shooting_dom_lg`)
   - Shots, shots on target, xG, npxG, distance

3. **Passing** (`stats_passing_dom_lg`)
   - Passes, completion %, progressive, into final third, key passes, xA

4. **Passing Types** (`stats_passing_types_dom_lg`)
   - Pass types, corners, crosses, through balls, switches

5. **GCA** (`stats_gca_dom_lg`)
   - Shot-creating actions, goal-creating actions by type

6. **Defense** (`stats_defense_dom_lg`)
   - Tackles, pressures (by third), blocks, interceptions, clearances

7. **Possession** (`stats_possession_dom_lg`)
   - Touches (by zone), dribbles, carries, progressive carries

8. **Playing Time** (`stats_playing_time_dom_lg`)
   - Minutes breakdown, games started, subs

9. **Miscellaneous** (`stats_misc_dom_lg`)
   - Fouls, aerial duels, ball recoveries, dispossessed

**FBref Already Provides Per90!** 
- Each table has both counting stats AND per90 columns
- We don't need to calculate - just extract both

---

## **COMPREHENSIVE IMPORT STRATEGY**

### **Phase 1: Fix Team Classifications**
1. Update Leicester, Ipswich, Southampton → `league: "Championship"`
2. Add Burnley, Leeds United, Sunderland → `league: "Premier League"`

### **Phase 2: Player Enrichment**
For each of ~500 players:
```typescript
1. Scrape individual player page
2. Extract bio:
   - dob: "1999-08-12"
   - height: "189cm"
   - weight: "88kg"
   - imageUrl: "https://fbref.com/req/.../headshots/{id}.jpg"
   - foot: "R" (already have)
   - positions: ["DF", "CB"] (already have)

3. Extract ALL season stats for 2025/26:
   - Standard (goals, assists, minutes, cards)
   - Shooting (shots, xG, accuracy)
   - Passing (completion, progressive, key passes)
   - Passing Types (crosses, through balls, switches)
   - GCA (shot/goal creating actions)
   - Defense (tackles, pressures by zone, blocks, interceptions)
   - Possession (touches by zone, dribbles, carries)
   - Misc (aerial duels, fouls, recoveries)

4. Update database:
   - players table: dob, height, weight, imageUrl
   - profiles.metrics.totals: ALL counting stats
   - profiles.metrics.per90: ALL per90 stats (from FBref)
```

### **Phase 3: Team Tactical Enrichment**
For each of 20 teams:
```typescript
1. Scrape 6 match log pages:
   - Defense, Shooting, Passing, Passing Types, GCA, Keeper

2. Aggregate stats across all matches

3. Calculate detailed sliders:
   - press: { high, mid, low, success }
   - attack: { directness, width, crosses, throughBalls, shotVolume }
   - buildup: { tempo, retention, progression }
   - defense: { lineHeight, aggression, blocking, aerial }

4. Extract formation frequency from match reports

5. Update tactics table with:
   - mostUsedFormation (from frequency)
   - Rich sliders object
   - inPossessionShape
   - outOfPossessionShape
```

### **Phase 4: Team Metadata**
For each team:
```typescript
1. Fetch football-data.org team data
2. Update teams table:
   - shortName (e.g., "Man Utd")
   - logoUrl/crestUrl
```

---

## **IMPLEMENTATION NOTES**

**Rate Limiting:**
- 7 seconds between each request
- ~500 players × 7s = ~60 minutes for player enrichment
- ~120 team pages × 7s = ~15 minutes for team tactics
- **Total: ~75 minutes for complete enrichment**

**Error Handling:**
- Skip players with failed scrapes (log errors)
- Continue with next player/team
- Report summary at end

**Data Quality:**
- All per90 stats come directly from FBref (pre-calculated)
- Formation data from actual match usage
- Sliders calculated from real match aggregations
- Much richer than current generic 0.5 values

**Schema Updates Needed:**
- `players` table: Add `height`, `weight` fields
- `tactics` table: Update `sliders` to accept nested object (or use `v.any()`)

