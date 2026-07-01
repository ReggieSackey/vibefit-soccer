# Next Steps - Clean Slate Import Ready

**Status:** Foundation Complete, Ready for Import Execution  
**Date:** October 14, 2025  
**Season Focus:** 2025/2026 ONLY

---

## ✅ Completed

### 1. Database Cleanup
- ✅ **All data deleted**: 1,263 profiles, 688 players, 23 teams, 21 tactics, 1 canvas
- ✅ **2024/25 season removed**
- ✅ **2025/26 season preserved** (empty)
- ✅ **Schema intact**: All code and logic preserved

### 2. Infrastructure Built
- ✅ `convex/admin/cleanSlate.ts` - Database cleanup utilities
- ✅ `convex/imports/teamNameMap.ts` - Team name normalization (20 teams)
- ✅ `convex/imports/playerNameMatcher.ts` - 6-level player matching algorithm
- ✅ `scripts/import-clean-slate.ts` - Main import script (draft)
- ✅ `convex/profiles.ts` - Updated to accept teamId in create mutation

### 3. Documentation
- ✅ `CLEAN_IMPORT_IMPLEMENTATION_PLAN.md` - Complete requirements
- ✅ `CRITICAL_IMPORT_REQUIREMENTS.md` - Images & normalization
- ✅ `CLEAN_SLATE_STATUS.md` - Current status
- ✅ `GOALKEEPER_FIT_IMPLEMENTATION.md` - GK fit calculation
- ✅ `GOALKEEPER_TEAM_FIT_INTEGRATION.md` - GK integration

### 4. Requirements Gathered & Logged
- ✅ Season: 2025/26 ONLY
- ✅ Primary source: FBRef for stats
- ✅ Secondary source: Football-data.org for images/foot/positions
- ✅ Coverage: ALL 366 players (even 0 minutes)
- ✅ Name matching: Team-validated fuzzy matching
- ✅ Positions: Specific (LW, RW, CM, CB, etc.) with multi-position support
- ✅ Two scripts: Clean slate + weekly update
- ✅ Validation: Comprehensive with dry-run mode

---

## ⏳ In Progress

### Import Script (`scripts/import-clean-slate.ts`)

**Structure Complete:**
```typescript
1. Ensure 2025/26 season exists ✅
2. Import teams from football-data.org ✅
   - Fetch via API with rate limiting
   - Extract team images (crest URLs)
   - Normalize team names
3. Parse FBRef data files ✅
   - standard.csv, shooting.csv, passing.csv
   - profiles.per90.json
   - formations.json
4. Fetch football-data.org squads ✅
   - Rate limited (10 req/min)
   - All 20 teams
5. Match and import players ⏳
   - FBRef as primary
   - Match to football-data.org
   - Calculate per90 if needed
6. Generate team tactics ⏳
   - Formation frequency analysis
   - Team style sliders
7. Validation ⏳
   - Test fit calculations
   - Verify data completeness
```

**Issues to Fix:**
- ⚠️ Needs real Football-data.org API key
- ⚠️ Tactic generation logic needs to be implemented
- ⚠️ Validation tests need to be added
- ⚠️ Formation role templates need to be integrated

---

## 🔑 Required Before Running

### 1. Football-data.org API Key
You need a real API key from https://www.football-data.org/

**Setup:**
```bash
# Add to .env.local
FOOTBALL_DATA_API_KEY=your_actual_api_key_here
```

### 2. Verify FBRef Data Files
Check that these files exist and are for 2025/26:
```
data/fbref/2025-26/epl/
├── standard.csv
├── shooting.csv
├── passing.csv
├── profiles.per90.json
└── formations.json
```

### 3. Review Team Name Mappings
Verify all 20 Premier League teams are mapped in:
- `convex/imports/teamNameMap.ts`

---

## 🚀 Next Actions

### Option A: Test with Sample Teams
```bash
# Test with 2 teams first
NEXT_PUBLIC_CONVEX_URL=https://ideal-chameleon-943.convex.cloud \
FOOTBALL_DATA_API_KEY=your_key \
npx tsx scripts/import-clean-slate.ts --dry-run --teams=2
```

### Option B: Full Dry Run
```bash
# Preview full import
NEXT_PUBLIC_CONVEX_URL=https://ideal-chameleon-943.convex.cloud \
FOOTBALL_DATA_API_KEY=your_key \
npx tsx scripts/import-clean-slate.ts --dry-run
```

### Option C: Full Import
```bash
# Execute complete import
NEXT_PUBLIC_CONVEX_URL=https://ideal-chameleon-943.convex.cloud \
FOOTBALL_DATA_API_KEY=your_key \
npx tsx scripts/import-clean-slate.ts
```

---

## 📋 Remaining Work

### 1. Complete Import Script
- [ ] Add formation role template generation
- [ ] Implement team style slider calculation
- [ ] Add comprehensive validation suite
- [ ] Add error handling and rollback
- [ ] Test with Manchester United data

### 2. Weekly Update Script  
- [ ] Create `scripts/import-weekly-update.ts`
- [ ] Handle incremental stat updates
- [ ] Skip position/metadata updates
- [ ] Add monitoring and alerting

### 3. Testing & Validation
- [ ] Test name matching accuracy
- [ ] Validate fit calculations work
- [ ] Check image URLs are valid
- [ ] Verify team name normalization
- [ ] Test with real API key

### 4. Documentation
- [ ] Add usage guide for import scripts
- [ ] Document troubleshooting steps
- [ ] Create rollback procedures
- [ ] Add monitoring setup

---

## 🎯 Immediate Next Step

**We need to:**
1. Get your Football-data.org API key
2. Finish the tactic generation logic in import script
3. Test with 1-2 teams first
4. Validate the approach works
5. Then do full import of all 20 teams

**Do you have a Football-data.org API key, or do we need to get one?**

---

## 📊 Expected Import Results

After successful import, you should have:
```
Teams:    20 (with images)
Players:  366 (with positions, foot, images)
Profiles: 366 (with complete stats)
Tactics:  20 (with formations + sliders)
Seasons:  1 (2025/2026 only)

Match Rate: >75% (players matched to football-data.org)
Validation: All checks passing
Fit Calculations: Working for all teams
```

---

## 🚨 Critical Reminders

1. **SEASON: 2025/2026 ONLY** - It's October 2025
2. **IMAGES REQUIRED** - Teams and players must have images
3. **RATE LIMITS** - Football-data.org: 10 req/min  
4. **NAME NORMALIZATION** - Critical for matching
5. **VALIDATION FIRST** - Test before full import

---

**Status:** Ready to execute once API key is confirmed! 🚀

