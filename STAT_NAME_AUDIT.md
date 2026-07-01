# Complete Stat Name Audit - CSV vs HTML Scraping

**Purpose**: Document ALL differences between CSV column names and FBRef HTML data-stat attributes

---

## 📊 **CSV Column Names** (from profiles.per90.csv)

```
1.  player
2.  squad
3.  minutes
4.  prog_passes_per90
5.  key_passes_per90
6.  passes_final_third_per90
7.  passes_pen_area_per90
8.  crosses_pen_area_per90
9.  crosses_per90
10. switches_per90
11. through_balls_per90
12. tackles_per90
13. tackles_won_per90
14. Def 3rd_per90
15. Mid 3rd_per90
16. Att 3rd_per90
17. interceptions_per90
18. blocks_per90
19. clearances_per90
20. errors_per90
21. press_def_3rd_per90
22. press_mid_3rd_per90
23. press_att_3rd_per90
24. pressures_per90
25. pressures_success_per90
26. touches_total_per90
27. touches_def_3rd_per90
28. touches_mid_3rd_per90
29. touches_att_3rd_per90
30. touches_att_pen_per90
31. carries_per90
32. prog_carries_per90
33. carry_total_dist_per90
34. carry_prog_dist_per90
35. takeons_att_per90         ← DRIBBLES ATTEMPTED
36. takeons_succ_per90        ← DRIBBLES SUCCESSFUL (what we want!)
37. shots_per90
38. shots_on_target_per90
39. goals_per90
```

---

## 🔍 **What V2 Script Scrapes** (from player HTML pages)

### **Standard Stats** (table: `stats_standard`)
```typescript
'minutes'
'games' (appearances)
'goals'
'assists'
'cards_yellow'
'cards_red'
'xg'
'npxg'
'goals_per90'
'assists_per90'
'xg_per90'
```

### **Shooting Stats** (table: `stats_shooting`)
```typescript
'shots'
'shots_on_target'
'shots_per90'
'shots_on_target_per90'
```

### **Passing Stats** (table: `stats_passing`)
```typescript
'passes'
'passes_completed'
'passes_progressive'        ← CSV: prog_passes (no "ive" suffix in CSV totals)
'assisted_shots'            ← CSV calls this: key_passes
'passes_pct'
'passes_per90'
'passes_progressive_per90'  ← CSV: prog_passes_per90
```

### **Defense Stats** (table: `stats_defense`)
```typescript
'tackles'
'interceptions'
'blocks'
'clearances'
'tackles_per90'
'interceptions_per90'
```

### **Possession Stats** (table: `stats_possession`)
```typescript
'touches'
'take_ons_won'              ← ISSUE: CSV calls this takeons_succ (NO UNDERSCORES!)
'progressive_carries'
'touches_per90'
'take_ons_won_per90'        ← ISSUE: CSV: takeons_succ_per90
```

### **GCA Stats** (table: `stats_gca`)
```typescript
'sca'
'gca'
'sca_per90'
'gca_per90'
```

---

## ⚠️ **CRITICAL DIFFERENCES FOUND**

### **1. Dribbles - WRONG NAME!**

| Source | Total Stat | Per90 Stat |
|--------|-----------|------------|
| **CSV** | `takeons_succ` | `takeons_succ_per90` |
| **V2 Script** | `take_ons_won` | `take_ons_won_per90` |
| **Status** | ❌ MISMATCH | ❌ MISMATCH |

**Why this matters**: FBRef HTML might use the CSV naming (no underscores in "takeons"), so script finds nothing → all players show 0 dribbles.

---

### **2. Other Potential Issues**

| Stat | CSV Name | V2 Script Looks For | Match? |
|------|----------|---------------------|--------|
| Progressive Passes | `prog_passes_per90` | `passes_progressive_per90` | ❓ Need to verify |
| Progressive Carries | `prog_carries_per90` | `progressive_carries` (total) | ❓ Different forms |
| Key Passes | `key_passes_per90` | `assisted_shots` | ❓ Different names |

---

## 🎯 **RECOMMENDATION**

**After import completes**, investigate the dribbles issue:

### **Option A: Check actual FBRef HTML**
1. Visit a player page (e.g., Bruno Fernandes)
2. Inspect the possession stats table
3. Find the actual `data-stat` attribute name for dribbles
4. See if it's:
   - `takeons_succ` (matches CSV)
   - `take_ons_won` (what script uses)
   - Something else entirely

### **Option B: Check if table exists**
- FBRef might not have `stats_possession` table on all player pages
- Might be `stats_possession_dom_lg` or different ID
- Or might not exist for defenders/goalkeepers

### **Fix Needed** (after investigation):
```typescript
// Current (line 712, 716):
stats.totals.dribbles = parseInt($row.find('[data-stat="take_ons_won"]').text()) || 0;
stats.per90.dribbles = parseFloat($row.find('[data-stat="take_ons_won_per90"]').text()) || 0;

// Might need to be:
stats.totals.dribbles = parseInt($row.find('[data-stat="takeons_succ"]').text()) || 0;
stats.per90.dribbles = parseFloat($row.find('[data-stat="takeons_succ_per90"]').text()) || 0;

// OR check multiple variations:
const dribblesTotals = $row.find('[data-stat="take_ons_won"]').text() || 
                       $row.find('[data-stat="takeons_succ"]').text() || 
                       $row.find('[data-stat="successful_dribbles"]').text();
```

---

## 📋 **Summary for User**

### **About CSVs**:
- ✅ **NOT used by V2 script** - safe to delete
- ℹ️ Legacy from earlier approaches
- ℹ️ Old scripts (`import-fbref.ts`, `build-team-style.ts`) use them

### **About Dribbles = 0**:
- ⚠️ **Likely wrong stat name** in V2 script
- CSV shows: `takeons_succ_per90`
- V2 looks for: `take_ons_won_per90`
- **Fix needed after import** - investigate actual HTML attribute name

### **Next Steps**:
1. Let current import finish
2. Check if ANY players have dribbles > 0
3. If all 0: Investigate FBRef HTML to find correct attribute
4. Update V2 script with correct name
5. Re-import players only (quick) OR live with 0 dribbles for now

---

**The import is still valid** - dribbles being 0 won't break fit calculations or tactical data. It's just one missing stat that can be fixed later.
