# Clean Slate Status - Database Wiped ✅

**Date:** October 14, 2025  
**Action:** Complete database wipe executed successfully  
**Season Focus:** 2025/2026 ONLY

---

## ✅ Deletion Complete

### Data Deleted:
- ✅ **1,263 profiles** (577 from 2024/25 + 686 from 2025/26)
- ✅ **688 players**
- ✅ **23 teams**
- ✅ **21 tactics**
- ✅ **1 canvas**
- ✅ **1 season** (2024/2025 removed)

### Data Preserved:
- ✅ **2025/2026 season record** (empty, ready for import)
- ✅ **All code and logic** (fit calculations, formation analysis, team styles)
- ✅ **Database schema** (no changes needed)

### Current Database State:
```json
{
  "profiles": 0,
  "players": 0,
  "teams": 0,
  "tactics": 0,
  "canvases": 0,
  "seasons": 1  // ← 2025/2026 only
}
```

---

## 🛠️ Infrastructure Created

### 1. Cleanup Script
**File:** `convex/admin/cleanSlate.ts`

**Functions:**
- `deleteAll` - Delete all data (with safety confirmation)
- `deleteSeasonProfiles` - Delete profiles for specific season
- `ensure2025Season` - Create 2025/26 season if missing
- `getStats` - Get current database statistics

**Usage:**
```bash
# Preview deletion
npx convex run admin/cleanSlate:deleteAll '{"dryRun": true}'

# Execute deletion
npx convex run admin/cleanSlate:deleteAll '{"dryRun": false, "confirm": "DELETE_ALL_DATA"}'

# Check stats
npx convex run admin/cleanSlate:getStats
```

### 2. Team Name Normalization
**File:** `convex/imports/teamNameMap.ts`

**Features:**
- ✅ FBRef → Canonical mapping (20 teams)
- ✅ Football-data.org → Canonical mapping
- ✅ Bidirectional team name resolution
- ✅ Team variation lookup
- ✅ Validation functions

**Example:**
```typescript
normalizeFBRefTeam("Manchester Utd")     → "Manchester United FC"
normalizeFBRefTeam("Spurs")              → "Tottenham Hotspur FC"
normalizeFootballDataTeam("Arsenal FC")  → "Arsenal FC"
```

### 3. Player Name Matcher
**File:** `convex/imports/playerNameMatcher.ts`

**Features:**
- ✅ 6-level matching algorithm
- ✅ Team-validated matching (only matches within same team)
- ✅ Levenshtein distance for fuzzy matching
- ✅ Confidence scoring (0-1)
- ✅ Batch matching support
- ✅ Match statistics reporting

**Matching Levels:**
1. **Exact:** "Bruno Fernandes" = "Bruno Fernandes" (confidence: 1.0)
2. **Normalized:** Handles accents, case, spacing (confidence: 0.95)
3. **Substring:** "Cunha" ↔ "Matheus Cunha" (confidence: 0.85)
4. **Last Name:** For single-name players (confidence: 0.75)
5. **Fuzzy:** Levenshtein distance ≤3 (confidence: 0.65)
6. **No match:** Skip enrichment (confidence: 0.0)

---

## 📋 Next Steps

### Phase 1: Build Clean Import Script ⏳

**File to create:** `scripts/import-clean-slate.ts`

**Import flow:**
1. **Import teams from football-data.org**
   - Fetch all Premier League teams
   - Get team images (crest URLs)
   - Create team records with normalized names

2. **Parse FBRef data**
   - Load all CSV files (standard, shooting, passing, etc.)
   - Load per90.json
   - Match players across files

3. **Fetch football-data.org squads**
   - For each team, get squad data (rate limited)
   - Extract player metadata (positions, foot, images)

4. **Match and import players**
   - For each FBRef player:
     - Match to football-data.org player
     - Create player record (FBRef data + football-data enrichment)
     - Create profile with complete stats

5. **Calculate per90 stats**
   - Use FBRef per90 when available
   - Calculate from totals for others

6. **Generate team tactics**
   - Run formation frequency analysis
   - Calculate team style sliders
   - Create tactic records

7. **Validate**
   - Test fit calculations
   - Verify data completeness
   - Check Manchester United lineup

### Phase 2: Test Import Script ⏳
- Dry-run mode
- Validate with 1-2 teams first
- Check fit calculations work

### Phase 3: Full Import ⏳
- Import all 20 Premier League teams
- Import all 366 players
- Generate all tactics

### Phase 4: Weekly Update Script ⏳
- Create incremental update script
- Set up for cron job
- Test update flow

---

## 🎯 Success Criteria

### Must Pass All:
1. ✅ All Manchester United players have complete data + realistic fit scores
2. ✅ All 366 Premier League players imported
3. ✅ All validation checks pass
4. ✅ System calculates team fits without errors
5. ✅ Team images from football-data.org
6. ✅ Player images (or placeholders) available
7. ✅ Name matching >75% success rate
8. ✅ Only 2025/26 data in database

---

## 📊 Current Status

| Task | Status |
|------|--------|
| Database cleanup | ✅ Complete |
| Team name normalization | ✅ Complete |
| Player name matching | ✅ Complete |
| Clean import script | ⏳ In Progress |
| Validation suite | ⏳ Pending |
| Full import execution | ⏳ Pending |
| Weekly update script | ⏳ Pending |

---

## 🚨 Critical Reminders

1. **SEASON: 2025/2026 ONLY** - It's October 2025
2. **IMAGES REQUIRED** - Teams and players must have images
3. **RATE LIMITS** - Football-data.org: 10 req/min
4. **NAME NORMALIZATION** - Critical for matching
5. **WEEKLY UPDATES** - Must be repeatable without breaking

---

## Ready to Build Import Script? 🚀

Database is clean. Foundation is built. Let's create the import script!

