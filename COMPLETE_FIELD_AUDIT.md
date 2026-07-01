# COMPLETE FIELD AUDIT - V2 Script vs Actual FBRef HTML

**Date**: October 15, 2025  
**Source**: Bukayo Saka's actual FBRef player page (2025-2026 season)  
**Purpose**: Validate EVERY SINGLE field the V2 script scrapes

---

## 📊 **TABLE 1: STANDARD STATS** (`stats_standard_dom_lg`)

### **Available in FBRef HTML** (41 attributes):
```
year_id, age, team, country, comp_level, lg_finish,
games, games_starts, minutes, minutes_90s,
goals, assists, goals_assists, goals_pens,
pens_made, pens_att,
cards_yellow, cards_red,
xg, npxg, xg_assist, npxg_xg_assist,
progressive_carries, progressive_passes, progressive_passes_received,
goals_per90, assists_per90, goals_assists_per90, goals_pens_per90, goals_assists_pens_per90,
xg_per90, xg_assist_per90, xg_xg_assist_per90, npxg_per90, npxg_xg_assist_per90,
matches
```

### **What V2 Script Looks For**:
| V2 Script Looks For | FBRef HTML Has | Status | Line in V2 |
|---------------------|----------------|--------|------------|
| `minutes` | ✅ `minutes` | ✅ MATCH | 633 |
| `games` | ✅ `games` | ✅ MATCH | 635 |
| `goals` | ✅ `goals` | ✅ MATCH | 636 |
| `assists` | ✅ `assists` | ✅ MATCH | 637 |
| `cards_yellow` | ✅ `cards_yellow` | ✅ MATCH | 638 |
| `cards_red` | ✅ `cards_red` | ✅ MATCH | 639 |
| `xg` | ✅ `xg` | ✅ MATCH | 640 |
| `npxg` | ✅ `npxg` | ✅ MATCH | 641 |
| `goals_per90` | ✅ `goals_per90` | ✅ MATCH | 643 |
| `assists_per90` | ✅ `assists_per90` | ✅ MATCH | 644 |
| `xg_per90` | ✅ `xg_per90` | ✅ MATCH | 645 |

**VERDICT**: ✅ **ALL STANDARD STATS MATCH PERFECTLY**

---

## 📊 **TABLE 2: SHOOTING STATS** (`stats_shooting_dom_lg`)

### **Available in FBRef HTML** (27 attributes):
```
year_id, age, team, country, comp_level, lg_finish, minutes_90s,
goals,
shots, shots_on_target, shots_on_target_pct,
shots_per90, shots_on_target_per90,
goals_per_shot, goals_per_shot_on_target,
average_shot_distance, shots_free_kicks,
pens_made, pens_att,
xg, npxg, npxg_per_shot, xg_net, npxg_net,
matches
```

### **What V2 Script Looks For**:
| V2 Script Looks For | FBRef HTML Has | Status | Line in V2 |
|---------------------|----------------|--------|------------|
| `shots` | ✅ `shots` | ✅ MATCH | 658 |
| `shots_on_target` | ✅ `shots_on_target` | ✅ MATCH | 659 |
| `shots_per90` | ✅ `shots_per90` | ✅ MATCH | 660 |
| `shots_on_target_per90` | ✅ `shots_on_target_per90` | ✅ MATCH | 661 |

**VERDICT**: ✅ **ALL SHOOTING STATS MATCH PERFECTLY**

---

## 📊 **TABLE 3: PASSING STATS** (`stats_passing_dom_lg`)

### **Available in FBRef HTML** (36 attributes):
```
year_id, age, team, country, comp_level, lg_finish, minutes_90s,
passes_completed, passes, passes_pct,
passes_total_distance, passes_progressive_distance,
passes_completed_short, passes_short, passes_pct_short,
passes_completed_medium, passes_medium, passes_pct_medium,
passes_completed_long, passes_long, passes_pct_long,
assists, xg_assist, pass_xa, xg_assist_net,
assisted_shots,
passes_into_final_third, passes_into_penalty_area, crosses_into_penalty_area,
progressive_passes,
matches
```

### **What V2 Script Looks For**:
| V2 Script Looks For | FBRef HTML Has | Status | Line in V2 |
|---------------------|----------------|--------|------------|
| `passes` | ✅ `passes` | ✅ MATCH | 674 |
| `passes_completed` | ✅ `passes_completed` | ✅ MATCH | 675 |
| `passes_progressive` | ❌ FBRef: `progressive_passes` | ❌ **MISMATCH** | 676 |
| `assisted_shots` | ✅ `assisted_shots` | ✅ MATCH | 677 |
| `passes_pct` | ✅ `passes_pct` | ✅ MATCH | 679 |
| `passes_per90` | ❓ NOT IN HTML | ⚠️ **MISSING** | 680 |
| `passes_progressive_per90` | ❓ NOT IN HTML | ⚠️ **MISSING** | 681 |

**VERDICT**: ⚠️ **2 ISSUES FOUND**
1. ❌ Script looks for `passes_progressive` but HTML has `progressive_passes`
2. ⚠️ Per90 passing stats not in this table

---

## 📊 **TABLE 4: DEFENSE STATS** (`stats_defense_dom_lg`)

### **Available in FBRef HTML** (27 attributes):
```
year_id, age, team, country, comp_level, lg_finish, minutes_90s,
tackles, tackles_won,
tackles_def_3rd, tackles_mid_3rd, tackles_att_3rd,
challenge_tackles, challenges, challenge_tackles_pct, challenges_lost,
blocks, blocked_shots, blocked_passes,
interceptions, tackles_interceptions,
clearances, errors,
matches
```

### **What V2 Script Looks For**:
| V2 Script Looks For | FBRef HTML Has | Status | Line in V2 |
|---------------------|----------------|--------|------------|
| `tackles` | ✅ `tackles` | ✅ MATCH | 695 |
| `interceptions` | ✅ `interceptions` | ✅ MATCH | 696 |
| `blocks` | ✅ `blocks` | ✅ MATCH | 697 |
| `clearances` | ✅ `clearances` | ✅ MATCH | 698 |
| `tackles_per90` | ❓ NOT IN HTML | ⚠️ **MISSING** | 700 |
| `interceptions_per90` | ❓ NOT IN HTML | ⚠️ **MISSING** | 701 |

**VERDICT**: ⚠️ **Per90 defense stats not in this table**

---

## 📊 **TABLE 5: POSSESSION STATS** (`stats_possession_dom_lg`) 🔴 CRITICAL

### **Available in FBRef HTML** (34 attributes):
```
year_id, age, team, country, comp_level, lg_finish, minutes_90s,
touches, touches_def_pen_area, touches_def_3rd, touches_mid_3rd, touches_att_3rd, touches_att_pen_area, touches_live_ball,
take_ons, take_ons_won, take_ons_won_pct, take_ons_tackled, take_ons_tackled_pct,
carries, carries_distance, carries_progressive_distance, progressive_carries,
carries_into_final_third, carries_into_penalty_area,
miscontrols, dispossessed,
passes_received, progressive_passes_received,
matches
```

### **What V2 Script Looks For**:
| V2 Script Looks For | FBRef HTML Has | Status | Line in V2 |
|---------------------|----------------|--------|------------|
| `touches` | ✅ `touches` | ✅ MATCH | 714 |
| `take_ons_won` | ✅ `take_ons_won` | ✅ **MATCH!** | 715 |
| `progressive_carries` | ✅ `progressive_carries` | ✅ MATCH | 716 |
| `touches_per90` | ❓ NOT IN HTML | ⚠️ **MISSING** | 718 |
| `take_ons_won_per90` | ❓ NOT IN HTML | ⚠️ **MISSING** | 719 |

**VERDICT**: ✅ **Total stats match!** But per90 stats not in table

**IMPORTANT**: `take_ons_won` IS correct! So why are dribbles = 0?

---

## 📊 **TABLE 6: GCA STATS** (`stats_gca_dom_lg`)

### **Available in FBRef HTML** (28 attributes):
```
year_id, age, team, country, comp_level, lg_finish, minutes_90s,
sca, sca_per90,
sca_passes_live, sca_passes_dead, sca_take_ons, sca_shots, sca_fouled, sca_defense,
gca, gca_per90,
gca_passes_live, gca_passes_dead, gca_take_ons, gca_shots, gca_fouled, gca_defense,
matches
```

### **What V2 Script Looks For**:
| V2 Script Looks For | FBRef HTML Has | Status | Line in V2 |
|---------------------|----------------|--------|------------|
| `sca` | ✅ `sca` | ✅ MATCH | 732 |
| `gca` | ✅ `gca` | ✅ MATCH | 733 |
| `sca_per90` | ✅ `sca_per90` | ✅ MATCH | 735 |
| `gca_per90` | ✅ `gca_per90` | ✅ MATCH | 736 |

**VERDICT**: ✅ **ALL GCA STATS MATCH PERFECTLY**

---

## ⚠️ **CRITICAL FINDING: PER90 STATS ISSUE**

### **The Problem**:
FBRef player tables have **TOTALS only**, NOT per90 stats (except for a few):

**Tables WITH per90**:
- ✅ Standard: has goals_per90, assists_per90, xg_per90
- ✅ GCA: has sca_per90, gca_per90

**Tables WITHOUT per90**:
- ❌ Shooting: has shots_per90, but stored separately
- ❌ Passing: NO per90 stats
- ❌ Defense: NO per90 stats  
- ❌ Possession: NO per90 stats (including take_ons_won_per90!)

### **Why This Matters**:
V2 script tries to get per90 stats but many don't exist:
```typescript
// Line 680-681: These don't exist!
stats.per90.passes = parseFloat($row.find('[data-stat="passes_per90"]').text()) || 0;
stats.per90.progressivePasses = parseFloat($row.find('[data-stat="passes_progressive_per90"]').text()) || 0;

// Line 700-701: These don't exist!
stats.per90.tackles = parseFloat($row.find('[data-stat="tackles_per90"]').text()) || 0;
stats.per90.interceptions = parseFloat($row.find('[data-stat="interceptions_per90"]').text()) || 0;

// Line 718-719: These don't exist!
stats.per90.touches = parseFloat($row.find('[data-stat="touches_per90"]').text()) || 0;
stats.per90.dribbles = parseFloat($row.find('[data-stat="take_ons_won_per90"]').text()) || 0;
```

**Result**: All these per90 stats = 0 (not found)

---

## 🔧 **REQUIRED FIXES**

### **FIX #1: progressive_passes naming** (Line 676)
```typescript
// CURRENT (WRONG):
stats.totals.progressivePasses = parseInt($row.find('[data-stat="passes_progressive"]').text()) || 0;

// SHOULD BE:
stats.totals.progressivePasses = parseInt($row.find('[data-stat="progressive_passes"]').text()) || 0;
```

### **FIX #2: Calculate missing per90 stats** (Multiple lines)

Instead of trying to scrape non-existent per90 stats, **CALCULATE them**:

```typescript
// After scraping all totals, calculate per90 ourselves:
const minutes = stats.totals.minutes;
const mins90 = minutes / 90;

if (mins90 > 0) {
  // Calculate per90 for stats that don't have them
  stats.per90.passes = stats.totals.passes / mins90;
  stats.per90.progressivePasses = stats.totals.progressivePasses / mins90;
  stats.per90.tackles = stats.totals.tackles / mins90;
  stats.per90.interceptions = stats.totals.interceptions / mins90;
  stats.per90.touches = stats.totals.touches / mins90;
  stats.per90.dribbles = stats.totals.dribbles / mins90;
}
```

### **FIX #3: Why dribbles = 0**

**GOOD NEWS**: `take_ons_won` is CORRECT! ✅

**The issue**: Per90 version doesn't exist in HTML, so `take_ons_won_per90` returns 0.

**But**: The TOTAL (`take_ons_won`) should be working! Let me check if table selector is wrong...

---

## 🔍 **TABLE SELECTOR VALIDATION**

V2 script uses:
```typescript
$('table[id^="stats_possession"] tbody tr').each(...)
```

This should match: `stats_possession_dom_lg` ✅

So the table IS being found. The issue is:
1. ✅ `take_ons_won` (total) should work
2. ❌ `take_ons_won_per90` doesn't exist → must calculate

---

## 📋 **COMPLETE AUDIT RESULTS**

### **✅ CORRECT (No changes needed)**:
- Standard stats: ALL 11 fields
- Shooting stats: ALL 4 fields
- Passing stats: 4/6 fields correct
- Defense stats: 4/4 totals correct
- Possession stats: 3/3 totals correct (including take_ons_won!)
- GCA stats: ALL 4 fields

### **❌ WRONG (Must fix)**:
1. **Line 676**: `passes_progressive` → should be `progressive_passes`

### **⚠️ MISSING (Must calculate)**:
2. **Line 680**: `passes_per90` → doesn't exist, must calculate
3. **Line 681**: `passes_progressive_per90` → doesn't exist, must calculate
4. **Line 700**: `tackles_per90` → doesn't exist, must calculate
5. **Line 701**: `interceptions_per90` → doesn't exist, must calculate
6. **Line 718**: `touches_per90` → doesn't exist, must calculate
7. **Line 719**: `take_ons_won_per90` → doesn't exist, must calculate

---

## 🎯 **SUMMARY**

**Total Issues**: 7
- **1 wrong field name** (progressive_passes)
- **6 missing per90 stats** (need to calculate)

**Good news**: The attribute names are mostly correct! The issue is FBRef doesn't provide per90 versions of many stats, so we need to calculate them ourselves from totals ÷ (minutes/90).

---

## 📝 **RECOMMENDATION**

After import completes:

1. **Fix Line 676**: Change `passes_progressive` to `progressive_passes`
2. **Add calculation block** after all scraping to compute per90 stats
3. **Re-run import** or create update script to recalculate per90 stats

**For now**: Let import finish. Totals will be correct, per90 will be mostly 0 (except the few that exist like goals_per90, sca_per90).


