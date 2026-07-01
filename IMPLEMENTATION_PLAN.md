# Implementation Plan - Fix Database & Import Issues

**Date**: October 15, 2025  
**Status**: 🔴 Ready to Implement

---

## 📋 **Summary of Issues Found**

### **Critical Issues**
1. ❌ **0/24 Wolves players created** - Team name matching fails ("Wolves" vs "Wolverhampton")
2. ❌ **1/29 Nottingham Forest players** - Team name matching fails ("Nott'ham Forest")
3. ❌ **All teams have xG = 0** - tfoot rows are empty due to incomplete data
4. ❌ **SCA stats always 0** - Wrong attribute names (`sca_passes` vs `sca_passes_live`)
5. ⚠️ **~140 players skipped** - 27% failure rate across all teams

### **Root Causes**
- FBRef uses abbreviated team names in player pages
- Multiple competitions cause "incomplete" xG data in tfoot
- Wrong stat attribute names from FBRef
- Overly restrictive player filtering

---

## 🔧 **Implementation Work Required**

### **Phase 1: Core Fixes** (Immediate - Required for any import)

#### **1.1 Team Name Variant Mapping**
Create comprehensive mapping for all 20 teams:

```typescript
// Add to scripts/mega-enrichment-2025-26.ts
const TEAM_NAME_VARIANTS: Record<string, string[]> = {
  "Arsenal": ["Arsenal"],
  "Aston Villa": ["Aston Villa"],
  "Bournemouth": ["Bournemouth", "AFC Bournemouth"],
  "Brentford": ["Brentford"],
  "Brighton and Hove Albion": ["Brighton", "Brighton & Hove Albion"],
  "Burnley": ["Burnley"],
  "Chelsea": ["Chelsea"],
  "Crystal Palace": ["Crystal Palace"],
  "Everton": ["Everton"],
  "Fulham": ["Fulham"],
  "Leeds United": ["Leeds United"],
  "Liverpool": ["Liverpool"],
  "Manchester City": ["Manchester City", "Man City"],
  "Manchester United": ["Manchester United", "Man United", "Manchester Utd"],
  "Newcastle United": ["Newcastle United", "Newcastle Utd", "Newcastle"],
  "Nottingham Forest": ["Nottingham Forest", "Nott'ham Forest", "Nottingham"],
  "Sunderland": ["Sunderland"],
  "Tottenham Hotspur": ["Tottenham Hotspur", "Tottenham", "Spurs"],
  "West Ham United": ["West Ham United", "West Ham"],
  "Wolverhampton Wanderers": ["Wolverhampton Wanderers", "Wolves", "Wolverhampton"],
};

// Update player matching logic (line 312-322)
const teamVariants = TEAM_NAME_VARIANTS[canonicalName] || [canonicalName];
if (teamVariants.some(variant => team.includes(variant))) {
  // Process player
}
```

**Files**: `scripts/mega-enrichment-2025-26.ts`  
**Lines**: Add constant at top, update 312-322  
**Impact**: Fixes Wolves (0→24) and Forest (1→28) player imports

---

#### **1.2 Fix Player Filtering**
Remove overly restrictive minutes check:

```typescript
// Line 541-543 - CURRENT (BROKEN):
if (!playerData || !playerData.stats.totals.minutes) {
  console.log(`         ⚠️  Skipping (no 2025-26 data)`);
  continue;
}

// FIXED:
if (!playerData) {
  console.log(`         ⚠️  Skipping (player page scrape failed)`);
  continue;
}

// Allow 0-minute players but flag them
if (playerData.stats.totals.minutes === 0) {
  console.log(`         ⚠️  Creating player with 0 minutes`);
}
```

**Files**: `scripts/mega-enrichment-2025-26.ts`  
**Lines**: 541-543  
**Impact**: +40-50 players across all teams

---

### **Phase 2: Advanced Tactical Data** (Enhanced - New Architecture)

#### **2.1 Per-Competition Scraping Infrastructure**

Create new functions to scrape each competition separately:

```typescript
interface CompetitionData {
  competition: string;
  competitionId: string;
  matches: number;
  weight: number;
  counting: Record<string, number>;    // Always complete
  advanced: Record<string, number | undefined>;  // May have gaps
  inferredStats: string[];
  dataQuality: 'complete' | 'partial_inferred';
}

async function scrapeCompetitionStats(
  fbrefId: string,
  category: string,
  competitionId: string,
  competitionName: string,
  weight: number
): Promise<CompetitionData | null> {
  const url = `https://fbref.com/en/squads/${fbrefId}/2025-2026/matchlogs/${competitionId}/${category}/`;
  // Scrape and categorize stats into counting vs advanced
  // Return structured data
}
```

**Files**: New functions in `scripts/mega-enrichment-2025-26.ts`  
**Lines**: ~100-200 lines of new code  
**Impact**: Enables per-competition data collection

---

#### **2.2 Statistical Inference Engine**

Build inference system to estimate missing advanced stats:

```typescript
interface InferenceRatios {
  xG_per_shot: number;
  npxG_per_shot: number;
  xAG_per_key_pass: number;
  sca_per_touch_pass: number;
  // ... more ratios
}

function calculateInferenceRatios(
  competitionData: CompetitionData[]
): InferenceRatios {
  // Calculate ratios from competitions with complete data
  // Weight by number of matches
  // Return ratios for inference
}

function inferMissingStats(
  competitionData: CompetitionData[],
  ratios: InferenceRatios
): CompetitionData[] {
  // For each competition with missing stats
  // Apply ratios to estimate missing values
  // Mark which stats were inferred
}
```

**Files**: New functions in `scripts/mega-enrichment-2025-26.ts`  
**Lines**: ~150-250 lines of new code  
**Impact**: Fixes xG=0 issue, enables complete data

---

#### **2.3 Weighted Composite Calculator**

Merge per-competition data into final composite:

```typescript
function createWeightedComposite(
  competitionData: CompetitionData[]
): { counting: any; advanced: any } {
  // Weight each competition by matches × importance
  // Aggregate all stats
  // Normalize by total weight
  return composite;
}
```

**Files**: New function in `scripts/mega-enrichment-2025-26.ts`  
**Lines**: ~80-120 lines  
**Impact**: Creates final tactical stats

---

#### **2.4 Update Main Slider Calculation**

Replace current `calculateDetailedSliders` to use new architecture:

```typescript
async function calculateDetailedSliders(fbrefId: string) {
  console.log("      📥 Scraping per-competition tactical data...");
  
  // 1. Scrape each competition separately
  const shootingComps = await scrapeAllCompetitions(fbrefId, "shooting");
  const passingComps = await scrapeAllCompetitions(fbrefId, "passing");
  // ... other categories
  
  // 2. Calculate inference ratios
  const shootingRatios = calculateInferenceRatios(shootingComps);
  // ... other ratios
  
  // 3. Infer missing stats
  const shootingComplete = inferMissingStats(shootingComps, shootingRatios);
  // ... other categories
  
  // 4. Create composites
  const shooting = createWeightedComposite(shootingComplete);
  // ... other composites
  
  // 5. Calculate sliders (same as before)
  const sliders = { /* ... */ };
  
  // 6. Return rich data structure
  return {
    competitionBreakdown: shootingComps, // Store raw per-comp data
    inferenceRatios: shootingRatios,     // Store ratios used
    composite: shooting,                  // Store final composite
    sliders                               // Store normalized sliders
  };
}
```

**Files**: `scripts/mega-enrichment-2025-26.ts`  
**Lines**: Replace function 136-228  
**Impact**: Complete tactical data architecture

---

#### **2.5 Fix Stat Attribute Names**

Correct the wrong FBRef attribute names:

```typescript
// Line 199-200 - CURRENT (WRONG):
scaPasses: normalizeToZeroOne(gca.sca_passes || 0, 100),
scaDribbles: normalizeToZeroOne(gca.sca_dribbles || 0, 30),

// FIXED:
scaPasses: normalizeToZeroOne(gca.sca_passes_live || 0, 100),
scaDribbles: normalizeToZeroOne(gca.sca_take_ons || 0, 30),
```

**Files**: `scripts/mega-enrichment-2025-26.ts`  
**Lines**: 199-200  
**Impact**: Fixes SCA stats (currently all 0)

---

### **Phase 3: Database Schema Updates** (Required for new architecture)

#### **3.1 Update Tactics Schema**

Add new fields to support richer data structure:

```typescript
// convex/schema.ts - Update tactics table
tactics: defineTable({
  // ... existing fields ...
  sliders: v.any(),  // Keep existing
  
  // NEW: Per-competition data
  competitionBreakdown: v.optional(v.array(v.object({
    competition: v.string(),
    competitionId: v.string(),
    matches: v.number(),
    weight: v.number(),
    counting: v.any(),
    advanced: v.any(),
    inferredStats: v.array(v.string()),
    dataQuality: v.string(),
  }))),
  
  // NEW: Inference metadata
  inferenceRatios: v.optional(v.any()),
  inferenceQuality: v.optional(v.object({
    totalMatches: v.number(),
    completeDataMatches: v.number(),
    completenessRate: v.number(),
    inferredCompetitions: v.array(v.string()),
    confidence: v.string(),
  })),
  
  // NEW: Composite stats
  composite: v.optional(v.object({
    counting: v.any(),
    advanced: v.any(),
  })),
}),
```

**Files**: `convex/schema.ts`  
**Lines**: Update tactics table definition  
**Impact**: Database can store new data structure

---

### **Phase 4: Testing & Validation**

#### **4.1 Single Team Test**
Run import on Arsenal or Wolves first:

```bash
# Test script with single team
npx tsx scripts/test-single-team-import.ts Arsenal
```

**Validation**:
- ✅ All players created
- ✅ xG is non-zero
- ✅ SCA stats are non-zero
- ✅ Competition breakdown exists
- ✅ Inference ratios logged

---

#### **4.2 Full Import**
Run complete import for all 20 teams:

```bash
# Delete old data first
# Run full import
npx tsx scripts/mega-enrichment-2025-26.ts
```

**Validation**:
- ✅ Wolves: 24/24 players (currently 0/24)
- ✅ Nottingham Forest: 28-29/29 players (currently 1/29)
- ✅ Total: ~510 players (currently 385)
- ✅ All teams have xG > 0 (currently all = 0)
- ✅ All teams have SCA stats > 0 (currently all = 0)

---

## 📊 **Expected Results After Implementation**

| Metric | Before | After | Improvement |
|--------|--------|-------|-------------|
| **Total Players** | 385 | ~510 | +32% |
| **Wolves Players** | 0/24 | 24/24 | ✅ Fixed |
| **Forest Players** | 1/29 | 28-29/29 | ✅ Fixed |
| **Teams with xG > 0** | 0/20 | 20/20 | ✅ Fixed |
| **Teams with SCA > 0** | 0/20 | 20/20 | ✅ Fixed |
| **Data Completeness** | ~60% | ~95% | +58% |

---

## 🚀 **Implementation Order**

### **Quick Fix (2-3 hours)**
Just fix the critical bugs, re-run import:
1. Team name variants (1.1)
2. Player filtering (1.2)
3. Stat attribute names (2.5)
4. Re-run import

**Result**: Fixes all player import issues, but xG still 0

---

### **Full Implementation (6-8 hours)**
Build complete new architecture:
1. All of Phase 1 (Core Fixes)
2. All of Phase 2 (Advanced Tactical Data)
3. Phase 3 (Database Schema)
4. Phase 4 (Testing)

**Result**: Complete tactical data with statistical inference, per-competition breakdown, weighted composites

---

## 🎯 **Recommendation**

**Option A: Quick Fix First** (Recommended)
- Implement Phase 1 now (~2 hours)
- Get all players imported correctly
- Implement Phase 2 later for richer data

**Option B: Full Implementation** (Ideal)
- Implement everything now (~6-8 hours)
- Get complete tactical data immediately
- Future-proof architecture

**Which should we do?**

