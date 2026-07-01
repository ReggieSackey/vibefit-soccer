# Data Import Pipeline

## Architecture

The import pipeline uses **Convex actions** to fetch from external APIs, then calls **mutations** to persist data.

```
External API → Action (fetch & transform) → Mutation (persist) → Database
```

### Why Actions?
- Actions can make HTTP requests to external APIs
- Actions run on the Convex backend with node.js
- Actions can call mutations to persist data

### Pipeline Flow

1. **Action**: Fetch data from API
   - Handle authentication
   - Retry with backoff on failures
   - Rate limit requests

2. **Transform**: Normalize data
   - Standardize position names
   - Compute per90 metrics
   - Clean player names

3. **Mutation**: Upsert into database
   - Use our CRUD functions
   - Handle duplicates gracefully
   - Return import results

## Data Sources

### 1. football-data.org
**Purpose**: Player metadata, teams, competitions

**What we import**:
- Player identity (name, DOB, foot, positions)
- Season/competition structure
- Squad lists

**API Endpoints**:
- `/v4/competitions` - List competitions
- `/v4/competitions/{id}/teams` - Teams in competition
- `/v4/teams/{id}` - Team squad

**Rate Limits**: 10 requests/minute (free tier)

### 2. StatsBomb Open Data
**Purpose**: Event-level match data for metric computation

**What we import**:
- Match events (passes, shots, carries, pressures)
- Compute derived metrics (per90, percentiles)
- Generate initial profiles

**Data Format**: JSON files from GitHub repo
- `competitions.json` - Available competitions
- `matches/{comp_id}/{season_id}.json` - Matches
- `events/{match_id}.json` - Event stream

**Note**: StatsBomb is file-based (no API), so we can process in bulk

### 3. Future: FotMob (optional)
**Purpose**: Richer stats (xG, shot maps, ratings)

**Status**: Behind feature flag, experimental

## Implementation Status

### ✅ Completed
- Schema design
- CRUD operations for all tables
- Import types and utilities
- Normalization functions
- Retry/batch processing helpers

### 🚧 In Progress
- football-data.org importer action
- StatsBomb importer action

### 📋 Todo
- Z-score computation (needs full season data first)
- Vibe vector generation (Phase 2)
- Import progress UI (Phase 5)

## Usage Examples

### Import a Competition
```typescript
// From Next.js app
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";

const importCompetition = useMutation(api.imports.footballData.importCompetition);

await importCompetition({ competitionId: "PL" });
// Returns: { success: true, imported: 500, updated: 0, errors: [] }
```

### Import StatsBomb Season
```typescript
const importStatsBomb = useMutation(api.imports.statsbomb.importSeason);

await importStatsBomb({ 
  competition: "Premier League",
  season: "2023/24"
});
```

## Error Handling

All import actions return `ImportResult`:

```typescript
{
  success: boolean,
  imported: number,    // New records created
  updated: number,     // Existing records updated
  skipped: number,     // Already up-to-date
  errors: [            // Individual failures
    { item: "Player X", error: "Missing DOB" }
  ]
}
```

## Testing

Before importing production data:
1. Use `dryRun: true` option to validate
2. Test with small datasets first
3. Check for duplicate external IDs
4. Verify metric calculations

## Performance Considerations

- **Batch size**: 10-50 items per batch (rate limiting)
- **Delay**: 1000ms between batches (API friendly)
- **Caching**: Store raw API responses for re-processing
- **Indexes**: All foreign keys are indexed for fast lookups

## Next Steps

1. Implement football-data.org action (basic metadata)
2. Implement StatsBomb action (full metrics)
3. Create z-score computation (after full season import)
4. Build import UI with progress tracking

