# Football-Data.org Integration Strategy

## 📋 Table of Contents
1. [API Overview](#api-overview)
2. [Rate Limits & Throttling](#rate-limits--throttling)
3. [Initial Database Seeding](#initial-database-seeding)
4. [Match Day Updates](#match-day-updates)
5. [Data Architecture](#data-architecture)
6. [Implementation Plan](#implementation-plan)
7. [Code Examples](#code-examples)

---

## 🌐 API Overview

### Football-Data.org v4 API
- **Documentation**: https://docs.football-data.org/general/v4/index.html
- **Base URL**: `https://api.football-data.org/v4`
- **Authentication**: `X-Auth-Token` header
- **Free Tier**: 10 requests/minute
- **Response Format**: JSON (flat structures in v4)

### Key Resources

| Resource | Endpoint | What It Provides |
|----------|----------|------------------|
| **Competition** | `/competitions/{code}` | League metadata, current season |
| **Teams** | `/competitions/{code}/teams` | All teams in a competition |
| **Team Squad** | `/teams/{id}` | Player roster with metadata |
| **Matches** | `/competitions/{code}/matches` | Fixtures and results |
| **Person** | `/persons/{id}` | Player details, career stats |

### Available Competitions (Free Tier)

| League | Code | Teams | Coverage |
|--------|------|-------|----------|
| Premier League | `PL` | 20 | Full |
| La Liga | `PD` | 20 | Full |
| Serie A | `SA` | 20 | Full |
| Bundesliga | `BL1` | 18 | Full |
| Ligue 1 | `FL1` | 18 | Full |
| Eredivisie | `DED` | 18 | Full |
| Primeira Liga | `PPL` | 18 | Full |
| Championship | `ELC` | 24 | Full |
| Champions League | `CL` | Varies | Limited |
| Europa League | `EC` | Varies | Limited |
| World Cup | `WC` | 32 | Full |

---

## ⚡ Rate Limits & Throttling

### Free Tier Constraints
- **10 requests/minute**
- **~500 requests/day** (practical limit)
- **No commercial use**

### Smart Request Strategy

```typescript
// Request Budget Calculator
function calculateRequestBudget(league: string): number {
  const TEAMS_PER_LEAGUE = {
    PL: 20, PD: 20, SA: 20, BL1: 18, FL1: 18
  };
  
  const requests = {
    competition: 1,        // Get league info
    teams: 1,              // Get all teams
    squads: TEAMS_PER_LEAGUE[league], // Each team's squad
  };
  
  return Object.values(requests).reduce((a, b) => a + b, 0);
}

// Example: Premier League = 1 + 1 + 20 = 22 requests
// At 10 req/min = ~2.5 minutes to import full league
```

### Rate Limiting Implementation

```typescript
class RateLimiter {
  private queue: Array<() => Promise<any>> = [];
  private requestTimes: number[] = [];
  private readonly maxPerMinute = 10;
  
  async throttle<T>(fn: () => Promise<T>): Promise<T> {
    // Remove requests older than 1 minute
    const now = Date.now();
    this.requestTimes = this.requestTimes.filter(
      time => now - time < 60000
    );
    
    // Wait if we've hit the limit
    if (this.requestTimes.length >= this.maxPerMinute) {
      const oldestRequest = this.requestTimes[0];
      const waitTime = 60000 - (now - oldestRequest);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
    
    // Execute request
    this.requestTimes.push(Date.now());
    return await fn();
  }
}
```

---

## 🌱 Initial Database Seeding

### Phase 1: Import League Structure (1-2 minutes)

**Goal**: Create teams and basic season data

```bash
# Step 1: Import Premier League teams
npx convex run imports/footballData:importLeagueStructure \
  --args '{"competitionCode": "PL", "season": "2024", "apiKey": "YOUR_KEY"}'

# What it does:
# 1. Fetch competition metadata (1 request)
# 2. Fetch all teams (1 request)
# 3. Create season record
# 4. Create team records with metadata
# 5. Link teams to tactics (if manager matched)
```

**Data Created**:
- 1 Season record (`2024/25 Premier League`)
- 20 Team records (Manchester United, Liverpool, etc.)
- Teams linked to tactics (based on manager IDs)

### Phase 2: Import Squad Data (2-3 minutes)

**Goal**: Get all players with metadata

```bash
# Step 2: Import all squads
npx convex run imports/footballData:importAllSquads \
  --args '{"competitionCode": "PL", "season": "2024", "apiKey": "YOUR_KEY"}'

# What it does:
# 1. For each team, fetch squad (20 requests)
# 2. Create player records with external IDs
# 3. Create profile records (basic, no metrics yet)
# 4. Link players to teams via teamId
```

**Data Created**:
- ~500 Player records (name, DOB, positions, foot)
- ~500 Profile records (linked to teams and season)
- External ID mappings for future updates

**Request Count**: 20 teams = 20 requests (~2 minutes at 10/min)

### Phase 3: Enrich with StatsBomb Metrics (3-5 minutes)

**Goal**: Add real performance data to profiles

```bash
# Step 3: Import StatsBomb data for metrics
npx convex run imports/statsbomb:enrichProfiles \
  --args '{"competitionId": 2, "seasonId": 44}'

# What it does:
# 1. Match players by name (fuzzy matching)
# 2. Process match events to compute per90 stats
# 3. Update profiles with real metrics
# 4. Generate initial vibe scores
```

**Data Updated**:
- Profile metrics (totals, per90)
- Z-scores (after full season processed)
- Vibe vectors (basic)

---

## 🔄 Match Day Updates

### Strategy: Smart Incremental Updates

Instead of re-importing everything, update only what changed:

### Option A: Weekly Squad Updates (Recommended)

Run once per week during transfer windows:

```typescript
// convex/imports/footballData.ts
export const updateSquads = action({
  args: {
    competitionCode: v.string(),
    apiKey: v.string(),
  },
  handler: async (ctx, args) => {
    // 1. Get all teams in competition
    const teams = await ctx.runQuery(api.teams.list, {
      league: getLeagueName(args.competitionCode)
    });
    
    // 2. For each team, fetch current squad
    for (const team of teams) {
      const externalId = team.external?.find(
        e => e.source === "football-data.org"
      )?.externalId;
      
      if (!externalId) continue;
      
      // Fetch latest squad (respecting rate limits)
      const squadData = await fetchFromAPI(
        `/teams/${externalId}`,
        args.apiKey
      );
      
      // 3. Update players (create new, mark departures)
      await syncSquad(ctx, team._id, squadData.squad);
      
      // Rate limit: wait 6 seconds between requests
      await sleep(6000);
    }
  }
});
```

**Frequency**: Weekly during transfer windows, monthly otherwise  
**Requests**: 20 teams = 20 requests (~2 minutes)

### Option B: Match Result Updates (After Each Matchday)

After matches, update only performance data:

```typescript
export const updateMatchday = action({
  args: {
    competitionCode: v.string(),
    matchday: v.number(),
    apiKey: v.string(),
  },
  handler: async (ctx, args) => {
    // 1. Fetch matches for this matchday
    const matches = await fetchFromAPI(
      `/competitions/${args.competitionCode}/matches?matchday=${args.matchday}`,
      args.apiKey
    );
    
    // 2. For each finished match, trigger StatsBomb import
    // (if available) or update basic stats
    for (const match of matches.matches) {
      if (match.status === 'FINISHED') {
        await updateMatchStats(ctx, match);
      }
    }
  }
});
```

**Frequency**: After each matchday (weekly during season)  
**Requests**: 1 request per matchday

### Option C: Real-time Match Updates (Advanced)

For live match tracking:

```typescript
// Poll for live matches
export const updateLiveMatches = action({
  handler: async (ctx, args) => {
    // Get today's matches
    const matches = await fetchFromAPI(
      `/matches?date=TODAY`,
      args.apiKey
    );
    
    // Filter to live matches
    const live = matches.matches.filter(
      m => m.status === 'IN_PLAY'
    );
    
    // Update each live match
    for (const match of live) {
      await updateLiveMatch(ctx, match);
    }
  }
});
```

**Frequency**: Every 5 minutes during match time (cron job)  
**Requests**: 1 request per update cycle

---

## 🏗️ Data Architecture

### Database Flow

```
Football-Data.org API
        ↓
   [Action Layer]
   - Fetch data
   - Rate limit
   - Transform
        ↓
  [Mutation Layer]
   - Upsert players
   - Upsert profiles
   - Link teams
        ↓
    [Database]
   - players
   - teams
   - profiles
   - seasons
```

### External ID Mapping

**Critical for updates**: Always use external IDs to avoid duplicates

```typescript
// Player external mapping
{
  _id: "convex_id_123",
  name: "Bruno Fernandes",
  external: [
    {
      source: "football-data.org",
      externalId: "3748"
    },
    {
      source: "statsbomb",
      externalId: "5503"
    }
  ]
}
```

This allows us to:
- Update players from multiple sources
- Avoid duplicate players
- Track player transfers between teams

### Profile Versioning

Each season gets a new profile:

```typescript
// Bruno's 2023/24 season at Man United
{
  playerId: "bruno_id",
  teamId: "man_utd_id",
  seasonId: "2023_24_id",
  metrics: { /* 2023/24 stats */ }
}

// Bruno's 2024/25 season at Man United
{
  playerId: "bruno_id",
  teamId: "man_utd_id",
  seasonId: "2024_25_id",
  metrics: { /* 2024/25 stats */ }
}
```

---

## 📅 Implementation Plan

### Week 1: Setup & Initial Import

**Day 1-2**: Update Import Infrastructure
- [ ] Update `footballData.ts` for v4 API
- [ ] Add rate limiter class
- [ ] Add squad sync function
- [ ] Test with single team

**Day 3-4**: Bulk Import
- [ ] Import Premier League structure
- [ ] Import all squads
- [ ] Verify data quality
- [ ] Test club picker with real data

**Day 5**: Enrich with Metrics
- [ ] Run StatsBomb enrichment
- [ ] Compute z-scores
- [ ] Generate initial vibes
- [ ] Test canvas with real players

### Week 2: Update Automation

**Day 1-2**: Scheduled Updates
- [ ] Create Convex cron jobs
- [ ] Weekly squad update
- [ ] Matchday result update
- [ ] Error handling & logging

**Day 3-4**: Admin UI
- [ ] Import trigger buttons
- [ ] Progress indicators
- [ ] Error display
- [ ] Manual refresh options

**Day 5**: Testing & Monitoring
- [ ] Test full update cycle
- [ ] Monitor rate limits
- [ ] Check data consistency
- [ ] Document processes

---

## 💻 Code Examples

### Complete Import Script

```typescript
// convex/imports/footballData.ts

import { action } from "../_generated/server";
import { v } from "convex/values";
import { api } from "../_generated/api";

const API_BASE = "https://api.football-data.org/v4";
const SOURCE = "football-data.org";

// Rate limiter instance
const rateLimiter = new RateLimiter(10); // 10 req/min

/**
 * PHASE 1: Import League Structure
 * Creates teams and season
 */
export const importLeagueStructure = action({
  args: {
    competitionCode: v.string(), // "PL", "PD", etc.
    season: v.string(),           // "2024"
    apiKey: v.string(),
  },
  handler: async (ctx, args) => {
    // 1. Get competition info
    const competition = await rateLimiter.throttle(() =>
      fetch(`${API_BASE}/competitions/${args.competitionCode}`, {
        headers: { "X-Auth-Token": args.apiKey }
      }).then(r => r.json())
    );
    
    // 2. Create season
    const seasonId = await ctx.runMutation(api.seasons.upsertByYearComp, {
      year: `${args.season}/${parseInt(args.season) + 1}`,
      comp: competition.name,
    });
    
    // 3. Get teams
    const teamsData = await rateLimiter.throttle(() =>
      fetch(`${API_BASE}/competitions/${args.competitionCode}/teams?season=${args.season}`, {
        headers: { "X-Auth-Token": args.apiKey }
      }).then(r => r.json())
    );
    
    // 4. Create team records
    const teamIds = [];
    for (const team of teamsData.teams) {
      const teamId = await ctx.runMutation(api.teams.upsertByExternalId, {
        source: SOURCE,
        externalId: team.id.toString(),
        name: team.name,
        shortName: team.shortName || team.tla,
        league: competition.name,
        country: team.area.name,
        logoUrl: team.crest,
      });
      teamIds.push(teamId);
    }
    
    return {
      success: true,
      season: seasonId,
      teams: teamIds.length,
    };
  },
});

/**
 * PHASE 2: Import All Squads
 * Creates players and profiles
 */
export const importAllSquads = action({
  args: {
    competitionCode: v.string(),
    season: v.string(),
    apiKey: v.string(),
  },
  handler: async (ctx, args) => {
    // 1. Get all teams in competition
    const teamsData = await rateLimiter.throttle(() =>
      fetch(`${API_BASE}/competitions/${args.competitionCode}/teams?season=${args.season}`, {
        headers: { "X-Auth-Token": args.apiKey }
      }).then(r => r.json())
    );
    
    let totalPlayers = 0;
    
    // 2. For each team, import squad
    for (const team of teamsData.teams) {
      console.log(`Importing ${team.name}...`);
      
      // Fetch team with squad
      const teamData = await rateLimiter.throttle(() =>
        fetch(`${API_BASE}/teams/${team.id}`, {
          headers: { "X-Auth-Token": args.apiKey }
        }).then(r => r.json())
      );
      
      // Get our team ID
      const ourTeam = await ctx.runQuery(api.teams.list, {
        league: teamsData.competition.name
      });
      const ourTeamId = ourTeam.find(t => 
        t.external?.some(e => e.externalId === team.id.toString())
      )?._id;
      
      if (!ourTeamId) {
        console.error(`Team not found: ${team.name}`);
        continue;
      }
      
      // Import each player
      for (const player of teamData.squad || []) {
        await importPlayer(ctx, player, ourTeamId, args.season);
        totalPlayers++;
      }
    }
    
    return {
      success: true,
      players: totalPlayers,
    };
  },
});

/**
 * Helper: Import single player
 */
async function importPlayer(
  ctx: any,
  player: any,
  teamId: string,
  season: string
) {
  // 1. Create/update player record
  const playerId = await ctx.runMutation(api.players.upsertByExternalId, {
    source: SOURCE,
    externalId: player.id.toString(),
    name: player.name,
    dob: player.dateOfBirth || undefined,
    foot: normalizeFoot(player.foot),
    positions: player.position ? [normalizePosition(player.position)] : ["Unknown"],
  });
  
  // 2. Get season ID
  const seasons = await ctx.runQuery(api.seasons.list, {});
  const seasonId = seasons.find(s => s.year.startsWith(season))?._id;
  
  if (!seasonId) return;
  
  // 3. Create profile (basic, no metrics yet)
  await ctx.runMutation(api.profiles.upsert, {
    playerId,
    seasonId,
    teamId,
    metrics: {
      totals: {
        minutes: 0,
        appearances: 0,
        goals: 0,
        assists: 0,
      },
      per90: {},
    },
  });
}

/**
 * PHASE 3: Weekly Squad Updates
 * Run as cron job
 */
export const weeklySquadUpdate = action({
  args: {
    competitionCode: v.string(),
    apiKey: v.string(),
  },
  handler: async (ctx, args) => {
    // Re-import squads to catch transfers
    return await ctx.runAction(api.imports.footballData.importAllSquads, {
      competitionCode: args.competitionCode,
      season: new Date().getFullYear().toString(),
      apiKey: args.apiKey,
    });
  },
});

/**
 * Normalize position from football-data.org to our format
 */
function normalizePosition(position: string): string {
  const mapping: Record<string, string> = {
    "Goalkeeper": "GK",
    "Defence": "CB",
    "Left-Back": "LB",
    "Right-Back": "RB",
    "Centre-Back": "CB",
    "Defensive Midfield": "CDM",
    "Central Midfield": "CM",
    "Attacking Midfield": "CAM",
    "Left Midfield": "LM",
    "Right Midfield": "RM",
    "Left Winger": "LW",
    "Right Winger": "RW",
    "Centre-Forward": "CF",
    "Offence": "CF",
  };
  
  return mapping[position] || position;
}

function normalizeFoot(foot?: string): "L" | "R" | "B" {
  if (!foot) return "R";
  const f = foot.toLowerCase();
  if (f.includes("left")) return "L";
  if (f.includes("right")) return "R";
  if (f.includes("both")) return "B";
  return "R";
}

/**
 * Rate Limiter Class
 */
class RateLimiter {
  private requestTimes: number[] = [];
  
  constructor(private maxPerMinute: number) {}
  
  async throttle<T>(fn: () => Promise<T>): Promise<T> {
    const now = Date.now();
    
    // Remove requests older than 1 minute
    this.requestTimes = this.requestTimes.filter(
      time => now - time < 60000
    );
    
    // Wait if at limit
    if (this.requestTimes.length >= this.maxPerMinute) {
      const oldestRequest = this.requestTimes[0];
      const waitTime = 60000 - (now - oldestRequest) + 100; // +100ms buffer
      console.log(`Rate limit: waiting ${waitTime}ms`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
    
    this.requestTimes.push(Date.now());
    return await fn();
  }
}
```

### Convex Cron Jobs

```typescript
// convex/crons.ts

import { cronJobs } from "convex/server";
import { api } from "./_generated/api";

const crons = cronJobs();

// Update squads every Monday at 3am
crons.weekly(
  "update Premier League squads",
  { dayOfWeek: "monday", hourUTC: 3, minuteUTC: 0 },
  api.imports.footballData.weeklySquadUpdate,
  {
    competitionCode: "PL",
    apiKey: process.env.FOOTBALL_DATA_API_KEY!,
  }
);

// Update matchday results every Tuesday at 2am (after weekend matches)
crons.weekly(
  "update match results",
  { dayOfWeek: "tuesday", hourUTC: 2, minuteUTC: 0 },
  api.imports.footballData.updateMatchday,
  {
    competitionCode: "PL",
    apiKey: process.env.FOOTBALL_DATA_API_KEY!,
  }
);

export default crons;
```

---

## 🎯 Recommended Workflow

### Initial Setup (One-time)

```bash
# 1. Get API key from football-data.org
# 2. Add to environment
echo "FOOTBALL_DATA_API_KEY=your_key" >> .env.local

# 3. Import Premier League
npx convex run imports/footballData:importLeagueStructure \
  --args '{"competitionCode": "PL", "season": "2024", "apiKey": "YOUR_KEY"}'

# 4. Import all squads (takes ~2 minutes)
npx convex run imports/footballData:importAllSquads \
  --args '{"competitionCode": "PL", "season": "2024", "apiKey": "YOUR_KEY"}'

# 5. You now have 20 teams with ~500 players!
```

### Ongoing Maintenance

```bash
# Weekly: Update squads (catches transfers)
npx convex run imports/footballData:weeklySquadUpdate \
  --args '{"competitionCode": "PL", "apiKey": "YOUR_KEY"}'

# Or set up cron job to run automatically
```

### Testing Your Import

```bash
# Check how many players imported
npx convex run teams:getSquad \
  --args '{"teamId": "MANCHESTER_UNITED_ID", "seasonId": "SEASON_ID"}'

# Should return ~25 players with real names
```

---

## 🚨 Error Handling

### Common Issues

**Rate Limit Exceeded**
```typescript
// Error: 429 Too Many Requests
// Solution: Increase delay in rate limiter
rateLimiter = new RateLimiter(8); // Reduce to 8 req/min for safety
```

**Player Not Found**
```typescript
// Some players may not have all data
// Always check for nulls
if (!player.dateOfBirth) {
  console.warn(`Missing DOB for ${player.name}`);
}
```

**Team Not Linked**
```typescript
// If team import failed, players won't link
// Run importLeagueStructure again
```

---

## 📊 Success Metrics

After successful import, you should have:

- ✅ **20 teams** in Premier League
- ✅ **~500 players** with real names
- ✅ **500 profiles** linked to teams
- ✅ **Manchester United** with 25+ players
- ✅ **Club picker** shows real teams
- ✅ **Canvas** shows real squad on bench
- ✅ **Transfer market** searchable

---

## 🔮 Future Enhancements

1. **Multi-league support**: Import multiple leagues
2. **Historical data**: Import past seasons
3. **Live match updates**: Real-time score tracking
4. **Player comparison**: Cross-league comparisons
5. **Transfer tracking**: Automatic player movement detection

---

## 📝 Notes

- Football-data.org provides **metadata only** (no performance stats)
- Use **StatsBomb** for actual performance metrics
- **Hybrid approach** works best: football-data.org for structure, StatsBomb for stats
- Free tier is sufficient for single league with weekly updates
- Consider upgrading to paid tier for multiple leagues or live updates

---

**Ready to start?** Get your API key and run the first import! 🚀

