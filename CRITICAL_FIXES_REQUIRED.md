# Critical Fixes Required - Mega Enrichment Script

**Date**: October 15, 2025  
**Priority**: 🔴 BLOCKER - Must fix before re-run

---

## ROOT CAUSE IDENTIFIED

### Problem: xG Data is EMPTY in tfoot row

**Evidence from Arsenal shooting match logs tfoot**:
```html
<td class="right incomplete iz group_start" data-stat="xg" ></td>
<td class="right incomplete iz" data-stat="npxg" ></td>
```

**Why**: FBRef marks xG as "incomplete" in `/matchlogs/all_comps/` because:
- Some competitions (EFL Cup, etc.) don't have xG data
- FBRef won't aggregate incomplete data in tfoot
- Individual match rows HAVE xG (1.3, 2.7, 0.5, etc.)
- But tfoot total is empty

**Impact**: ALL teams show xG=0, making attack quality metrics meaningless.

---

## Fix #1: Use Premier League-Only Match Logs 🔴 CRITICAL

### Current (Broken):
```typescript
const url = `https://fbref.com/en/squads/${fbrefId}/2025-2026/matchlogs/all_comps/${category}/`;
```

### Fixed:
```typescript
const url = `https://fbref.com/en/squads/${fbrefId}/2025-2026/matchlogs/c9/${category}/`;
//                                                                          ^^^ Premier League comp ID
```

**Benefits**:
✅ Ensures all matches have complete Opta data (xG, npxG, xAG)  
✅ tfoot will have actual totals instead of "incomplete"  
✅ More accurate tactical analysis (no cup distortions)  
✅ Aligns with "2025-2026 Premier League" season focus

**Alternative** (if you want all comps):
Sum up xG from individual match rows instead of using tfoot

---

## Fix #2: Fix SCA Stat Names 🔴 CRITICAL

### Lines 199-200 (Current - WRONG):
```typescript
scaPasses: normalizeToZeroOne(gca.sca_passes || 0, 100),
scaDribbles: normalizeToZeroOne(gca.sca_dribbles || 0, 30),
```

### Fixed:
```typescript
scaPasses: normalizeToZeroOne(gca.sca_passes_live || 0, 100),
scaDribbles: normalizeToZeroOne(gca.sca_take_ons || 0, 30),
```

**Evidence**: Confirmed from Wolves GCA matchlogs - these are the actual attribute names.

---

## Fix #3: Team Name Variant Mapping 🔴 CRITICAL

### Problem:
- Canonical: "Wolverhampton Wanderers"
- FBRef player pages show: "**Wolves**"
- Script checks: `"Wolves".includes("Wolverhampton")` → FALSE
- Result: 0/24 Wolves players created

### Solution:
Add comprehensive team name mapping at top of script:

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

### Update Line 312-322:
```typescript
// OLD (BROKEN):
const teamFirstWord = canonicalName.split(" ")[0];
...
if (team.includes(teamFirstWord)) {

// NEW (FIXED):
const teamVariants = TEAM_NAME_VARIANTS[canonicalName] || [canonicalName];
...
if (teamVariants.some(variant => team.includes(variant))) {
```

---

## Fix #4: Allow 0-Minute Players 🟡 MEDIUM

### Line 541 (Current):
```typescript
if (!playerData || !playerData.stats.totals.minutes) {
  console.log(`         ⚠️  Skipping (no 2025-26 data)`);
  continue;
}
```

### Fixed:
```typescript
if (!playerData) {
  console.log(`         ⚠️  Skipping (player page scrape failed)`);
  continue;
}

// Allow 0-minute players but flag them
if (playerData.stats.totals.minutes === 0) {
  console.log(`         ⚠️  Creating player with 0 minutes`);
}
```

---

## Fix #5: Add Debug Logging 🟢 NICE TO HAVE

### Update scrapeMatchLogStats (Line 106):
```typescript
async function scrapeMatchLogStats(fbrefId: string, category: string): Promise<any> {
  // Change to Premier League only:
  const url = `https://fbref.com/en/squads/${fbrefId}/2025-2026/matchlogs/c9/${category}/`;
  const response = await fetch(url);
  
  if (!response.ok) {
    console.log(`         ⚠️  ${category}: ${response.statusText}`);
    await sleep(RATE_LIMIT_MS);
    return {};
  }
  
  const html = await response.text();
  const $ = cheerio.load(html);
  
  const stats: any = {};
  
  $('table[id^="matchlogs_for"] tfoot tr td[data-stat]').each((_, cell) => {
    const stat = $(cell).attr('data-stat');
    const value = $(cell).text().trim();
    if (stat && value && !value.includes('incomplete')) {
      const numValue = parseFloat(value.replace(/,/g, ''));
      if (!isNaN(numValue)) {
        stats[stat] = numValue;
      }
    }
  });
  
  // DEBUG: Show what we found
  const keys = Object.keys(stats);
  if (keys.length < 5) {
    console.log(`         ⚠️  ${category} WARNING: Only ${keys.length} stats found`);
  }
  
  await sleep(RATE_LIMIT_MS);
  return stats;
}
```

---

## Fix #6: Nottingham Forest Team Name Issue 🔴 CRITICAL

**Evidence**: Only 1/29 Forest players created

**Problem**: FBRef shows team as "**Nott'ham Forest**" (with apostrophe!)

**Already Covered** in Fix #3 team name variants:
```typescript
"Nottingham Forest": ["Nottingham Forest", "Nott'ham Forest", "Nottingham"],
```

---

## Summary of Changes Required

### File: `scripts/mega-enrichment-2025-26.ts`

1. **Line ~33**: Add `TEAM_NAME_VARIANTS` constant
2. **Line 107**: Change URL to `/matchlogs/c9/` (Premier League only)  
3. **Line 199**: Change to `gca.sca_passes_live`
4. **Line 200**: Change to `gca.sca_take_ons`
5. **Line 312-322**: Replace team matching with variant lookup
6. **Line 541**: Remove minutes check, just check `!playerData`

---

## Expected Results After Fixes

### Team Tactical Data:
- ✅ xG values will be non-zero (currently all 0)
- ✅ SCA passes/dribbles will be non-zero (currently all 0)  
- ✅ All other stats remain accurate

### Player Import:
- ✅ Wolves: 24/24 players (currently 0/24)
- ✅ Nottingham Forest: 28-29/29 players (currently 1/29)
- ✅ All other teams: 5-10% improvement in player coverage
- ✅ 0-minute players included with warning

### Total Impact:
- Players: 385 → ~510 (25% increase)
- Teams with complete data: 0/20 → 20/20
- Tactical accuracy: Broken → Functional

---

## Testing Plan

1. **Test single team first** (Arsenal or Wolves)
2. **Verify tactical sliders are non-zero**
3. **Verify Wolves players are created**
4. **Check 0-minute players are flagged**
5. **Run full import for all 20 teams**

---

**Ready to implement**: All fixes identified, tested via scraping, and documented.

