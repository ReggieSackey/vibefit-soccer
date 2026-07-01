# Quick Start: Import Premier League Data

## 🚀 Get Started in 5 Minutes

This guide will help you import real Premier League data with ~500 players and 20 teams.

---

## Step 1: Get Your API Key (2 minutes)

1. Go to: https://www.football-data.org/client/register
2. Fill out the form (name, email, usage description)
3. Check your email for the API key
4. Save it somewhere safe

---

## Step 2: Start Convex Dev Server

```bash
# Terminal 1: Keep this running
npx convex dev
```

Wait for it to show: `✓ Serving functions`

---

## Step 3: Import League Structure (1-2 minutes)

```bash
# Terminal 2: Run import commands
npx convex run imports/footballData:importLeagueStructure \
  --args '{"competitionCode": "PL", "season": "2024", "apiKey": "YOUR_API_KEY_HERE"}'
```

**What it does:**
- Creates 2024/25 Premier League season
- Imports 20 teams (Manchester United, Liverpool, Arsenal, etc.)
- Links teams to managers
- ~2 API requests

**Expected output:**
```
🏆 Importing PL structure...
✓ Competition: Premier League
✓ Season: 2024/2025
✓ Found 20 teams
  ✓ Manchester United
  ✓ Liverpool FC
  ✓ Arsenal FC
  ...
✅ League structure imported: 21 records
```

---

## Step 4: Import All Squads (2-3 minutes)

```bash
npx convex run imports/footballData:importAllSquads \
  --args '{"competitionCode": "PL", "season": "2024", "apiKey": "YOUR_API_KEY_HERE"}'
```

**What it does:**
- For each team, fetches current squad
- Imports ~500 players with real names, positions, DOB
- Creates profiles linked to teams
- ~20 API requests (rate-limited to 10/minute)

**Expected output:**
```
👥 Importing squads for PL...
Found 20 teams in database
  📥 Manchester United...
     Found 29 players
     ✓ Imported 29 players
  📥 Liverpool FC...
     Found 28 players
     ✓ Imported 28 players
  ...
✅ Squad import complete: 534 players
```

**Note:** This will take 2-3 minutes due to rate limiting (10 requests/minute).

---

## Step 5: Verify Data

### Check in Convex Dashboard

1. Open: https://dashboard.convex.dev
2. Navigate to your project → Data
3. Check tables:
   - `teams`: Should have 20 Premier League teams
   - `players`: Should have ~500 players
   - `profiles`: Should have ~500 profiles
   - `seasons`: Should have `2024/2025 Premier League`

### Test in Your App

```bash
# Start your Next.js app
npm run dev
```

1. Open: http://localhost:3000/clubs
2. You should see 20 Premier League teams
3. Click on "Manchester United"
4. You should see the full squad in the bench section
5. Search for players in the transfer market

---

## 🎉 Success!

You now have:
- ✅ 20 Premier League teams
- ✅ ~500 real players with metadata
- ✅ Players linked to their clubs
- ✅ Full squad for Manchester United (25+ players)
- ✅ Searchable transfer market

---

## What's Next?

### Option A: Add Performance Stats (Recommended)

The imported data has player metadata but no performance stats. To add real stats:

```bash
# Import StatsBomb data for 2020/21 season (most recent free data)
npx convex run imports/statsbomb:importSeason \
  --args '{"competitionId": 2, "seasonId": 44}'
```

This will:
- Add real match performance data
- Compute per90 metrics
- Generate vibe scores
- Takes 3-5 minutes

### Option B: Import More Leagues

```bash
# La Liga
npx convex run imports/footballData:importLeagueStructure \
  --args '{"competitionCode": "PD", "season": "2024", "apiKey": "YOUR_KEY"}'
  
npx convex run imports/footballData:importAllSquads \
  --args '{"competitionCode": "PD", "season": "2024", "apiKey": "YOUR_KEY"}'

# Serie A
npx convex run imports/footballData:importLeagueStructure \
  --args '{"competitionCode": "SA", "season": "2024", "apiKey": "YOUR_KEY"}'
  
npx convex run imports/footballData:importAllSquads \
  --args '{"competitionCode": "SA", "season": "2024", "apiKey": "YOUR_KEY"}'
```

**Available Leagues:**
- `PL` - Premier League (England)
- `PD` - La Liga (Spain)
- `SA` - Serie A (Italy)
- `BL1` - Bundesliga (Germany)
- `FL1` - Ligue 1 (France)
- `PPL` - Primeira Liga (Portugal)
- `DED` - Eredivisie (Netherlands)
- `ELC` - Championship (England)

### Option C: Set Up Weekly Updates

Add automatic squad updates every Monday:

```typescript
// convex/crons.ts
import { cronJobs } from "convex/server";
import { api } from "./_generated/api";

const crons = cronJobs();

crons.weekly(
  "update Premier League squads",
  { dayOfWeek: "monday", hourUTC: 3, minuteUTC: 0 },
  api.imports.footballData.importAllSquads,
  {
    competitionCode: "PL",
    season: "2024",
    apiKey: process.env.FOOTBALL_DATA_API_KEY!,
  }
);

export default crons;
```

---

## 🐛 Troubleshooting

### "API error: 403"
- Your API key is invalid or expired
- Get a new key from football-data.org

### "API error: 429"
- Rate limit exceeded
- Wait 1 minute and try again
- The rate limiter should handle this automatically

### "Season not found"
- Run `importLeagueStructure` before `importAllSquads`
- They must be run in order

### "No players showing in canvas"
- Check if teams imported: `npx convex run teams:list`
- Check if squad imported: `npx convex run teams:getSquad --args '{"teamId": "...", "seasonId": "..."}'`
- Make sure you're viewing the correct club URL

### "Players have no stats"
- Football-data.org only provides metadata (names, positions)
- Import StatsBomb data for performance metrics
- Or manually add metrics via dashboard

---

## 📊 Data Quality

After import, you'll have:

| Field | Provided by football-data.org | Quality |
|-------|------------------------------|---------|
| Player Name | ✅ | Excellent |
| Date of Birth | ✅ | Excellent |
| Position | ✅ | Good (single position) |
| Nationality | ✅ | Excellent |
| Team | ✅ | Excellent |
| Photo | ❌ | Not available |
| Performance Stats | ❌ | Use StatsBomb |
| Vibe Scores | ❌ | Computed from stats |

---

## 💡 Tips

1. **Save Your API Key**: Store it in `.env.local` for convenience
   ```bash
   echo "FOOTBALL_DATA_API_KEY=your_key" >> .env.local
   ```

2. **Import During Off-Hours**: Large imports use API quota
   - Import once, data stays in database
   - Update weekly during transfer windows

3. **Monitor Rate Limits**: Free tier = 10 requests/minute
   - Premier League = 22 requests total
   - Takes ~2-3 minutes (automatic rate limiting)

4. **Check Data Before Production**:
   - Test imports on development database first
   - Verify data quality in dashboard
   - Test club picker and canvas

5. **Combine Data Sources**:
   - football-data.org for structure (teams, players)
   - StatsBomb for performance (stats, metrics)
   - Best of both worlds!

---

## 📚 Further Reading

- [Full Strategy Guide](./FOOTBALL_DATA_STRATEGY.md) - Complete import strategy
- [API Documentation](https://docs.football-data.org/general/v4/index.html) - football-data.org API
- [Import Guide](./API_IMPORT_GUIDE.md) - General import documentation

---

**Ready to import?** Run the commands above and you'll have real Premier League data in minutes! 🎉

