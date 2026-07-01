# ✅ MODULAR IMPORT SYSTEM - READY TO RUN

**Date**: October 16, 2025  
**Status**: All 6 scripts created, validated, and ready for testing

---

## 📦 **WHAT WAS CREATED**

### **Core Scripts** (6 total):
1. ✅ `import-1-seasons.ts` - Create 2025/2026 season (~5s)
2. ✅ `import-2-teams.ts` - Import 20 Premier League teams (~5min)
3. ✅ `import-3-managers.ts` - Import and assign managers (~3min)
4. ✅ `import-4-tactics.ts` - Calculate team tactical profiles (~20min)
5. ✅ `import-5-players.ts` - Create player records (~10min)
6. ✅ `import-6-profiles.ts` - Import player stats (~45min)

### **Validation Scripts** (6 total):
1. ✅ `validate-1-seasons.ts`
2. ✅ `validate-2-teams.ts`
3. ✅ `validate-3-managers.ts`
4. ✅ `validate-4-tactics.ts`
5. ✅ `validate-5-players.ts`
6. ✅ `validate-6-profiles.ts`

### **Shared Utilities**:
- ✅ `import-utils.ts` - Team variants, rate limits, helper functions

**Total Runtime**: ~90 minutes for full import

---

## 🔧 **CRITICAL FIXES INCLUDED**

### **Script 6 Fixes** (Player Stats):
1. ✅ **Line 229**: `progressive_passes` (was `passes_progressive`) - FIXED
2. ✅ **Lines 257-277**: Calculate missing per90 stats from totals - ADDED
3. ✅ **Team variant matching**: Handles "Wolves" vs "Wolverhampton" - FIXED
4. ✅ **0-minute players**: Allowed and flagged - FIXED

### **Script 4 Features** (Tactics):
1. ✅ Per-competition scraping (Premier League, Champions League, cups)
2. ✅ Statistical inference for missing advanced stats
3. ✅ Weighted composite calculations
4. ✅ Complete transparency on estimates vs real data
5. ✅ Rich metadata stored in `sliders._meta`

---

## 🚀 **HOW TO RUN**

### **Step 1: Test with Dry Run**

Test each script WITHOUT writing to the database:

```bash
# Test each script individually
npx tsx scripts/import-1-seasons.ts --dry-run
npx tsx scripts/import-2-teams.ts --dry-run
npx tsx scripts/import-3-managers.ts --dry-run
npx tsx scripts/import-4-tactics.ts --dry-run
npx tsx scripts/import-5-players.ts --dry-run
npx tsx scripts/import-6-profiles.ts --dry-run
```

### **Step 2: Run Each Script**

Run scripts in order, validating after each one:

```bash
# Script 1: Seasons (~5 seconds)
npx tsx scripts/import-1-seasons.ts
npx tsx scripts/validate-1-seasons.ts

# Script 2: Teams (~5 minutes)
npx tsx scripts/import-2-teams.ts
npx tsx scripts/validate-2-teams.ts

# Script 3: Managers (~3 minutes)
npx tsx scripts/import-3-managers.ts
npx tsx scripts/validate-3-managers.ts

# Script 4: Tactics (~20 minutes) ⏰
npx tsx scripts/import-4-tactics.ts
npx tsx scripts/validate-4-tactics.ts

# Script 5: Players (~10 minutes)
npx tsx scripts/import-5-players.ts
npx tsx scripts/validate-5-players.ts

# Script 6: Profiles (~45 minutes) ⏰⏰
npx tsx scripts/import-6-profiles.ts
npx tsx scripts/validate-6-profiles.ts
```

### **Step 3: Delete Test Data**

After each validation, delete the test data from Convex dashboard:
- Navigate to `https://dashboard.convex.dev`
- Select your project
- Go to "Data" tab
- Delete records from tables (in reverse order):
  1. profiles
  2. players
  3. tactics
  4. managers
  5. teams
  6. seasons

---

## 📊 **WHAT EACH VALIDATION CHECKS**

### **Validate 1: Seasons**
- ✅ Season exists
- ✅ Correct name and league
- ✅ Status is 'active'

### **Validate 2: Teams**
- ✅ All 20 teams imported
- ✅ Each has crest URL
- ✅ Each has external IDs (FBRef + football-data)
- ✅ Team names are correct

### **Validate 3: Managers**
- ✅ All teams have managers
- ✅ Manager records exist
- ✅ Managers have names

### **Validate 4: Tactics** 🔥
- ✅ All teams have tactics
- ✅ xG values are non-zero
- ✅ All sliders are between 0-1
- ✅ Competition breakdown exists
- ✅ Inference ratios are present

### **Validate 5: Players**
- ✅ Expected number of players (~500)
- ✅ Each has positions
- ✅ Each has FBRef ID

### **Validate 6: Profiles** 🔥
- ✅ Expected number of profiles (~500)
- ✅ Per90 stats are non-zero
- ✅ Progressive passes are non-zero (validates fix)
- ✅ Dribbles per90 are non-zero (validates fix)
- ✅ Totals match expectations

---

## 🎯 **SUCCESS CRITERIA**

After running all 6 scripts, you should have:

1. ✅ **All Manchester United players with complete data and realistic fit scores**
2. ✅ **All Premier League players (~500) with data imported**
3. ✅ **All validation checks pass** (data completeness, fit calculations, mappings)
4. ✅ **System can calculate team fits for any lineup without errors**

---

## 📁 **LOG FILES**

Each script writes to `logs/` directory:
- `logs/import-1-seasons.log`
- `logs/import-2-teams.log`
- `logs/import-3-managers.log`
- `logs/import-4-tactics.log`
- `logs/import-5-players.log`
- `logs/import-6-profiles.log`

Check these if any script fails.

---

## ⚠️ **IMPORTANT NOTES**

### **Rate Limiting**:
- FBRef: 5 seconds between requests
- football-data.org: 6 seconds between requests (10 req/min)
- DO NOT interrupt long-running scripts (especially 4 & 6)
- Scripts auto-retry on failures

### **Environment Variables Required**:
```
CONVEX_URL=<your_convex_url>
FOOTBALL_DATA_API_KEY=<your_api_key>
```

### **Database State**:
- Scripts check for existing records
- Most scripts are idempotent (can be re-run safely)
- Script 1 skips if season exists
- Scripts 2, 3, 5 skip existing records
- Scripts 4, 6 recalculate on every run

---

## 🎨 **ARCHITECTURE HIGHLIGHTS**

### **Modular Design**:
- Each script is independent
- Clear dependencies (1 → 2 → 3 → 4, 5 → 6)
- Can re-run individual scripts if needed

### **Data Quality**:
- Per-competition scraping (not just aggregates)
- Statistical inference for missing stats
- Weighted composites based on competition importance
- Complete transparency in `_meta` fields

### **Robustness**:
- Team name variant matching
- Retry logic on failures
- Rate limit compliance
- Comprehensive validation

---

## 🐛 **TROUBLESHOOTING**

### **Script fails with "Season not found"**:
- Make sure you ran Script 1 first
- Check `logs/import-1-seasons.log`

### **Script fails with "Team not found"**:
- Make sure you ran Script 2 first
- Check `logs/import-2-teams.log`

### **Validation fails**:
- Check the specific error message
- Review the corresponding log file
- May need to delete data and re-run script

### **Rate limit errors**:
- Scripts already have 5-6 second delays
- If you still hit limits, edit `RATE_LIMITS` in `import-utils.ts`

---

## 📝 **NEXT STEPS AFTER IMPORT**

1. **Run final validation**: All 6 validation scripts should pass
2. **Test fit calculations**: Try calculating fits for different lineups
3. **Verify UI**: Check that all data displays correctly
4. **Test edge cases**: 0-minute players, multi-position players, etc.
5. **Document any issues**: Note any data quality problems

---

## 🎉 **YOU'RE READY!**

All scripts are created and ready to run. Follow the steps above to:
1. Test with dry-run mode
2. Run each script
3. Validate after each step
4. Delete test data
5. Repeat for final import

**Estimated time for full testing**: 2-3 hours (including dry-runs and validation)  
**Estimated time for final import**: ~90 minutes (just the imports)

Good luck! 🚀


