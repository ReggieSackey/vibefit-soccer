# MEGA ENRICHMENT EXECUTION PLAN - 2025/26 SEASON

## 🎯 OBJECTIVE
Complete fresh start - CREATE ALL data from scratch for the 2025/2026 Premier League season.

## ⚠️ CRITICAL ASSUMPTIONS
1. **ALL TABLES ARE CLEARED**: seasons, teams, managers, tactics, players, profiles
2. **ONLY 20 PREMIER LEAGUE TEAMS**: No relegated teams (Leicester, Ipswich, Southampton don't exist)
3. **CREATE-ONLY MODE**: No upserts, no updates, only creates

## 📋 EXECUTION FLOW

### Step 1: Create Season
- Create single season: `2025/2026 - Premier League`
- Returns `seasonId` used for all profiles

### Step 2: Process Each Team (20 teams total)
For each team in alphabetical order:

#### 2.1 Fetch Football-Data.org Metadata
- Manager name, nationality, DOB
- Team short name, crest/logo
- Rate limit: 7 seconds between requests

#### 2.2 CREATE Manager
```typescript
managers.create({
  name: "Coach Name",
  nationality: "England",
  dob: "1975-05-20"
})
```

#### 2.3 CREATE Team
```typescript
teams.create({
  name: "Arsenal",
  shortName: "Arsenal",
  league: "Premier League",
  country: "England",
  logoUrl: "https://...",
  managerId: <managerId>,
  external: [
    { source: "football-data", externalId: "57" },
    { source: "fbref", externalId: "18bb7c10" }
  ]
})
```

#### 2.4 Scrape Formation Frequency (FBRef)
- URL: `https://fbref.com/en/squads/{fbrefId}/2025-2026/matchlogs/all_comps/schedule/`
- Extract: Most common formation from match logs
- Returns: `{ primary: "4-3-3", inPossession: "4-3-3", outOfPossession: "4-3-3" }`

#### 2.5 Calculate Detailed Tactical Sliders (FBRef Match Logs)
Scrape 6 categories from team match logs:
1. **Defense** (`/defense/`)
2. **Shooting** (`/shooting/`)
3. **Passing** (`/passing/`)
4. **Passing Types** (`/passing_types/`)
5. **GCA** (`/gca/`)
6. **Possession** (`/possession/`)

**Slider Calculations:**
```typescript
{
  // Core sliders
  press: (tackles_att_3rd/tackles * 1.5 + tackles_mid_3rd/tackles) / 2,
  directness: (passes_long / passes) * 3,
  width: crosses / 200 (normalized),
  restDefenseRisk: (tackles_att_3rd / tackles) * 2, // NEW: data-driven!
  
  // Detailed nested sliders
  pressing: {
    high: tackles_att_3rd / tackles,
    mid: tackles_mid_3rd / tackles,
    low: tackles_def_3rd / tackles,
    success: tackles_won / tackles
  },
  
  attack: {
    shotVolume: shots / 200 (normalized),
    shotQuality: (xg / shots) * 5,
    accuracy: shots_on_target_pct / 100,
    xG: xg / 30 (normalized),
    crosses: crosses / 200 (normalized),
    throughBalls: through_balls / 20 (normalized)
  },
  
  buildup: {
    passCompletion: passes_pct / 100,
    totalPasses: passes / 7000 (normalized),
    progressive: progressive_distance / 15000 (normalized),
    longPasses: passes_long / 100 (normalized),
    intoFinalThird: passes_into_final_third / 500 (normalized),
    intoPenaltyArea: passes_into_penalty_area / 200 (normalized)
  },
  
  creativity: {
    sca: sca / 150 (normalized),
    gca: gca / 30 (normalized),
    scaPasses: sca_passes / 100 (normalized),
    scaDribbles: sca_dribbles / 30 (normalized)
  },
  
  defense: {
    tackles: tackles / 300 (normalized),
    tacklesWon: tackles_won / 200 (normalized),
    blocks: blocks / 150 (normalized),
    interceptions: interceptions / 200 (normalized),
    clearances: clearances / 300 (normalized)
  },
  
  possession: {
    avgPossession: possession / 100,
    touches: touches / 8000 (normalized),
    touchesDefPen: touches_def_pen_area / 200 (normalized),
    touchesAttPen: touches_att_pen_area / 300 (normalized)
  }
}
```

#### 2.6 CREATE Tactic
```typescript
tactics.create({
  name: "Arsenal 2025/26",
  teamId: <teamId>,
  managerId: <managerId>,
  formation: "4-3-3",
  inPossessionShape: "4-3-3",
  outOfPossessionShape: "4-3-3",
  sliders: <calculatedSliders>,
  roles: <defaultRolesForFormation>
})
```

#### 2.7 Update Team with Tactic Link
```typescript
teams.update({
  id: <teamId>,
  tacticId: <tacticId>
})
```

#### 2.8 Scrape & CREATE Players + Profiles

**2.8.1 Get Player List from FBRef**
- URL: `https://fbref.com/en/squads/{fbrefId}/2025-2026/`
- Extract all player names + FBRef IDs from standard stats table

**2.8.2 For Each Player:**
1. **Scrape Player Page** (`https://fbref.com/en/players/{playerId}/`)
   - Bio: DOB, height, weight, foot, positions, image
   - Stats from multiple tables (2025-2026 rows only):

**Standard Stats Table:**
```typescript
totals: {
  minutes, appearances, goals, assists, yellowCards, redCards,
  xG, npxG
}
per90: {
  goals, assists, xG
}
```

**Shooting Stats Table:**
```typescript
totals: { shots, shotsOnTarget }
per90: { shots, shotsOnTarget }
```

**Passing Stats Table:**
```typescript
totals: { passes, passesCompleted, progressivePasses, keyPasses }
per90: { passes, passCompletion, progressivePasses }
```

**Defense Stats Table:**
```typescript
totals: { tackles, interceptions, blocks, clearances }
per90: { tackles, interceptions }
```

**Possession Stats Table:**
```typescript
totals: { touches, dribbles, progressiveCarries }
per90: { touches, dribbles }
```

**GCA Stats Table:**
```typescript
totals: { sca, gca }
per90: { sca, gca }
```

2. **CREATE Player:**
```typescript
players.create({
  name: "Bukayo Saka",
  dob: "2001-09-05",
  height: "178cm",
  weight: "70kg",
  foot: "L",
  positions: ["RW", "LW", "AM"],
  imageUrl: "https://...",
  external: [
    { source: "fbref", externalId: "abc123" }
  ]
})
```

3. **CREATE Profile with ADVANCED Metrics:**
```typescript
profiles.create({
  playerId: <playerId>,
  seasonId: <seasonId>,
  teamId: <teamId>,
  metrics: {
    totals: {
      minutes: 630,
      appearances: 7,
      goals: 3,
      assists: 2,
      additional: {
        yellowCards: 1,
        redCards: 0,
        shots: 15,
        shotsOnTarget: 8,
        xG: 2.5,
        npxG: 2.5,
        passes: 420,
        passesCompleted: 378,
        progressivePasses: 35,
        keyPasses: 12,
        tackles: 8,
        interceptions: 3,
        blocks: 1,
        clearances: 2,
        touches: 550,
        dribbles: 18,
        progressiveCarries: 45,
        sca: 15,
        gca: 2
      }
    },
    per90: {
      goals: 0.43,
      assists: 0.29,
      additional: {
        shots: 2.14,
        shotsOnTarget: 1.14,
        xG: 0.36,
        passes: 60.0,
        passCompletion: 0.90,
        progressivePasses: 5.0,
        tackles: 1.14,
        interceptions: 0.43,
        touches: 78.5,
        dribbles: 2.57,
        sca: 2.14,
        gca: 0.29
      }
    }
  }
})
```

## 📊 DATA SOURCES

### FBRef (Primary Stats Source)
- Team formation frequency: `/matchlogs/all_comps/schedule/`
- Team tactical stats: `/matchlogs/all_comps/{category}/` where category = defense, shooting, passing, passing_types, gca, possession
- Team player list: `/squads/{fbrefId}/2025-2026/`
- Player bio + stats: `/players/{playerId}/`

### Football-Data.org (Metadata)
- Team metadata: `/v4/teams/{teamId}` → short name, logo, coach
- Rate limit: 10 req/min (using 7s delay)

## 🎯 SUCCESS CRITERIA

### Database Records Created:
- ✅ 1 Season (2025/2026)
- ✅ 20 Teams (Premier League only)
- ✅ 20 Managers (linked to teams)
- ✅ 20 Tactics (linked to teams & managers)
- ✅ ~500-550 Players (all squads)
- ✅ ~500-550 Profiles (with advanced stats)

### Data Quality:
- ✅ All tactical sliders between 0-1 (properly normalized)
- ✅ `restDefenseRisk` is data-driven (not hardcoded 0.5)
- ✅ All formations are accurate from match data
- ✅ All players have both totals + per90 stats
- ✅ Advanced stats include: shooting, passing, defense, possession, GCA
- ✅ All relationships linked: team→tactic, team→manager, profile→player→team→season

### Validation Checks:
1. No teams with 0 sliders (only Premier League teams processed)
2. No hardcoded slider values (except fallback defaults)
3. All profiles have minutes > 0 (filtered during scrape)
4. Player stats match current team (team name validation in scraper)
5. All 20 teams have complete tactical data

## ⏱️ ESTIMATED RUNTIME
- **Total: 2-3 hours**
- Per team: ~6-8 minutes
  - Formation scrape: 7s
  - 6 tactical stat pages: 42s
  - Team page scrape: 7s
  - ~25 players × 7s each: ~175s (3 min)
  - API calls: ~21s

## 🔧 RATE LIMITING
- FBRef: 7 seconds between requests
- Football-Data: 7 seconds between requests (well under 10 req/min limit)

## 📝 NOTES
- No relegated teams processed (Leicester, Ipswich, Southampton excluded)
- All positions from FBRef (generic if not available: "MF")
- Missing per90 stats calculated as: `(total / minutes) * 90`
- Players without 2025-2026 data are skipped
