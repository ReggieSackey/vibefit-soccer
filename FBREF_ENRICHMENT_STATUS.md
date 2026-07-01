# FBRef Enrichment - In Progress

**Status:** Running  
**Started:** Now  
**Estimated Duration:** ~42 minutes  
**Rate Limiting:** 7 seconds between requests

---

## What's Being Enriched

### Data Being Added:
1. **FBRef Player IDs** - Added to `external` field with source="fbref"
2. **Foot Preference** - L/R/B from FBRef player pages (NOT football-data.org)
3. **Detailed Positions** - From FBRef (DF, MF, FW, GK + combinations)
4. **Height/Weight** - Physical attributes (if available)

### Process:
```
Stage 1: Scrape team pages (20 teams × 7 sec = ~2.5 min)
  └─> Extract player names + FBRef IDs

Stage 2: Match to database players
  └─> Link FBRef players to our database

Stage 3: Scrape individual players (~331 players × 7 sec = ~39 min)
  └─> Extract foot, positions, physical data
  └─> Update database
```

---

## Expected Results

### After Enrichment:
- ✅ 331 players with FBRef IDs
- ✅ ~95%+ players with correct foot preference
- ✅ All players with detailed positions
- ✅ Physical data for most players

### Example:
```
Before:
  Bukayo Saka
  - Foot: R (default)
  - Position: ["Right Winger"] (from football-data.org)
  - External: [{ source: "football-data.org", externalId: "99813" }]

After:
  Bukayo Saka
  - Foot: L (from FBRef scraping)
  - Position: ["DF", "FW", "MF"] (from FBRef)
  - External: [
      { source: "football-data.org", externalId: "99813" },
      { source: "fbref", externalId: "bc7ddb5b" }
    ]
```

---

## Monitoring Progress

Check the log file:
```bash
tail -f fbref-enrichment-log.txt
```

Check database status:
```bash
npx convex run admin/cleanSlate:getStats
```

Check a specific player (Bukayo Saka):
```bash
npx convex run players:searchByName '{"searchTerm": "Bukayo Saka"}'
```

---

## What Happens Next

After enrichment completes, we can:
1. ✅ Verify foot data is correct (Bukayo Saka should be "L")
2. ✅ Check FBRef IDs are stored
3. ✅ Validate positions are updated
4. ✅ Run fit calculations to ensure nothing broke

---

## Remaining Issues to Address

After enrichment, we still need to:
1. **Manager data** - Fetch from football-data.org and create managers table
2. **Position normalization** - Convert FBRef generic (DF, MF) to specific (LB, CM, etc.)
3. **Players with no external data** - Handle the 16 unmatched players

**Status:** Enrichment running... Check back in ~40 minutes!

