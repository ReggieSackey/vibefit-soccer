# Complete Tactical Data Audit - Mega Enrichment 2025-26

**Date**: October 15, 2025  
**Status**: 🔴 CRITICAL ISSUES FOUND

---

## Executive Summary

### Skipped Players Analysis
**Total across all teams**: ~105 players skipped out of ~525 (20% failure rate)

**Worst affected teams**:
- **Wolverhampton Wanderers**: 0/24 (100% failure) - TOTAL FAILURE
- **Nottingham Forest**: 1/29 (97% failure) - NEAR TOTAL FAILURE  
- **Everton**: 19/27 (30% failure)
- **Manchester City**: 22/30 (27% failure)
- **Crystal Palace**: 21/27 (22% failure)

### Team Tactical Stats - ALL xG Values = 0
**CRITICAL**: Every single team shows `xG: 0` in attack sliders, which is impossible.

---

## Part 1: Complete Skipped Players Breakdown

### From Execution Logs:

| Team | Created | Total | Skipped | % Failed | Severity |
|------|---------|-------|---------|----------|----------|
| Wolverhampton | 0 | 24 | 24 | 100% | 🔴 CRITICAL |
| Nottingham Forest | 1 | 29 | 28 | 97% | 🔴 CRITICAL |
| Everton | 19 | 27 | 8 | 30% | 🟠 HIGH |
| Manchester City | 22 | 30 | 8 | 27% | 🟠 HIGH |
| Crystal Palace | 21 | 27 | 6 | 22% | 🟡 MEDIUM |
| Bournemouth | 21 | 26 | 5 | 19% | 🟡 MEDIUM |
| Leeds United | 21 | 26 | 5 | 19% | 🟡 MEDIUM |
| Tottenham | 20 | 25 | 5 | 20% | 🟡 MEDIUM |
| Arsenal | 21 | 25 | 4 | 16% | 🟡 MEDIUM |
| Aston Villa | 21 | 25 | 4 | 16% | 🟡 MEDIUM |
| Brentford | 18 | 22 | 4 | 18% | 🟡 MEDIUM |
| Brighton | 22 | 26 | 4 | 15% | 🟡 MEDIUM |
| Chelsea | 23 | 27 | 4 | 15% | 🟡 MEDIUM |
| Fulham | 21 | 25 | 4 | 16% | 🟡 MEDIUM |
| West Ham | 24 | 27 | 3 | 11% | 🟢 LOW |
| Burnley | 22 | 25 | 3 | 12% | 🟢 LOW |
| Liverpool | 22 | 25 | 3 | 12% | 🟢 LOW |
| Newcastle | 21 | 24 | 3 | 13% | 🟢 LOW |
| Sunderland | 23 | 26 | 3 | 12% | 🟢 LOW |
| Man United | 22 | 24 | 2 | 8% | 🟢 LOW |

**Total**: 385 players created, 140 skipped (~27% overall failure)

---

## Part 2: Deep Dive - ALL Tactical Stat Extraction Issues

### 🔴 Category 1: Stats That Are ALWAYS 0 (Broken)

#### 1.1 xG Stats (Lines 180, 182)
```typescript
shotQuality: shooting.xg && shooting.shots ? Math.min(1, (shooting.xg / shooting.shots) * 5) : 0,
xG: normalizeToZeroOne(shooting.xg || 0, 30),
```

**Problem**: `shooting.xg` is `undefined` for ALL teams.

**Investigation Needed**:
- Is it `xg` or `xg_for` or `xg_total`?
- Does the tfoot row even have this stat?
- May need to aggregate from match rows instead

**Evidence**: Every team shows xG: 0 in logs, which is statistically impossible.

---

#### 1.2 SCA Passes (Line 199)
```typescript
scaPasses: normalizeToZeroOne(gca.sca_passes || 0, 100),
```

**Problem**: Should be `sca_passes_live` (confirmed from Wolves scrape).

**Fix Required**:
```typescript
scaPasses: normalizeToZeroOne(gca.sca_passes_live || 0, 100),
```

---

#### 1.3 SCA Dribbles (Line 200)
```typescript
scaDribbles: normalizeToZeroOne(gca.sca_dribbles || 0, 30),
```

**Problem**: Should be `sca_take_ons` (confirmed from Wolves scrape).

**Fix Required**:
```typescript
scaDribbles: normalizeToZeroOne(gca.sca_take_ons || 0, 30),
```

---

### 🟡 Category 2: Stats That May Be Wrong (Need Verification)

#### 2.1 Progressive Passing Distance (Line 190)
```typescript
progressive: normalizeToZeroOne(passing.passes_progressive_distance || 0, 15000),
```

**Potential Issue**: FBRef might use `progressive_distance` or `pass_progressive_distance` instead.

**Action**: Need to scrape a passing page tfoot to verify exact attribute name.

---

#### 2.2 Possession Stats (Lines 212-215)
```typescript
avgPossession: possession.possession ? Math.min(1, possession.possession / 100) : 0,
touches: normalizeToZeroOne(possession.touches || 0, 8000),
touchesDefPen: normalizeToZeroOne(possession.touches_def_pen_area || 0, 200),
touchesAttPen: normalizeToZeroOne(possession.touches_att_pen_area || 0, 300),
```

**Potential Issues**:
- `possession` might be `possession_pct` or just a percentage already
- Touch zones might use different naming: `touches_def_pen` vs `touches_def_pen_area`

**Action**: Verify exact attribute names in possession match logs.

---

#### 2.3 Tackle Location Stats (Lines 172-174)
```typescript
high: defense.tackles_att_3rd && defense.tackles ? defense.tackles_att_3rd / defense.tackles : 0,
mid: defense.tackles_mid_3rd && defense.tackles ? defense.tackles_mid_3rd / defense.tackles : 0,
low: defense.tackles_def_3rd && defense.tackles ? defense.tackles_def_3rd / defense.tackles : 0,
```

**Potential Issue**: FBRef might use `tackles_3rd_att`, `tackles_3rd_mid`, `tackles_3rd_def` format.

**Action**: Scrape defense page to verify tackle zone attribute names.

---

#### 2.4 Shot Accuracy Percentage (Line 181)
```typescript
accuracy: shooting.shots_on_target_pct ? Math.min(1, shooting.shots_on_target_pct / 100) : 0,
```

**Potential Issue**: 
- Might be `shots_on_target_pct` (percentage) or `shots_on_target` (count)
- If it's a count, the calculation is wrong

**Action**: Verify if this is percentage or count in shooting tfoot.

---

### 🟢 Category 3: Stats Likely Correct (But Should Verify)

These appear to use standard FBRef naming:
- `tackles`, `tackles_won` (line 172, 175, 204-205)
- `blocks` (line 206)
- `interceptions` (line 207)  
- `clearances` (line 208)
- `shots` (line 179)
- `passes`, `passes_pct`, `passes_long` (lines 188-189, 191, 222)
- `crosses`, `through_balls` (lines 183-184)
- `passes_into_final_third`, `passes_into_penalty_area` (lines 192-193)
- `sca`, `gca` (lines 197-198)

---

## Part 3: Recommended Investigation Process

### Step 1: Scrape ALL Match Log Tfoot Rows
For a single team (e.g., Arsenal), scrape and dump ALL stats from each category:

1. **Defense** (`/matchlogs/all_comps/defense/`)
   - Extract all `data-stat` attributes from tfoot
   - Verify tackle zone names
   
2. **Shooting** (`/matchlogs/all_comps/shooting/`)
   - Find actual xG attribute name
   - Verify shot accuracy format
   
3. **Passing** (`/matchlogs/all_comps/passing/`)
   - Verify progressive distance attribute
   - Check long pass naming
   
4. **Passing Types** (`/matchlogs/all_comps/passing_types/`)
   - Verify crosses, through balls
   
5. **GCA** (`/matchlogs/all_comps/gca/`) ✅ ALREADY VERIFIED
   - `sca_passes_live` ✅
   - `sca_take_ons` ✅
   
6. **Possession** (`/matchlogs/all_comps/possession/`)
   - Verify possession % format
   - Check touch zone naming

### Step 2: Create Attribute Name Map
Document EXACT attribute names for each stat:

```typescript
const FBREF_STAT_NAMES = {
  // Defense
  tackles: "tackles",
  tacklesWon: "tackles_won",
  tacklesAtt3rd: "tackles_att_3rd", // or "tackles_3rd_att"?
  tacklesMid3rd: "tackles_mid_3rd", // or "tackles_3rd_mid"?
  tacklesDef3rd: "tackles_def_3rd", // or "tackles_3rd_def"?
  
  // Shooting
  shots: "shots",
  shotsOnTarget: "shots_on_target",
  shotsOnTargetPct: "shots_on_target_pct", // or just count?
  xg: "xg", // or "xg_for" or "xg_total"?
  
  // GCA (VERIFIED)
  sca: "sca",
  gca: "gca",
  scaPassesLive: "sca_passes_live", // NOT "sca_passes"
  scaTakeOns: "sca_take_ons", // NOT "sca_dribbles"
  
  // Passing
  passes: "passes",
  passesPct: "passes_pct",
  passesLong: "passes_long",
  passesProgressiveDistance: "passes_progressive_distance", // verify
  passesIntoFinalThird: "passes_into_final_third",
  passesIntoPenaltyArea: "passes_into_penalty_area",
  
  // Passing Types
  crosses: "crosses",
  throughBalls: "through_balls",
  
  // Possession
  possession: "possession", // verify if % or already normalized
  touches: "touches",
  touchesDefPen: "touches_def_pen_area", // verify
  touchesAttPen: "touches_att_pen_area", // verify
};
```

### Step 3: Update scrapeMatchLogStats Function
Add debug logging to see what stats ARE being extracted:

```typescript
async function scrapeMatchLogStats(fbrefId: string, category: string): Promise<any> {
  const url = `https://fbref.com/en/squads/${fbrefId}/2025-2026/matchlogs/all_comps/${category}/`;
  const response = await fetch(url);
  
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
  
  // DEBUG: Log what we actually found
  console.log(`         📊 ${category} extracted stats:`, Object.keys(stats));
  
  await sleep(RATE_LIMIT_MS);
  return stats;
}
```

---

## Part 4: Player Matching Issues (Root Cause Analysis)

### Issue #1: Team Name Variants (Confirmed)
**Root Cause**: FBRef uses abbreviated team names in player stat tables.

**Affected Teams & Variants Found**:
- Wolverhampton Wanderers → "**Wolves**" (0/24 players)
- Nottingham Forest → "**Nottingham**" or "**Nott'm Forest**" (1/29 players)
- Manchester United → "**Man United**" or "**Manchester Utd**"
- Manchester City → "**Man City**"
- Newcastle United → "**Newcastle Utd**" or "**Newcastle**"
- Tottenham Hotspur → "**Tottenham**" or "**Spurs**"
- West Ham United → "**West Ham**"
- Brighton and Hove Albion → "**Brighton**"

### Issue #2: Multi-Team Players
Some players may have multiple 2025-2026 rows if they transferred mid-season or played for multiple teams.

**Current Code** (Line 322):
```typescript
if (team.includes(teamFirstWord)) {
```

**Problem**: Only checks first match, may skip valid data.

---

## Priority Action Items

### 🔴 CRITICAL (Must Fix Now)
1. Create comprehensive team name variant mapping
2. Fix `sca_passes_live` and `sca_take_ons` attribute names
3. Scrape and document actual xG attribute name
4. Implement multi-team player handling

### 🟠 HIGH (Fix Before Re-run)
5. Verify ALL other stat attribute names via scraping
6. Add debug logging to see what stats are actually extracted
7. Test against 2-3 teams to verify fixes work

### 🟡 MEDIUM (Data Quality)
8. Handle 0-minute players (allow but flag)
9. Filter to Premier League only matches
10. Add better error messages for debugging

---

**Next Steps**: 
1. Run comprehensive scrape of ALL match log tfoot rows for Arsenal
2. Document exact attribute names
3. Fix all issues
4. Re-run with debug logging enabled
5. Verify tactical stats are non-zero


