# FBRef Data Import Guide

## 📊 Overview

We have 500+ players with per90 stats from FBRef ready to import into Convex. The importer is built with 3 modes for safety.

---

## 🚀 How to Run the Import

### Step 1: Push Functions to Convex

In one terminal, start Convex dev (leave it running):
```bash
npx convex dev
```

Wait for it to say "Convex functions ready!"

### Step 2: Run Dry-Run (Preview)

In another terminal, run the dry-run to see what will be imported:
```bash
npx convex run imports/fbref:importPer90Stats '{"mode":"dry-run"}'
```

**Expected output:**
```
🔄 FBRef Import - Mode: DRY-RUN
📅 Season: 2024/2025

✅ Loaded 500+ players from FBRef

📊 Found season: Premier League 2024/2025

====================================
📊 MATCHING RESULTS
====================================
✅ Exact matches: XXX
⚠️  Fuzzy matches: XXX
❌ No matches: XXX
====================================

Sample exact matches (first 5):
  ✅ Mohamed Salah (Liverpool) → Mohamed Salah (Liverpool FC)
  ✅ Erling Haaland (Manchester City) → Erling Haaland (Manchester City FC)
  ...

🔍 DRY RUN - No changes made to database
```

### Step 3: Review Results

Check the dry-run output for:
- ✅ **Exact matches**: These will be imported safely
- ⚠️  **Fuzzy matches**: Check if names are correct
- ❌ **No matches**: Players not in database (expected for some)

### Step 4: Run Safe Import

If the dry-run looks good, run the safe import:
```bash
npx convex run imports/fbref:importPer90Stats '{"mode":"safe"}'
```

This will:
- Import **exact matches only**
- **Preserve** all existing data (totals, vibe, etc.)
- **Add** per90 stats to `profiles.metrics.per90`
- **Merge** with any existing per90 data

**Expected output:**
```
🚀 Importing XXX players...

  Progress: 50/XXX...
  Progress: 100/XXX...
  ...

====================================
✅ IMPORT COMPLETE
====================================
Imported: XXX
Failed: 0
Skipped: XXX
```

### Step 5: Verify Import

Check a few players in the database:

**Convex Dashboard:**
1. Go to https://dashboard.convex.dev
2. Navigate to Data → profiles
3. Pick a player (e.g., search for Salah)
4. Check `metrics.per90` field - should have:
   - `prog_passes_per90`
   - `tackles_per90`
   - `key_passes_per90`
   - etc.

**Or via query:**
```bash
npx convex run profiles:getByPlayerSeason '{"playerId":"<id>","seasonId":"<id>"}'
```

---

## 🎯 Import Modes

### Mode 1: `dry-run` (Recommended First)
```bash
{"mode":"dry-run"}
```
- Preview what will be imported
- No changes to database
- Shows matching results

### Mode 2: `safe` (Recommended for actual import)
```bash
{"mode":"safe"}
```
- Imports **exact matches only**
- Merges per90 data into existing profiles
- Preserves all existing data
- Default if mode not specified

### Mode 3: `force` (Use with caution)
```bash
{"mode":"force"}
```
- Imports exact **and** fuzzy matches
- Replaces `metrics.per90` completely
- Preserves `metrics.totals` and other fields
- Use only if you want to refresh all per90 data

---

## ⚠️ What Gets Preserved

### ✅ Always Kept:
```typescript
{
  playerId: "...",
  seasonId: "...",
  teamId: "...",
  metrics: {
    totals: {
      minutes: 2500,      // ✅ KEPT
      appearances: 30,    // ✅ KEPT
      goals: 12,         // ✅ KEPT
      assists: 8         // ✅ KEPT
    },
    zScores: {...}       // ✅ KEPT
  },
  vibe: {...}           // ✅ KEPT
}
```

### ⭐ Added/Updated:
```typescript
{
  metrics: {
    per90: {             // ⭐ ADDED or MERGED
      prog_passes_per90: 4.2,
      tackles_per90: 2.1,
      // ... all FBRef stats
    }
  }
}
```

---

## 🔍 Troubleshooting

### Issue: "Season 2024/2025 not found"

**Solution:** Check which season is in your database:
```bash
npx convex run seasons:list
```

If it's named differently (e.g., "2025-26"), specify it:
```bash
npx convex run imports/fbref:importPer90Stats '{"mode":"dry-run","seasonYear":"2025-26"}'
```

### Issue: "No player match found"

This is expected! Not all FBRef players are in the database. Common reasons:
- Player from different league
- Player name variation too different
- Team name mismatch

The dry-run will show which players won't be imported.

### Issue: "Failed to import XXX players"

Check the error messages in the console. Common issues:
- Profile doesn't exist for that season
- Permission errors (rare)

---

## 📊 Expected Results

Based on the current database:
- **FBRef players:** ~500
- **Database players (2024/2025):** Varies by import
- **Expected matches:** 300-400 (exact)
- **Expected fuzzy:** 50-100
- **Expected skipped:** 50-150 (other leagues, no profiles)

---

## 🎯 After Import

Once imported, the fit calculation system will use the per90 data!

Test it:
1. Go to `/club/[clubId]` page
2. Drag players onto the pitch
3. See **real fit scores** based on per90 stats
4. Try different tactics - scores will change!

---

## 📁 Data Files

The import reads from:
```
data/fbref/2025-26/epl/profiles.per90.json
```

This file contains:
- Player name
- Team (squad)
- Minutes played
- All per90 stats (passing, defense, possession, shooting)

---

## 🔒 Safety Features

1. **Dry-run first** - Always preview before importing
2. **Exact matches only** (safe mode) - Avoids wrong players
3. **Data preservation** - Never deletes existing data
4. **Merge strategy** - Combines new with existing
5. **Detailed logging** - See exactly what happened

---

## ✅ Quick Start Checklist

- [ ] Step 1: Run `npx convex dev` (leave running)
- [ ] Step 2: Run dry-run mode
- [ ] Step 3: Review matching results
- [ ] Step 4: Run safe import if satisfied
- [ ] Step 5: Verify a few players in database
- [ ] Step 6: Test fit calculation on club page

---

**Ready to import!** Start with the dry-run to see what will happen. 🚀

