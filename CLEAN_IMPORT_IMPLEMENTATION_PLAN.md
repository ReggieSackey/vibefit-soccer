# Clean Data Import - Implementation Plan

## Executive Summary

Complete database wipe and fresh import of 2025/26 Premier League season data with proper normalization, validation, and tactical analysis generation.

---

## Requirements Gathered

### 1. Season & Data Sources
- **Focus:** 2025/26 season ONLY
- **Action:** Delete all 2024/25 data
- **Primary source:** FBRef for all statistics
- **Secondary source:** Football-data.org for images and favored foot
- **Future:** Historical data to be layered in later phase

### 2. Database Clean-up
- **Delete ALL data:** Players, profiles, teams, tactics, seasons, canvases
- **Preserve:** All code/logic for formation analysis, team styles, fit calculations
- **Approach:** Complete fresh start with regenerated data

### 3. Player Coverage
- **Import:** ALL 366 players from FBRef standard.csv
- **Per90 stats:** 
  - Use FBRef per90.json when available (72 players)
  - Calculate our own per90 from totals for others
- **Minimum threshold:** None - include all players (even 0 minutes)
- **UI consideration:** Tag low-minutes players in frontend

### 4. Name Matching Strategy
- **Primary names:** FBRef names are canonical
- **Matching logic:**
  1. Normalize team names across both sources
  2. Match by team + fuzzy name matching
  3. Example: "Cunha" matches "Matheus Cunha" if same team
- **No match:** Skip football-data enrichment, keep FBRef data
- **Critical:** Must be repeatable weekly via cron job

### 5. Required Data Fields
- **Import ALL data from FBRef:**
  - Minutes played (can be 0)
  - Per90 stats (calculate if needed)
  - Team assignment
  - Position
  - Age, nationality, birth year
  - Goals, assists, appearances
  - All shooting, passing, defensive stats

### 6. Position Data
- **Required specificity:** LW, RW, CAM, LWB, CM, CB, ST, LB, RB, DM, etc.
- **FBRef limitation:** Only provides generic (DF, MF, FW, GK)
- **Solution:** 
  - Use football-data.org as starting point
  - Support multiple positions per player (e.g., Luke Shaw: LB, LWB, CB, LM)
  - Potentially use AI/ML for scalable position determination
- **Frequency:** Run position analysis at:
  - Initial import
  - After transfer windows
  - NOT on weekly updates

### 7. Import Scripts
**Script 1: Initial Clean Slate Import**
- Delete all existing data
- Import fresh from FBRef + football-data.org
- Calculate formations and team styles
- Full validation and testing

**Script 2: Weekly Update Import**
- Incremental stat updates only
- Run via cron job after matchdays
- Update player stats, recalculate team metrics
- No position changes (unless transfer window)

### 8. Validation & Dry-Run
- **Dry-run mode:** Required for both scripts
- **Validation checks:**
  - Run fit calculations on imported data
  - Verify realistic fit scores
  - Check data completeness
  - Verify team/player mappings
  - Validate statistical calculations
- **Output:** Show preview before committing changes

### 9. Team Formation & Style
- **Include in initial import:**
  - Formation frequency analysis (reuse existing logic)
  - Team stat aggregation → play style calculation
  - Generate tactical profiles for each team

### 10. Success Criteria
**All four required:**
1. ✅ All Manchester United players have complete data + realistic fit scores
2. ✅ All Premier League players have data imported
3. ✅ All validation checks pass
4. ✅ System calculates team fits without errors

---

## Data Architecture

### Source Data Files
```
FBRef (2025/26):
├── standard.csv        → Basic stats, minutes, goals, assists (366 players)
├── shooting.csv        → Shot data, xG
├── passing.csv         → Pass completion, progressive passes
├── profiles.per90.json → Pre-calculated per90 (72 players)
├── defense.csv         → Tackles, interceptions, blocks
├── possession.csv      → Touches, carries, dribbles
├── misc.csv            → Cards, fouls, aerials
└── formations.json     → Team formation data

Football-data.org:
├── Player images
├── Team images
├── Specific positions (LB, CM, ST, etc.)
└── Favored foot
```

### Database Schema

```typescript
// Player
{
  _id: Id<"players">,
  name: string,                    // FBRef canonical name
  dob: string,                     // From FBRef "Born"
  nationality: string,             // From FBRef "Nation"
  positions: string[],             // Multiple positions (from football-data + analysis)
  foot: "L" | "R" | "Both",       // From football-data.org
  image?: string,                  // From football-data.org
  external: Array<{
    source: "fbref" | "football-data.org",
    externalId: string
  }>
}

// Team
{
  _id: Id<"teams">,
  name: string,                    // Normalized name
  league: string,                  // "Premier League"
  season: string,                  // "2025/2026"
  image?: string,                  // From football-data.org
  external: Array<{
    source: string,
    externalId: string
  }>
}

// Profile (per player per season)
{
  _id: Id<"profiles">,
  playerId: Id<"players">,
  seasonId: Id<"seasons">,
  teamId: Id<"teams">,
  metrics: {
    totals: {
      minutes: number,
      appearances: number,
      goals: number,
      assists: number,
      additional: {
        starts: number,
        shots: number,
        shotsOnTarget: number,
        passesCompleted: number,
        passesAttempted: number,
        tackles: number,
        interceptions: number,
        // ... all FBRef counting stats
      }
    },
    per90: {
      // All per90 stats from FBRef or calculated
      goals_per90: number,
      shots_per90: number,
      passes_per90: number,
      // ... 50+ per90 metrics
    },
    zScores?: {
      // Normalized scores for comparison
    }
  }
}

// Tactic (per team per season)
{
  _id: Id<"tactics">,
  teamId: Id<"teams">,
  seasonId: Id<"seasons">,
  name: string,
  formation: string,               // e.g., "4-3-3"
  formationFrequency: number,      // 0-1 (how often used)
  sliders: {
    directness: number,            // Calculated from team stats
    press: number,
    width: number,
    restDefenseRisk: number
  },
  roles: Array<{
    id: string,
    label: string,
    position: string
  }>
}
```

---

## Team Name Normalization

### FBRef → Database Mapping
```typescript
const TEAM_NAME_MAP = {
  "Manchester Utd": "Manchester United FC",
  "Manchester City": "Manchester City FC",
  "Spurs": "Tottenham Hotspur FC",
  "Newcastle Utd": "Newcastle United FC",
  "West Ham": "West Ham United FC",
  "Nott'ham Forest": "Nottingham Forest FC",
  "Wolves": "Wolverhampton Wanderers FC",
  "Brighton": "Brighton & Hove Albion FC",
  "Crystal Palace": "Crystal Palace FC",
  "Bournemouth": "AFC Bournemouth",
  // ... complete mapping
};
```

---

## Per90 Calculation Strategy

### For players WITH FBRef per90 data:
- Use FBRef's pre-calculated per90 stats directly

### For players WITHOUT FBRef per90 data:
```typescript
function calculatePer90(totals: Totals, minutes: number): Per90Stats {
  if (minutes === 0) {
    return {}; // Empty per90 for 0 minutes
  }
  
  const per90Factor = 90 / minutes;
  
  return {
    goals_per90: totals.goals * per90Factor,
    shots_per90: totals.shots * per90Factor,
    passes_per90: totals.passes * per90Factor,
    // ... calculate all metrics
  };
}
```

**Note:** Players with <270 minutes (3 full games) will have high variance

---

## Position Determination Strategy

### Phase 1: Initial Position Assignment
1. **Start with football-data.org position** as primary
2. **Cross-reference with FBRef** generic position for validation
3. **Store as array** to support multiple positions

### Phase 2: Multi-Position Detection (Future/AI-assisted)
```typescript
// Analyze where player has actually played
// Could use formation data, heat maps, or ML model
interface PositionAnalysis {
  primary: string,      // e.g., "LB"
  secondary: string[],  // e.g., ["LWB", "CB", "LM"]
  confidence: number    // 0-1
}
```

### Phase 3: Transfer Window Updates
- Re-run position analysis when squads change
- Update multiple positions if player role has evolved

---

## Import Process Flow

### Script 1: Clean Slate Import

```
1. PRE-IMPORT VALIDATION
   ├── Verify FBRef files exist
   ├── Verify football-data.org connection
   ├── Check file formats and data quality
   └── Generate preview report

2. DATABASE CLEANUP
   ├── Delete all profiles
   ├── Delete all players
   ├── Delete all tactics
   ├── Delete all teams
   ├── Delete 2024/25 season
   └── Keep 2025/26 season record

3. IMPORT TEAMS
   ├── Parse FBRef team names
   ├── Normalize team names
   ├── Create team records
   └── Enrich with football-data.org images

4. IMPORT PLAYERS
   ├── Parse ALL FBRef files (standard, shooting, passing, etc.)
   ├── Match players across files by name + team
   ├── Create player records with FBRef data
   ├── Enrich with football-data.org (positions, foot, images)
   └── Handle name mismatches with fuzzy matching

5. IMPORT PROFILES (Player Stats)
   ├── For each player:
   │   ├── Import counting stats from FBRef
   │   ├── Import per90 from FBRef (if available)
   │   ├── OR calculate per90 from totals
   │   └── Create profile record

6. GENERATE TEAM TACTICS
   ├── Run formation frequency analysis
   ├── Calculate team play style from aggregated stats
   ├── Generate tactical sliders (directness, press, width, risk)
   └── Create tactic records with formations

7. VALIDATION
   ├── Test fit calculations on Manchester United
   ├── Verify all Premier League teams have data
   ├── Check data completeness (no null critical fields)
   ├── Validate fit scores are realistic (0-1 range)
   └── Generate validation report

8. COMMIT OR ROLLBACK
   ├── If validation passes → Commit to database
   └── If validation fails → Rollback and report errors
```

### Script 2: Weekly Update Import

```
1. FETCH LATEST FBREF DATA
   ├── Download updated FBRef files
   └── Verify data freshness (matchday check)

2. UPDATE PLAYER STATS
   ├── For each existing player:
   │   ├── Update counting stats (goals, assists, minutes)
   │   ├── Update per90 stats (recalculate or use FBRef)
   │   └── Preserve player metadata (no position changes)

3. UPDATE TEAM TACTICS
   ├── Recalculate formation frequencies
   ├── Update play style sliders based on new stats
   └── Update tactic records

4. VALIDATION
   ├── Quick fit calculation tests
   ├── Check for data anomalies
   └── Verify no regressions

5. COMMIT
   └── Update database records
```

---

## Name Matching Algorithm

```typescript
interface NameMatchResult {
  matched: boolean;
  confidence: number; // 0-1
  footballDataPlayer?: Player;
}

function matchPlayerNames(
  fbrefName: string,
  fbrefTeam: string,
  footballDataPlayers: Player[]
): NameMatchResult {
  
  // 1. Exact match (highest confidence)
  const exactMatch = footballDataPlayers.find(p => 
    p.name === fbrefName && 
    normalizeTeam(p.team) === normalizeTeam(fbrefTeam)
  );
  if (exactMatch) {
    return { matched: true, confidence: 1.0, footballDataPlayer: exactMatch };
  }
  
  // 2. Same team + substring match
  const sameTeamPlayers = footballDataPlayers.filter(p =>
    normalizeTeam(p.team) === normalizeTeam(fbrefTeam)
  );
  
  for (const player of sameTeamPlayers) {
    // "Cunha" matches "Matheus Cunha"
    if (player.name.includes(fbrefName) || fbrefName.includes(player.name)) {
      return { matched: true, confidence: 0.8, footballDataPlayer: player };
    }
  }
  
  // 3. Fuzzy match (Levenshtein distance)
  const fuzzyMatches = sameTeamPlayers
    .map(p => ({
      player: p,
      distance: levenshteinDistance(p.name, fbrefName)
    }))
    .filter(m => m.distance < 3) // Max 2 character difference
    .sort((a, b) => a.distance - b.distance);
    
  if (fuzzyMatches.length > 0) {
    return { 
      matched: true, 
      confidence: 0.6, 
      footballDataPlayer: fuzzyMatches[0].player 
    };
  }
  
  // 4. No match
  return { matched: false, confidence: 0 };
}
```

---

## Validation Checks

### Data Completeness
```typescript
interface ValidationReport {
  totalPlayers: number;
  playersWithMinutes: number;
  playersWithPer90: number;
  playersWithImages: number;
  teamsComplete: number;
  tacticsGenerated: number;
  errors: ValidationError[];
}

const VALIDATION_CHECKS = [
  {
    name: "All teams have data",
    test: () => teams.length === 20 // Premier League
  },
  {
    name: "All players have team assignment",
    test: () => players.every(p => p.teamId !== null)
  },
  {
    name: "All players have positions",
    test: () => players.every(p => p.positions.length > 0)
  },
  {
    name: "Players with minutes have per90 data",
    test: () => profiles
      .filter(p => p.metrics.totals.minutes > 0)
      .every(p => Object.keys(p.metrics.per90).length > 0)
  },
  {
    name: "Manchester United has complete data",
    test: () => {
      const manUtdPlayers = getTeamPlayers("Manchester United FC");
      return manUtdPlayers.length >= 20 && // Squad size
             manUtdPlayers.every(p => hasCompleteData(p));
    }
  },
  {
    name: "Fit calculations work",
    test: () => {
      const testLineup = createTestLineup("Manchester United FC");
      const fit = calculateFit(testLineup);
      return fit.teamScore >= 0 && fit.teamScore <= 1;
    }
  }
];
```

### Fit Score Validation
```typescript
// Test with known good lineups
const VALIDATION_LINEUPS = [
  {
    team: "Manchester United FC",
    formation: "3-4-3",
    expectedFit: { min: 0.4, max: 0.8 } // Realistic range
  },
  {
    team: "Manchester City FC",
    formation: "4-3-3",
    expectedFit: { min: 0.5, max: 0.9 }
  }
];

function validateFitScores(): boolean {
  for (const test of VALIDATION_LINEUPS) {
    const lineup = getBestLineup(test.team, test.formation);
    const fit = calculateFit(lineup);
    
    if (fit.teamScore < test.expectedFit.min || 
        fit.teamScore > test.expectedFit.max) {
      console.error(`Unrealistic fit for ${test.team}: ${fit.teamScore}`);
      return false;
    }
  }
  return true;
}
```

---

## Error Handling

### Import Errors
```typescript
class ImportError extends Error {
  constructor(
    message: string,
    public context: {
      player?: string;
      team?: string;
      file?: string;
      line?: number;
    }
  ) {
    super(message);
  }
}

// Recoverable errors - log and continue
const WARN_ERRORS = [
  "player_image_not_found",
  "team_image_not_found",
  "fuzzy_match_low_confidence"
];

// Fatal errors - stop import
const FATAL_ERRORS = [
  "missing_required_field",
  "invalid_data_format",
  "database_connection_failed"
];
```

### Rollback Strategy
```typescript
// Transaction-like behavior for Convex
async function runImportWithRollback(importFn: () => Promise<void>) {
  // Create backup of critical IDs
  const backup = {
    playerIds: await getAllPlayerIds(),
    teamIds: await getAllTeamIds(),
    profileIds: await getAllProfileIds()
  };
  
  try {
    await importFn();
    
    // Validate
    const validation = await runValidation();
    
    if (!validation.passed) {
      throw new Error("Validation failed");
    }
    
    console.log("✅ Import successful");
  } catch (error) {
    console.error("❌ Import failed, rolling back...");
    
    // Delete any new records
    await deleteRecordsNotInBackup(backup);
    
    throw error;
  }
}
```

---

## CLI Interface

### Initial Import Script
```bash
# Dry run (preview only)
npm run import:clean --dry-run

# Full import with prompts
npm run import:clean

# Force import (skip confirmations)
npm run import:clean --force

# Import specific teams only
npm run import:clean --teams="Manchester United,Liverpool"
```

### Weekly Update Script
```bash
# Dry run
npm run import:update --dry-run

# Run update
npm run import:update

# Cron job format (runs every Sunday at 2 AM)
0 2 * * 0 cd /path/to/project && npm run import:update
```

---

## Success Metrics & Reporting

### Post-Import Report
```typescript
interface ImportReport {
  timestamp: Date;
  duration: number; // seconds
  
  imported: {
    teams: number;
    players: number;
    profiles: number;
    tactics: number;
  };
  
  enrichment: {
    playersWithImages: number;
    playersWithFoot: number;
    matchConfidence: {
      exact: number;
      fuzzy: number;
      failed: number;
    };
  };
  
  validation: {
    passed: boolean;
    checks: ValidationCheck[];
  };
  
  sampleFits: {
    team: string;
    formation: string;
    fit: number;
  }[];
}
```

### Example Output
```
🎉 Import Complete!
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📊 Import Summary:
  Teams:    20 ✅
  Players:  366 ✅
  Profiles: 366 ✅
  Tactics:  20 ✅

🔗 Enrichment:
  Images:   310/366 (85%)
  Foot:     340/366 (93%)
  Matches:  
    Exact:  280 (76%)
    Fuzzy:  60 (16%)
    Failed: 26 (7%)

✅ Validation: PASSED (12/12 checks)

📈 Sample Fit Scores:
  Manchester United (3-4-3): 68%
  Manchester City (4-3-3):   78%
  Liverpool (4-3-3):         74%

⏱  Duration: 3m 42s
```

---

## Implementation Priority

### Phase 1: Foundation (Week 1)
- [ ] Team name normalization map
- [ ] Name matching algorithm
- [ ] Per90 calculation logic
- [ ] Database cleanup script

### Phase 2: Import Core (Week 2)
- [ ] Clean slate import script
- [ ] FBRef parsing (all files)
- [ ] Football-data.org enrichment
- [ ] Profile generation

### Phase 3: Tactical Generation (Week 3)
- [ ] Formation frequency analysis
- [ ] Team style calculation
- [ ] Tactical slider generation
- [ ] Tactic record creation

### Phase 4: Validation (Week 4)
- [ ] Validation suite
- [ ] Fit calculation tests
- [ ] Error handling
- [ ] Rollback mechanism

### Phase 5: Weekly Updates (Week 5)
- [ ] Incremental update script
- [ ] Cron job setup
- [ ] Monitoring & alerts
- [ ] Documentation

---

## Risk Mitigation

### Known Risks
1. **Name mismatches** → Fuzzy matching + manual fallback map
2. **Missing per90 data** → Calculate from totals
3. **Generic positions** → Use football-data + future AI enhancement
4. **Data quality issues** → Comprehensive validation
5. **Import failures** → Rollback mechanism

### Monitoring
- Track import success rate
- Alert on validation failures
- Monitor fit score distributions
- Log all name match confidence levels

---

## Next Steps

1. **Review this plan** - Ensure all requirements captured
2. **Prioritize features** - What must be in v1?
3. **Create implementation tickets** - Break down into tasks
4. **Build scripts** - Start with clean slate import
5. **Test with Manchester United** - Validate before full import
6. **Full import** - All 20 Premier League teams
7. **Weekly updates** - Set up cron job

---

## Questions Still Open

1. **Position AI/ML:** Specific approach for multi-position determination?
2. **Football-data.org API:** Do we have API access or scraping?
3. **Formation data:** Is FBRef formations.json sufficient or need another source?
4. **Transfer windows:** How to handle mid-season transfers?

---

**Ready to proceed with implementation?**

