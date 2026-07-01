ch it # API Data Import Guide

## 🌐 Real Data Integration

Currently, VibeFit Soccer uses **seeded test data**. However, the full API import infrastructure is already built and ready to use!

---

## 📊 Available Data Sources

### **1. StatsBomb Open Data (FREE - Recommended)**

**What it provides:**
- Event-level match data
- Real player statistics from actual matches
- xG, progressive passes, aerial duels, pressures, etc.
- No API key required!

**How to use:**

```bash
# 1. See available competitions
npx convex run imports/statsbomb:listCompetitions

# Example output:
# La Liga (competitionId: 11, seasonId: 90 for 2020/21)
# Premier League (competitionId: 2, seasonId: 44 for 2020/21)
# FA Women's Super League (competitionId: 37)

# 2. Import a full season (takes 3-5 minutes)
npx convex run imports/statsbomb:importSeason \
  --args '{"competitionId": 11, "seasonId": 90}'

# This will:
# ✅ Import ~400 players from La Liga 2020/21
# ✅ Calculate real per90 metrics from match events
# ✅ Create profiles with actual statistics
# ✅ Replace test data with production data
```

**Available Competitions:**
- La Liga: `competitionId: 11`
- Premier League: `competitionId: 2`
- FA Women's Super League: `competitionId: 37`
- World Cup: `competitionId: 43`

---

### **2. football-data.org (Requires API Key)**

**What it provides:**
- Player metadata (names, DOB, positions)
- Team/squad information
- Current season data
- More leagues than StatsBomb

**Setup:**

1. Get free API key: https://www.football-data.org/client/register
2. Add to `.env.local`:
```bash
FOOTBALL_DATA_API_KEY=your_key_here
```

3. Import data:
```bash
# List competitions
npx convex run imports/footballData:listCompetitions \
  --args '{"apiKey": "YOUR_KEY"}'

# Import Premier League
npx convex run imports/footballData:importCompetition \
  --args '{"competitionCode": "PL", "season": "2024", "apiKey": "YOUR_KEY"}'
```

---

## 🔄 Switching from Test Data to Real Data

### **Option A: Quick Start with StatsBomb (Recommended)**

```bash
# 1. Clear existing test data (optional)
npx convex run seedTeams:clearTeams

# 2. Import La Liga 2020/21 season
npx convex run imports/statsbomb:importSeason \
  --args '{"competitionId": 11, "seasonId": 90}'

# 3. Create teams and link imported players
# You'll need to create a new seed script that:
# - Identifies teams from the imported data
# - Creates team records
# - Links players to teams via teamId
```

### **Option B: Hybrid Approach**

Keep test data for development, add real data for specific leagues:

```bash
# Keep existing seed data
# Import additional leagues
npx convex run imports/statsbomb:importSeason \
  --args '{"competitionId": 2, "seasonId": 44}'  # Premier League
```

---

## 🛠️ Creating a Real Data Seed Script

Here's a script to import StatsBomb data and create teams:

**File: `convex/seedRealData.ts`**

```typescript
import { mutation } from "./_generated/server";

export const importLaLiga = mutation({
  args: {},
  handler: async (ctx) => {
    // 1. Get season
    const season = await ctx.db
      .query("seasons")
      .filter((q) => q.eq(q.field("comp"), "La Liga"))
      .first();
    
    if (!season) {
      throw new Error("La Liga season not found. Import from StatsBomb first.");
    }
    
    // 2. Get all profiles for this season
    const profiles = await ctx.db
      .query("profiles")
      .withIndex("by_season", (q) => q.eq("seasonId", season._id))
      .collect();
    
    console.log(`Found ${profiles.length} players from La Liga`);
    
    // 3. Create teams (you'd need to identify which teams from the data)
    // StatsBomb doesn't provide team info directly, so you'd need to:
    // - Manually create team records
    // - Or use football-data.org API to get team metadata
    // - Then link players to teams
    
    return {
      season: season.year,
      players: profiles.length,
    };
  },
});
```

---

## 🎯 Recommended Approach

### **For Development/Testing:**
✅ Keep using seeded test data (fast, reliable)

### **For Production/Demo:**
1. **Import StatsBomb data** for real statistics
2. **Use football-data.org** for current season player metadata
3. **Create team mappings** manually or via script
4. **Link players to teams** using external IDs

---

## 📈 Data Pipeline Architecture

```
External API → Action (fetch) → Transform → Mutation (persist) → Database
```

### **Example: Complete Import Flow**

```typescript
// 1. Import players from StatsBomb
const statsResult = await convex.action(
  api.imports.statsbomb.importSeason,
  { competitionId: 11, seasonId: 90 }
);
// Result: 400 players with real per90 stats

// 2. Import team metadata from football-data.org
const teamsResult = await convex.action(
  api.imports.footballData.importCompetition,
  { competitionCode: "PD", season: "2020", apiKey }
);
// Result: Team names, badges, squad lists

// 3. Link players to teams
// Match by player names (fuzzy matching)
// Update profiles with teamId

// 4. You now have:
// ✅ Real player statistics
// ✅ Team structure
// ✅ Squad management
// ✅ Full club picker flow
```

---

## 🚀 Quick Import Command

**To replace test data with real La Liga data:**

```bash
# Terminal 1 - Keep Convex running
npx convex dev

# Terminal 2 - Import data
npx convex run imports/statsbomb:importSeason \
  --args '{"competitionId": 11, "seasonId": 90}'

# Wait 3-5 minutes for import to complete
# Then manually create teams and link players
```

---

## 🐛 Troubleshooting

### **"No data returned"**
- Check internet connection
- StatsBomb GitHub might be down
- Try a different competition

### **"Players not in clubs"**
- You need to create team records
- Link players to teams via `teamId` field
- Run a custom seed script to do this mapping

### **"Too slow"**
- StatsBomb processes match events (slow but accurate)
- Use `limit` parameter to import fewer players
- Cache data and reuse

---

## 💡 Future Enhancement: Automated Import

You could create a UI button to trigger imports:

```typescript
// app/admin/page.tsx
const importData = useAction(api.imports.statsbomb.importSeason);

<button onClick={() => importData({ competitionId: 11, seasonId: 90 })}>
  Import La Liga Data
</button>
```

---

## 📊 Data Quality Comparison

| Source | Players | Stats Quality | Speed | Cost |
|--------|---------|---------------|-------|------|
| Test Seed | 7 | Fictional | Instant | Free |
| StatsBomb | 400+ | Real (2020/21) | 3-5 min | Free |
| football-data.org | 1000+ | Metadata only | 1-2 min | Free tier |

---

**The infrastructure is production-ready! You just need to decide when to switch from test data to real data.** 🚀

