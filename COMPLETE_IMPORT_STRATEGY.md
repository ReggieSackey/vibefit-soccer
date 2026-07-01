# Complete Import Strategy - All Realizations Incorporated

**Date:** October 14, 2025  
**Season:** 2025/2026 ONLY  
**Status:** Ready to Execute

---

## 🎯 What We've Learned & Fixed

### Issues Identified:
1. ❌ Manager data missing from teams/tactics
2. ❌ Foot preference all defaulting to "R"
3. ❌ Positions not normalized (DF, MF, FW too generic)
4. ❌ Some players with no external data
5. ❌ CSVs are incomplete - need direct FBRef scraping

### Solutions:
1. ✅ Created `managers` table in schema
2. ✅ FBRef scraping for foot data (verified: Bukayo Saka = L)
3. ✅ FBRef team IDs mapped for all 20 teams
4. ✅ Player matching with team validation
5. ✅ Direct scraping approach (NO CSVs)

---

## 📋 Complete Import Flow

### **STEP 1: Import Managers** (NEW)
**Source:** Football-data.org API  
**Data:** Coach name, nationality, DOB  
**Rate limit:** 20 teams = 20 requests × 7 sec = ~2.5 min

**What we get:**
```json
{
  "name": "Ruben Amorim",
  "nationality": "Portugal",
  "dob": "1985-01-27",
  "external": [{ "source": "football-data.org", "externalId": "123" }]
}
```

### **STEP 2: Import Teams**
**Source:** Football-data.org API  
**Data:** Team name, crest image, manager link  
**Rate limit:** Already fetched with managers

**What we get:**
```json
{
  "name": "Manchester United FC",
  "logoUrl": "https://crests.football-data.org/66.png",
  "managerId": "<manager_id>",
  "external": [{ "source": "football-data.org", "externalId": "66" }]
}
```

### **STEP 3: Scrape FBRef Team Pages**
**Source:** FBRef team squad pages  
**Data:** Player names + FBRef IDs  
**Rate limit:** 20 teams × 7 sec = ~2.5 min

**What we get:**
- List of all players per team
- FBRef player IDs
- Player names (canonical from FBRef)

### **STEP 4: Scrape FBRef Player Pages**
**Source:** Individual FBRef player pages  
**Data:** Foot, positions, height, weight, per90 stats  
**Rate limit:** ~350 players × 7 sec = ~41 min

**What we scrape from each player page:**
```
- Footed: Left/Right/Both
- Position: FW-MF (CM-WM)  [detailed positions]
- Height: 190cm
- Weight: 76kg
- Born: Date
- Nation: Country
- All per90 stats from tables
```

### **STEP 5: Match with Football-data.org**
**Source:** Football-data.org squads (already fetched)  
**Purpose:** Get player images

### **STEP 6: Create Player Records**
**Combined data from:**
- FBRef (primary): Name, foot, positions, stats, FBRef ID
- Football-data.org (enrichment): Player image, football-data ID

### **STEP 7: Create Profiles**
**Data:** Complete per90 stats from FBRef scraping

### **STEP 8: Generate Tactics**
**Data:** Formation frequencies + team style sliders (already have in team_styles.json)

---

## 🔄 Complete Import Script Structure

```typescript
1. Import Managers from football-data.org
   ├─ Fetch team data (includes coach)
   ├─ Create manager records
   └─ Store manager IDs

2. Import Teams with Manager Links
   ├─ Link to managers
   ├─ Store crest images
   └─ Store football-data IDs

3. Scrape FBRef Team Pages (20 teams)
   ├─ Get all player links
   ├─ Extract FBRef player IDs
   └─ Build player list per team

4. Scrape FBRef Player Pages (~350 players)
   ├─ Extract foot preference
   ├─ Extract detailed positions
   ├─ Extract height/weight
   ├─ Scrape all per90 stats
   └─ Build complete player data

5. Fetch Football-data.org Squads
   ├─ Get player metadata
   ├─ Match to FBRef players
   └─ Extract image URLs

6. Create Players
   ├─ FBRef data as primary
   ├─ Football-data enrichment
   ├─ Both external IDs stored
   └─ Complete metadata

7. Create Profiles
   ├─ Team assignment
   ├─ Complete per90 stats
   └─ Counting stats

8. Generate Tactics
   ├─ Link to managers
   ├─ Use FBRef formations
   └─ Use calculated sliders
```

---

## ⏱️ Time Estimates

| Stage | Requests | Rate Limit | Time |
|-------|----------|------------|------|
| Managers + Teams | 20 | 7 sec | ~2.5 min |
| FBRef Team Pages | 20 | 7 sec | ~2.5 min |
| FBRef Player Pages | 350 | 7 sec | ~41 min |
| Football-data Squads | 20 | 10/min | ~2 min |
| **TOTAL** | **410** | - | **~48 min** |

---

## 📊 Data Quality After Import

### Players:
```json
{
  "name": "Bukayo Saka",
  "foot": "L",  // ← From FBRef (accurate!)
  "positions": ["DF", "FW", "MF"],  // ← From FBRef (detailed)
  "dob": "2001-09-05",
  "nationality": "England",
  "image": "https://img.football-data.org/person/99813.jpg",
  "external": [
    { "source": "football-data.org", "externalId": "99813" },
    { "source": "fbref", "externalId": "bc7ddb5b" }
  ]
}
```

### Teams:
```json
{
  "name": "Manchester United FC",
  "managerId": "<ruben_amorim_id>",  // ← NEW: Link to manager
  "logoUrl": "https://crests.football-data.org/66.png",
  "external": [...]
}
```

### Managers:
```json
{
  "name": "Ruben Amorim",
  "nationality": "Portugal",
  "dob": "1985-01-27",
  "external": [{ "source": "football-data.org", "externalId": "..." }]
}
```

### Tactics:
```json
{
  "name": "Manchester United FC - 3-4-3 (2025/26)",
  "managerId": "<ruben_amorim_id>",  // ← NEW: Link to manager
  "formation": "3-4-3",
  "sliders": { "press": 0.45, "directness": 0.59, ... }
}
```

---

## ✅ What to Build

**Single comprehensive script:** `scripts/import-complete-2025-26.ts`

**Features:**
1. Scrapes FBRef directly (no CSVs)
2. Gets manager data from football-data.org
3. Creates managers table records
4. Links teams to managers
5. Links tactics to managers
6. Gets accurate foot data from FBRef
7. Gets detailed positions from FBRef
8. Stores both FBRef + football-data external IDs
9. Complete per90 stats from FBRef scraping
10. Full rate limiting (7 sec FBRef, 10/min football-data)

**Should I proceed to build this complete import script?**
