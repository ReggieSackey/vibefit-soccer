# VibeFit Soccer - Quick Start Guide

## Get Up and Running in 5 Minutes

### Step 1: Install Dependencies
```bash
npm install
```

### Step 2: Set Up Convex

If you haven't already, create a Convex project:
```bash
npx convex dev
```

This will:
1. Prompt you to log in (or create account)
2. Create a new Convex project
3. Generate the schema and types
4. Start the development server

### Step 3: Seed Test Data
```bash
npx convex run seed:seedAll
```

This creates:
- Rúben Amorim's 3-4-3 tactical system
- 3 sample players (Gyökeres, Rashford, Bruno)
- A 2024/25 Premier League season
- Sample profiles with realistic metrics
- A canvas with Gyökeres placed at CF

### Step 4: Verify the Data

Open your Convex dashboard:
```bash
npx convex dashboard
```

Navigate to "Data" and you should see:
- **tactics**: 1 record (Amorim 3-4-3)
- **players**: 3 records
- **seasons**: 1 record (2024/25 Premier League)
- **profiles**: 3 records
- **canvases**: 1 record

### Step 5: Test Queries

Create a simple test file to verify everything works:

**test.ts** (in your Next.js app):
```typescript
import { useQuery } from "convex/react";
import { api } from "../convex/_generated/api";

export function TestComponent() {
  // List all players
  const players = useQuery(api.players.list, {});
  
  // Get the Amorim tactic
  const tactics = useQuery(api.tactics.list, { managerId: "ruben_amorim" });
  
  // Get profiles for the season
  const seasons = useQuery(api.seasons.list, {});
  const seasonId = seasons?.[0]?._id;
  const profiles = useQuery(
    api.profiles.getBySeason, 
    seasonId ? { seasonId } : "skip"
  );
  
  return (
    <div>
      <h2>Players: {players?.length}</h2>
      <h2>Tactics: {tactics?.length}</h2>
      <h2>Profiles: {profiles?.length}</h2>
      
      {players?.map(p => (
        <div key={p._id}>{p.name} - {p.positions.join(", ")}</div>
      ))}
    </div>
  );
}
```

---

## Import Real Data (Optional)

### Option A: StatsBomb Open Data (Free, Event-Level)

```bash
# In your Convex dashboard or app
npx convex run imports/statsbomb:listCompetitions
```

This shows available competitions. Pick one and import:

```bash
npx convex run imports/statsbomb:importSeason '{"competitionId": 11, "seasonId": 90}'
```

This imports La Liga 2020/21 with full event data and computed metrics.

**Then compute z-scores:**
```bash
# Get the season ID from dashboard, then:
npx convex run metrics:computeZScoresForSeason '{"seasonId": "YOUR_SEASON_ID"}'
```

### Option B: football-data.org (Metadata Only)

1. Get a free API key: https://www.football-data.org/client/register
2. Set environment variable: `FOOTBALL_DATA_API_KEY=your_key`
3. Import:

```bash
npx convex run imports/footballData:importCompetition '{
  "competitionCode": "PL",
  "season": "2024",
  "apiKey": "YOUR_API_KEY"
}'
```

---

## Next Steps

### Phase 2: Build Vibe Tags
1. Create `convex/vibes/tags.ts` with vibe tag definitions
2. Implement metric→vibe scoring functions
3. Compute vibe vectors for all profiles

### Phase 3: Build Fit Calculator
1. Create `convex/fitness/calculator.ts`
2. Implement cosine similarity for role matching
3. Add tactic alignment scoring

### Phase 4: Add AI Prompts
1. Set up Vercel AI SDK in Next.js
2. Create intent parser
3. Connect to Convex queries
4. Stream narrative responses

### Phase 5: Build Canvas UI
1. Create React canvas component
2. Implement drag-and-drop
3. Visualize fit scores
4. Show synergy edges

---

## Useful Commands

```bash
# Start development
npx convex dev

# Run specific function
npx convex run functionName:functionName '{"arg": "value"}'

# View logs
npx convex logs

# Deploy to production
npx convex deploy

# Open dashboard
npx convex dashboard
```

---

## Common Issues

### "Table not found"
Run `npx convex dev` to regenerate schema from schema.ts

### "Cannot find module"
Make sure you're importing from the correct path:
```typescript
import { api } from "@/convex/_generated/api"; // Next.js with path alias
// or
import { api } from "../convex/_generated/api"; // Relative path
```

### Import fails with rate limit
StatsBomb: Wait a moment between large imports
football-data.org: Free tier is 10 req/min, use batching

---

## Architecture Reminder

```
User Input (Prompt)
    ↓
AI Parser (Phase 4)
    ↓
Convex Queries (Phase 1 ✅)
    ↓
Vibe Tags (Phase 2) → Fit Scores (Phase 3)
    ↓
Canvas Rendering (Phase 5)
```

**You are here:** ✅ Phase 1 Complete

---

## Help & Resources

- **Convex Docs**: https://docs.convex.dev
- **football-data.org**: https://www.football-data.org/documentation
- **StatsBomb**: https://github.com/statsbomb/open-data
- **Your Architecture Doc**: `/vibefit_context.md`
- **Phase 1 Summary**: `/convex/PHASE1_COMPLETE.md`

---

Happy building! 🚀⚽

