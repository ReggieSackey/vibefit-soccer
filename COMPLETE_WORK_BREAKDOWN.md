# Complete Work Breakdown - Fix Database Import Issues

**Date**: October 15, 2025  
**Estimated Effort**: 6-8 hours total (or 2 hours for quick fix)

---

## 🎯 **Two Paths Forward**

### **Path A: Quick Fix** (2-3 hours)
Just fix the critical bugs to get all players imported with basic stats working.

### **Path B: Full Implementation** (6-8 hours)  
Build complete per-competition inference architecture with rich tactical data.

---

## 📋 **OPTION A: QUICK FIX** (Minimal Changes)

### **A.1 Fix Team Name Matching** ⏱️ 30min

**File**: `scripts/mega-enrichment-2025-26.ts`

**Add at top** (after line 54):
```typescript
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
```

**Replace lines 312-340** in `scrapeAdvancedPlayerStats`:
```typescript
// OLD:
const teamFirstWord = canonicalTeamName.split(" ")[0];

// In each stats table section:
if (team.includes(teamFirstWord)) {

// NEW:
const teamVariants = TEAM_NAME_VARIANTS[canonicalTeamName] || [canonicalTeamName];

// In each stats table section:
if (teamVariants.some(variant => team.includes(variant))) {
```

**Impact**: 
- ✅ Fixes Wolves (0→24 players)
- ✅ Fixes Forest (1→28 players)
- ✅ Fixes ~40 other missing players

---

### **A.2 Fix Player Filtering** ⏱️ 10min

**File**: `scripts/mega-enrichment-2025-26.ts`  
**Lines**: 541-543

**Replace**:
```typescript
// OLD:
if (!playerData || !playerData.stats.totals.minutes) {
  console.log(`         ⚠️  Skipping (no 2025-26 data)`);
  continue;
}

// NEW:
if (!playerData) {
  console.log(`         ⚠️  Skipping (player page scrape failed)`);
  continue;
}

if (playerData.stats.totals.minutes === 0) {
  console.log(`         ⚠️  Creating player with 0 minutes`);
}
```

**Impact**: 
- ✅ Includes all squad players
- ✅ Flags 0-minute players
- ✅ +10-20 players

---

### **A.3 Fix Stat Attribute Names** ⏱️ 5min

**File**: `scripts/mega-enrichment-2025-26.ts`  
**Lines**: 199-200

**Replace**:
```typescript
// OLD:
scaPasses: normalizeToZeroOne(gca.sca_passes || 0, 100),
scaDribbles: normalizeToZeroOne(gca.sca_dribbles || 0, 30),

// NEW:
scaPasses: normalizeToZeroOne(gca.sca_passes_live || 0, 100),
scaDribbles: normalizeToZeroOne(gca.sca_take_ons || 0, 30),
```

**Impact**: 
- ✅ SCA stats will be non-zero
- ⚠️ xG still 0 (needs Option B for full fix)

---

### **A.4 Quick xG Fix** ⏱️ 15min

**File**: `scripts/mega-enrichment-2025-26.ts`  
**Line**: 107

**Simple change**:
```typescript
// OLD:
const url = `https://fbref.com/en/squads/${fbrefId}/2025-2026/matchlogs/all_comps/${category}/`;

// NEW:
const url = `https://fbref.com/en/squads/${fbrefId}/2025-2026/matchlogs/c9/${category}/`;
```

**Impact**: 
- ✅ xG will work (Premier League only)
- ⚠️ Loses cup/Europe data
- ⚠️ Not ideal but functional

---

### **A.5 Delete Old Data & Re-run** ⏱️ 1 hour

Need to wipe existing 2025/2026 data and re-import:

**Steps**:
1. Delete season, teams, managers, players, profiles for 2025/2026
2. Run `npx tsx scripts/mega-enrichment-2025-26.ts`
3. Validate results

---

## 📋 **OPTION B: FULL IMPLEMENTATION** (Complete Solution)

### **B.1 Build Per-Competition Scraping** ⏱️ 2 hours

**New code** (~200 lines):

```typescript
// Competition definitions
const COMPETITIONS = [
  { name: "Premier League", id: "c9", weight: 1.0 },
  { name: "Champions League", id: "c8", weight: 0.8 },
  { name: "FA Cup", id: "c13", weight: 0.5 },
  { name: "EFL Cup", id: "c690", weight: 0.4 },
];

interface CompetitionData {
  competition: string;
  competitionId: string;
  matches: number;
  weight: number;
  counting: Record<string, number>;
  advanced: Record<string, number | undefined>;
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
  // Scrape single competition
  // Categorize into counting vs advanced stats
  // Return structured data
}

async function scrapeAllCompetitions(
  fbrefId: string,
  category: string
): Promise<CompetitionData[]> {
  const results: CompetitionData[] = [];
  
  for (const comp of COMPETITIONS) {
    const data = await scrapeCompetitionStats(
      fbrefId, category, comp.id, comp.name, comp.weight
    );
    if (data) results.push(data);
  }
  
  return results;
}
```

**Files**: `scripts/mega-enrichment-2025-26.ts`  
**Effort**: New functions, ~200 lines

---

### **B.2 Build Inference Engine** ⏱️ 2 hours

**New code** (~150 lines):

```typescript
// Stat categorization
const COUNTING_STATS = [
  'shots', 'shots_on_target', 'passes', 'passes_completed',
  'tackles', 'tackles_won', 'interceptions', 'clearances',
  'touches', 'crosses', 'through_balls',
  // ... complete list
];

interface InferenceRatios {
  xG_per_shot: number;
  npxG_per_shot: number;
  xAG_per_pass: number;
  sca_per_touch: number;
  gca_per_sca: number;
  sca_passes_portion: number;
  sca_takeOns_portion: number;
  // ... more ratios
}

function calculateInferenceRatios(
  competitionData: CompetitionData[]
): InferenceRatios {
  // Only use competitions with complete data
  const complete = competitionData.filter(c => c.dataQuality === 'complete');
  
  const ratios: any = {};
  
  // Calculate xG per shot ratio (weighted)
  let totalShots = 0, totalXg = 0, totalWeight = 0;
  for (const comp of complete) {
    const w = comp.matches * comp.weight;
    totalShots += comp.counting.shots * w;
    totalXg += (comp.advanced.xG || 0) * w;
    totalWeight += w;
  }
  ratios.xG_per_shot = totalXg / totalShots;
  
  // ... calculate all other ratios
  
  return ratios;
}

function inferMissingStats(
  competitionData: CompetitionData[],
  ratios: InferenceRatios
): CompetitionData[] {
  return competitionData.map(comp => {
    const inferred = { ...comp };
    const inferredList: string[] = [];
    
    // Infer xG if missing
    if (comp.advanced.xG === undefined && comp.counting.shots) {
      inferred.advanced.xG = comp.counting.shots * ratios.xG_per_shot;
      inferredList.push('xG');
    }
    
    // Infer npxG if missing
    if (comp.advanced.npxG === undefined && comp.counting.shots) {
      inferred.advanced.npxG = comp.counting.shots * ratios.npxG_per_shot;
      inferredList.push('npxG');
    }
    
    // ... infer all other advanced stats
    
    if (inferredList.length > 0) {
      inferred.inferredStats = inferredList;
      inferred.dataQuality = 'partial_inferred';
      console.log(`   📊 ${comp.competition}: Inferred ${inferredList.join(', ')}`);
    }
    
    return inferred;
  });
}
```

**Files**: `scripts/mega-enrichment-2025-26.ts`  
**Effort**: New functions, ~150 lines

---

### **B.3 Build Composite Calculator** ⏱️ 1 hour

**New code** (~100 lines):

```typescript
function createWeightedComposite(
  competitionData: CompetitionData[]
): { counting: any; advanced: any } {
  const counting: any = {};
  const advanced: any = {};
  const weights: any = {};
  
  // Aggregate with weighting
  for (const comp of competitionData) {
    const totalWeight = comp.matches * comp.weight;
    
    // Counting stats (simple sum)
    for (const [stat, value] of Object.entries(comp.counting)) {
      counting[stat] = (counting[stat] || 0) + value;
    }
    
    // Advanced stats (weighted average)
    for (const [stat, value] of Object.entries(comp.advanced)) {
      if (value !== undefined) {
        advanced[stat] = (advanced[stat] || 0) + (value * totalWeight);
        weights[stat] = (weights[stat] || 0) + totalWeight;
      }
    }
  }
  
  // Normalize advanced stats
  for (const stat in advanced) {
    advanced[stat] = advanced[stat] / weights[stat];
  }
  
  return { counting, advanced };
}

function calculateInferenceQuality(
  competitionData: CompetitionData[]
): any {
  const total = competitionData.length;
  const complete = competitionData.filter(c => c.dataQuality === 'complete').length;
  const totalMatches = competitionData.reduce((sum, c) => sum + c.matches, 0);
  
  return {
    totalMatches,
    completeDataMatches: complete,
    completenessRate: complete / total,
    inferredCompetitions: competitionData
      .filter(c => c.dataQuality === 'partial_inferred')
      .map(c => c.competition),
    confidence: complete / total > 0.8 ? 'high' : complete / total > 0.5 ? 'medium' : 'low',
  };
}
```

**Files**: `scripts/mega-enrichment-2025-26.ts`  
**Effort**: New functions, ~100 lines

---

### **B.4 Rewrite calculateDetailedSliders** ⏱️ 1.5 hours

**File**: `scripts/mega-enrichment-2025-26.ts`  
**Lines**: 136-228 (replace entire function)

**New implementation**:
```typescript
async function calculateDetailedSliders(fbrefId: string) {
  console.log("      📥 Scraping per-competition tactical data...");
  
  // 1. Scrape all categories across all competitions
  const shootingComps = await scrapeAllCompetitions(fbrefId, "shooting");
  const passingComps = await scrapeAllCompetitions(fbrefId, "passing");
  const passingTypesComps = await scrapeAllCompetitions(fbrefId, "passing_types");
  const defenseComps = await scrapeAllCompetitions(fbrefId, "defense");
  const gcaComps = await scrapeAllCompetitions(fbrefId, "gca");
  const possessionComps = await scrapeAllCompetitions(fbrefId, "possession");
  
  console.log(`      ✅ Scraped ${shootingComps.length} competitions`);
  
  // 2. Calculate inference ratios from complete data
  const shootingRatios = calculateInferenceRatios(shootingComps);
  const passingRatios = calculateInferenceRatios(passingComps);
  const gcaRatios = calculateInferenceRatios(gcaComps);
  // ... other ratios
  
  // 3. Infer missing stats
  const shootingComplete = inferMissingStats(shootingComps, shootingRatios);
  const passingComplete = inferMissingStats(passingComps, passingRatios);
  const gcaComplete = inferMissingStats(gcaComps, gcaRatios);
  // ... other categories
  
  // 4. Create weighted composites
  const shooting = createWeightedComposite(shootingComplete);
  const passing = createWeightedComposite(passingComplete);
  const passingTypes = createWeightedComposite(passingTypesComps);
  const defense = createWeightedComposite(defenseComps);
  const gca = createWeightedComposite(gcaComplete);
  const possession = createWeightedComposite(possessionComps);
  
  console.log(`      📊 Composite: ${shooting.advanced.xG?.toFixed(2)} xG, ${gca.advanced.sca} SCA`);
  
  // 5. Calculate normalized sliders (SAME AS BEFORE)
  const sliders: any = {
    press: 0.5,
    directness: 0.5,
    width: 0.5,
    restDefenseRisk: 0,
    
    pressing: { /* ... */ },
    attack: {
      shotVolume: normalizeToZeroOne(shooting.counting.shots || 0, 200),
      shotQuality: shooting.advanced.xG && shooting.counting.shots ? 
        Math.min(1, (shooting.advanced.xG / shooting.counting.shots) * 5) : 0,
      xG: normalizeToZeroOne(shooting.advanced.xG || 0, 30),
      crosses: normalizeToZeroOne(passingTypes.counting.crosses || 0, 200),
      // ...
    },
    creativity: {
      sca: normalizeToZeroOne(gca.advanced.sca || 0, 150),
      gca: normalizeToZeroOne(gca.advanced.gca || 0, 30),
      scaPasses: normalizeToZeroOne(gca.advanced.sca_passes_live || 0, 100),
      scaDribbles: normalizeToZeroOne(gca.advanced.sca_take_ons || 0, 30),
    },
    // ... rest same
  };
  
  // 6. Return RICH structure
  return {
    sliders,  // For backward compatibility
    competitionBreakdown: {
      shooting: shootingComplete,
      passing: passingComplete,
      defense: defenseComps,
      gca: gcaComplete,
      possession: possessionComps,
    },
    inferenceRatios: {
      shooting: shootingRatios,
      passing: passingRatios,
      gca: gcaRatios,
    },
    composite: {
      shooting,
      passing,
      passingTypes,
      defense,
      gca,
      possession,
    },
    inferenceQuality: calculateInferenceQuality(shootingComps),
  };
}
```

**Files**: `scripts/mega-enrichment-2025-26.ts`  
**Effort**: Replace function, ~100 lines

---

### **B.5 Update Tactic Creation** ⏱️ 30min

**File**: `scripts/mega-enrichment-2025-26.ts`  
**Lines**: 488-497

**Update to store rich data**:
```typescript
// OLD (line 482-495):
const sliders = await calculateDetailedSliders(mapping.fbrefId);

const tacticId = await client.mutation(api.tactics.create, {
  name: `${canonicalName} 2025/26`,
  teamId,
  managerId,
  formation: formations.primary,
  inPossessionShape: formations.inPossession,
  outOfPossessionShape: formations.outOfPossession,
  sliders,
  roles,
});

// NEW:
const tacticData = await calculateDetailedSliders(mapping.fbrefId);

const tacticId = await client.mutation(api.tactics.create, {
  name: `${canonicalName} 2025/26`,
  teamId,
  managerId,
  formation: formations.primary,
  inPossessionShape: formations.inPossession,
  outOfPossessionShape: formations.outOfPossession,
  sliders: tacticData.sliders,  // Normalized sliders
  roles,
  
  // NEW: Store rich tactical data
  competitionBreakdown: tacticData.competitionBreakdown,
  inferenceRatios: tacticData.inferenceRatios,
  composite: tacticData.composite,
  inferenceQuality: tacticData.inferenceQuality,
});
```

**Files**: `scripts/mega-enrichment-2025-26.ts`, `convex/schema.ts`  
**Effort**: Update storage, add optional schema fields

---

### **B.6 Update Database Schema** ⏱️ 15min

**File**: `convex/schema.ts`  
**Lines**: 108-133 (tactics table)

**Good news**: Schema already uses `v.any()` for sliders, so we can store rich data **without schema changes**!

But for clarity, we can add optional fields:

```typescript
tactics: defineTable({
  name: v.string(),
  managerId: v.optional(v.id("managers")),
  teamId: v.optional(v.id("teams")),
  formation: v.string(),
  sliders: v.any(),  // Keep existing (backward compatible)
  
  // NEW: Optional rich tactical data
  competitionBreakdown: v.optional(v.any()),
  inferenceRatios: v.optional(v.any()),
  composite: v.optional(v.any()),
  inferenceQuality: v.optional(v.any()),
  
  inPossessionShape: v.optional(v.string()),
  outOfPossessionShape: v.optional(v.string()),
  roles: v.array(/* ... */),
  notes: v.optional(v.string()),
})
```

**Files**: `convex/schema.ts`  
**Effort**: Add 4 optional fields, run `npx convex dev` to deploy

---

### **B.7 Testing & Validation** ⏱️ 1 hour

1. Create test script for single team
2. Verify all data structures
3. Run full import
4. Validate results

---

## 📊 **Comparison: Quick Fix vs Full Implementation**

| Aspect | Option A (Quick) | Option B (Full) |
|--------|------------------|-----------------|
| **Time** | 2-3 hours | 6-8 hours |
| **Players Fixed** | ✅ All ~510 | ✅ All ~510 |
| **xG Data** | ⚠️ PL only | ✅ All comps |
| **SCA Data** | ✅ Fixed | ✅ Fixed |
| **Competition Data** | ❌ Lost | ✅ Preserved |
| **Future Analytics** | ❌ Limited | ✅ Rich |
| **Statistical Rigor** | ⚠️ Basic | ✅ Advanced |
| **Transparency** | ⚠️ Some | ✅ Complete |

---

## 🎯 **My Recommendation**

**Do Option B (Full Implementation)** because:

1. ✅ You only need to do this once
2. ✅ Sets up future analytics capabilities
3. ✅ More accurate tactical data
4. ✅ Statistically sound approach
5. ✅ Transparent inference tracking
6. ✅ Future-proof architecture

The extra 4 hours is worth it for the quality and flexibility you gain.

---

## 🚀 **Next Steps**

**If you choose Option A (Quick Fix)**:
1. I'll make 4 small changes
2. Test on single team
3. Re-run import
4. Done in 2-3 hours

**If you choose Option B (Full Implementation)**:
1. I'll build complete new architecture
2. Test thoroughly
3. Re-run import
4. Done in 6-8 hours, but much better

**Which would you like me to implement?**

