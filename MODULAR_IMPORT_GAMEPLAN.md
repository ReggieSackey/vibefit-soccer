# 🎯 MODULAR IMPORT GAMEPLAN - 2025/2026 Season

**Date**: October 16, 2025  
**Status**: Ready for Implementation  
**Goal**: Break mega-enrichment into 6 separate, independently runnable scripts

---

## 📊 **DEPENDENCY GRAPH**

```
1. SEASONS
   ↓
2. TEAMS ──→ 3. MANAGERS
   ↓            ↓
   ↓         (assigns managers to teams)
   ↓
4. TACTICS (needs teams + seasons)
   ↓
5. PLAYERS (needs teams + seasons)
   ↓
6. PROFILES (needs players)
```

---

## 🔧 **FIXES TO IMPLEMENT**

### **Critical Fixes** (Must fix before ANY import):
1. ❌ **Line 676**: `passes_progressive` → `progressive_passes`
2. ❌ **Add per90 calculation block** after all player stat scraping

### **Architecture Fixes** (Already in V2):
- ✅ Team name variants mapping (Wolves, etc.)
- ✅ Per-competition tactical scraping
- ✅ Statistical inference engine
- ✅ Weighted composite calculator

---

## 📦 **SCRIPT BREAKDOWN**

### **Script 1: `import-1-seasons.ts`**
**Purpose**: Create the 2025/2026 Premier League season  
**Dependencies**: None  
**Output**: 1 season record  
**Runtime**: < 5 seconds  

**What it does**:
- Creates season: "2025/2026" for "Premier League"
- Returns season ID for use by other scripts

**Validation**:
```bash
# Check season exists
convex query seasons.getBySeason --seasonName "2025/2026" --leagueName "Premier League"
```

---

### **Script 2: `import-2-teams.ts`**
**Purpose**: Import all 20 Premier League teams with metadata  
**Dependencies**: Seasons (script 1)  
**Output**: 20 team records  
**Runtime**: ~5 minutes (rate limited, enriches with football-data.org)  

**What it does**:
1. Scrapes FBRef Premier League table (2025-26)
2. For each team:
   - Gets team name, FBRef ID
   - Enriches with football-data.org (crest image, external IDs)
   - Creates team record with `seasonId` from script 1
3. Handles team name variants (Wolves, Nott'ham Forest, etc.)

**Rate Limiting**:
- FBRef: 5 seconds between requests
- football-data.org: 6 seconds (10 req/min limit)

**Validation**:
```bash
# Check all 20 teams imported
convex query teams.list
# Should show 20 teams with crest URLs
```

**Can re-run**: ✅ Yes (idempotent - checks if team exists first)

---

### **Script 3: `import-3-managers.ts`**
**Purpose**: Import managers and assign to teams  
**Dependencies**: Teams (script 2)  
**Output**: 20 manager records + assignments  
**Runtime**: ~3 minutes  

**What it does**:
1. For each team from script 2:
   - Scrapes team page on FBRef
   - Extracts manager name
   - Creates manager record
   - Links manager to team

**Rate Limiting**:
- FBRef: 5 seconds between requests (20 teams × 5s = 100s)

**Validation**:
```bash
# Check all teams have managers
convex query teams.list
# Each team should have managerId populated
```

**Can re-run**: ✅ Yes (updates existing managers if already created)

---

### **Script 4: `import-4-tactics.ts`** 🔥 **MOST COMPLEX**
**Purpose**: Calculate team tactical profiles with competition-based inference  
**Dependencies**: Teams + Seasons (scripts 1 & 2)  
**Output**: 20 tactical profiles (one per team)  
**Runtime**: ~15-20 minutes  

**What it does**:
1. For each team:
   - Scrapes **Premier League** stats (shooting, passing, defense, possession, gca)
   - Scrapes **FA Cup** stats
   - Scrapes **EFL Cup** stats  
   - Scrapes **Europa League** stats (if applicable)
   - Scrapes **Champions League** stats (if applicable)

2. **Inference Engine**:
   - Identifies incomplete stats per competition
   - Calculates inference ratios from complete competitions
   - Infers missing advanced stats using ratios
   - Creates weighted composite (PL: 70%, Europe: 20%, Cups: 10%)

3. **Slider Calculation**:
   - Normalizes composite stats to 0-1 scale
   - Stores raw data in `sliders._meta` for debugging

**Rate Limiting**:
- 5 seconds between requests
- ~5 competitions × 6 stat tables = 30 requests per team
- 30 × 5s = 150s per team
- 20 teams × 150s = 3000s = ~50 minutes (worst case)
- **Optimizations**: Skip competitions with no data, cache results

**Validation**:
```bash
# Check all teams have tactics with non-zero xG
node scripts/validate-tactics.ts
# Should show all 20 teams with xG > 0
```

**Can re-run**: ✅ Yes (recalculates from fresh scrapes)

---

### **Script 5: `import-5-players.ts`**
**Purpose**: Create player records (no stats yet, just metadata)  
**Dependencies**: Teams + Seasons (scripts 1 & 2)  
**Output**: ~500 player records  
**Runtime**: ~10 minutes  

**What it does**:
1. Scrapes FBRef player list for each team
2. For each player:
   - Creates player record with:
     - Name, position, age, nationality
     - FBRef ID
     - Team ID (from script 2)
   - **NO STATS YET** (that's script 6)

3. Enriches with football-data.org:
   - Favored foot
   - Player image URL
   - Uses team + fuzzy name matching

**Rate Limiting**:
- FBRef: 5 seconds × 20 teams = 100s for squad lists
- football-data.org: 6 seconds × ~500 players = 3000s = ~50 minutes
- **Optimization**: Batch football-data requests, skip if no match

**Validation**:
```bash
# Check player count
convex query players.list
# Should show ~500 players across 20 teams
```

**Can re-run**: ✅ Yes (skips existing players, adds new ones)

---

### **Script 6: `import-6-profiles.ts`** 🔥 **LARGEST**
**Purpose**: Scrape and calculate detailed player statistics  
**Dependencies**: Players (script 5)  
**Output**: ~500 player profile records  
**Runtime**: ~45-60 minutes  

**What it does**:
1. For each player from script 5:
   - Scrapes their individual player page
   - Extracts stats from all 6 tables:
     - Standard (goals, assists, xG)
     - Shooting (shots, accuracy)
     - Passing (passes, key passes)
     - Defense (tackles, interceptions)
     - Possession (touches, dribbles)
     - GCA (shot/goal creating actions)
   
2. **CRITICAL FIXES APPLIED**:
   - ✅ Uses `progressive_passes` (not `passes_progressive`)
   - ✅ Calculates missing per90 stats from totals
   
3. **Per90 Calculation Block**:
   ```typescript
   const mins90 = stats.totals.minutes / 90;
   if (mins90 > 0) {
     // Calculate per90 for stats FBRef doesn't provide
     stats.per90.passes = stats.totals.passes / mins90;
     stats.per90.progressivePasses = stats.totals.progressivePasses / mins90;
     stats.per90.tackles = stats.totals.tackles / mins90;
     stats.per90.interceptions = stats.totals.interceptions / mins90;
     stats.per90.touches = stats.totals.touches / mins90;
     stats.per90.dribbles = stats.totals.dribbles / mins90;
   }
   ```

4. Creates player profile with:
   - All totals and per90 stats
   - Player ID (from script 5)
   - Season ID (from script 1)

**Rate Limiting**:
- 5 seconds × ~500 players = 2500s = ~42 minutes

**Validation**:
```bash
# Check profiles exist with non-zero stats
node scripts/validate-profiles.ts
# Should show players with realistic stats, per90 > 0
```

**Can re-run**: ✅ Yes (recalculates stats for all players)

---

## 🔄 **EXECUTION ORDER**

### **Full Clean Import** (Starting from scratch):
```bash
# Step 1: Seasons (~5 seconds)
npx tsx scripts/import-1-seasons.ts

# Step 2: Teams (~5 minutes)
npx tsx scripts/import-2-teams.ts

# Step 3: Managers (~3 minutes)
npx tsx scripts/import-3-managers.ts

# Step 4: Tactics (~20 minutes)
npx tsx scripts/import-4-tactics.ts

# Step 5: Players (~10 minutes, could be longer with enrichment)
npx tsx scripts/import-5-players.ts

# Step 6: Profiles (~45 minutes)
npx tsx scripts/import-6-profiles.ts

# TOTAL: ~83 minutes (~1.5 hours)
```

---

## 🎯 **ADVANTAGES OF MODULAR APPROACH**

### **1. Isolated Failures**
- If script 6 fails at player 300, you don't lose teams/managers/tactics
- Re-run only the failed script

### **2. Incremental Validation**
- Test each layer before proceeding
- Catch errors early (e.g., team name mismatch in script 2)

### **3. Faster Debugging**
- Script 2 takes 5 mins to test team imports
- vs. 90 mins for full mega-script

### **4. Partial Updates**
- Update only tactics without re-scraping players
- Update only profiles after fixing per90 calculation

### **5. Rate Limit Management**
- Can pause between scripts
- Can run scripts on different days if needed

### **6. Parallel Potential** (Future)
- Could run script 3 (managers) in parallel with script 4 (tactics)
- Both only depend on teams

---

## 📝 **SHARED UTILITIES**

All scripts will import from a shared utilities file:

### **File: `scripts/import-utils.ts`**
```typescript
// Shared constants
export const TEAM_NAME_VARIANTS = { ... };
export const COMPETITIONS = { ... };
export const RATE_LIMITS = {
  fbref: 5000,
  footballData: 6000,
};

// Shared functions
export async function delay(ms: number) { ... }
export async function scrapeWithRetry(url: string, retries = 3) { ... }
export function normalizeTeamName(name: string): string { ... }
export function matchPlayerByTeamAndName(...) { ... }
```

This ensures:
- ✅ Consistent team name handling across all scripts
- ✅ Consistent rate limiting
- ✅ DRY (Don't Repeat Yourself) principle

---

## ✅ **VALIDATION SCRIPTS**

Create 6 validation scripts (one per import script):

1. **`validate-1-seasons.ts`**: Check season exists
2. **`validate-2-teams.ts`**: Check 20 teams, all have crests
3. **`validate-3-managers.ts`**: Check all teams have managers
4. **`validate-4-tactics.ts`**: Check xG > 0, all sliders 0-1
5. **`validate-5-players.ts`**: Check ~500 players, correct teams
6. **`validate-6-profiles.ts`**: Check per90 > 0, totals realistic

Run after each import step to ensure data quality.

---

## 🚨 **DRY-RUN MODE**

Each script should support `--dry-run` flag:
```bash
npx tsx scripts/import-4-tactics.ts --dry-run
```

Shows what WOULD be imported without actually writing to database.

---

## 📊 **PROGRESS TRACKING**

Each script logs to its own file:
```
logs/import-1-seasons.log
logs/import-2-teams.log
logs/import-3-managers.log
logs/import-4-tactics.log
logs/import-5-players.log
logs/import-6-profiles.log
```

Summary at end of each script:
```
✅ Import Complete!
   - Processed: 20 teams
   - Created: 18 new teams
   - Updated: 2 existing teams
   - Failed: 0 teams
   - Runtime: 4m 32s
```

---

## 🔧 **IMPLEMENTATION PLAN**

### **Phase 1: Setup** (10 minutes)
1. Create `scripts/import-utils.ts` with shared code
2. Apply fixes to V2 script (progressive_passes, per90 calc)
3. Create logs/ directory

### **Phase 2: Extract Scripts** (30 minutes)
1. Create script 1 (seasons) - simplest
2. Create script 2 (teams) - extract from V2
3. Create script 3 (managers) - extract from V2
4. Create script 4 (tactics) - extract from V2 (largest)
5. Create script 5 (players) - extract from V2
6. Create script 6 (profiles) - extract from V2 + fixes

### **Phase 3: Validation** (20 minutes)
1. Create 6 validation scripts
2. Add --dry-run support to each import script

### **Phase 4: Testing** (30 minutes)
1. Test each script individually with dry-run
2. Test full sequence on single team (Arsenal)
3. Fix any issues

### **Phase 5: Full Import** (~90 minutes)
1. Run all 6 scripts in sequence
2. Validate at each step
3. Verify final results match success criteria

---

## 🎯 **SUCCESS CRITERIA** (From Memory 9924792)

After running all 6 scripts:

1. ✅ **All Manchester United players have complete data and realistic fit scores**
2. ✅ **All Premier League players (~500) have data imported**
3. ✅ **All validation checks pass** (data completeness, fit calculations, mappings)
4. ✅ **System can calculate team fits for any lineup without errors**

---

## 📋 **NEXT STEPS**

**Option A: Full Manual Approach** (Total: ~90 mins implementation + 90 mins runtime)
- I implement all 6 scripts
- You review each one
- We run them in sequence

**Option B: Incremental Approach** (Test as we go)
- I implement scripts 1-3 first (seasons, teams, managers)
- We run and validate those (~8 minutes)
- Then implement scripts 4-6 (tactics, players, profiles)
- We run and validate those (~75 minutes)

**Option C: Tactical First** (Validate architecture)
- I implement scripts 1-4 (up to tactics)
- We verify the new competition-based inference works
- Then implement scripts 5-6 (players)

---

## 🚀 **MY RECOMMENDATION: OPTION B**

**Why**: 
1. Get early wins (seasons/teams/managers are simple and fast)
2. Validate team imports before spending time on complex tactical scraping
3. Can catch team name issues immediately
4. Psychological momentum (see progress quickly)

**Your call!** Which approach do you prefer?


