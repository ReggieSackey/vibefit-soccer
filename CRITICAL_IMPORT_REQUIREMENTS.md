# CRITICAL Import Requirements - MUST READ

## 🚨 CRITICAL POINTS

### 1. **SEASON FOCUS: 2025-2026 ONLY**
- **Current date:** October 2025
- **Target season:** 2025/26 Premier League
- **Historical data:** Will be imported in FUTURE phase - NOT now
- **Action:** Delete ALL 2024/25 data immediately

### 2. **IMAGES ARE MANDATORY**
- **Player images:** MUST come from football-data.org API
- **Team images:** MUST come from football-data.org API
- **Format:** Store image URLs in database
- **Fallback:** If image not available, use placeholder

### 3. **NAME NORMALIZATION IS CRITICAL**
- **Team names:** MUST normalize between FBRef and football-data.org
- **Player names:** MUST have fuzzy matching with team validation
- **Weekly updates:** Normalization must work repeatedly without breaking

### 4. **RATE LIMITS MUST BE RESPECTED**
- **Football-data.org:** 10 requests/minute (FREE tier)
- **FBRef:** No API - file-based only
- **Implementation:** Rate limiter already exists in `convex/imports/footballData.ts`

---

## Football-data.org API - Image Retrieval

### Team Images

**API Response Structure:**
```json
{
  "id": 66,
  "name": "Manchester United FC",
  "shortName": "Man United",
  "tla": "MUN",
  "crest": "https://crests.football-data.org/66.png",  // ← TEAM IMAGE
  "address": "Sir Matt Busby Way Manchester M16 0RA",
  "website": "http://www.manutd.com",
  "founded": 1878,
  "clubColors": "Red / White",
  "venue": "Old Trafford"
}
```

**Storage:**
```typescript
// Team schema
{
  _id: Id<"teams">,
  name: "Manchester United FC",
  image: "https://crests.football-data.org/66.png",  // ← Store this
  external: [{
    source: "football-data.org",
    externalId: "66"
  }]
}
```

### Player Images

**API Response Structure:**
```json
{
  "id": 44,
  "name": "Bruno Fernandes",
  "firstName": "Bruno Miguel",
  "lastName": "Borges Fernandes",
  "dateOfBirth": "1994-09-08",
  "nationality": "Portugal",
  "position": "Midfielder",
  "shirtNumber": 8,
  // NOTE: Player images are NOT directly in API response
  // They come from the squad endpoint or must be constructed
}
```

**Image URL Pattern:**
```typescript
// Football-data.org does NOT provide direct player image URLs
// Options:
// 1. Use placeholder service
// 2. Use external player image API (e.g., transfermarkt, fotmob)
// 3. Manual import for key players

const PLAYER_IMAGE_PLACEHOLDER = `https://ui-avatars.com/api/?name=${encodeURIComponent(playerName)}&size=200&background=random`;
```

---

## Team Name Normalization

### FBRef → Football-data.org → Database

**The Problem:**
```
FBRef:              Football-data.org:    Database (Canonical):
"Manchester Utd"    "Manchester United FC" → "Manchester United FC"
"Spurs"             "Tottenham Hotspur FC" → "Tottenham Hotspur FC"
"Newcastle Utd"     "Newcastle United FC"  → "Newcastle United FC"
"Nott'ham Forest"   "Nottingham Forest FC" → "Nottingham Forest FC"
```

**Solution: Master Normalization Map**

```typescript
// convex/imports/teamNameMap.ts

export const TEAM_NAME_NORMALIZATION = {
  // FBRef name → Canonical name
  fbref: {
    "Manchester Utd": "Manchester United FC",
    "Manchester City": "Manchester City FC",
    "Tottenham": "Tottenham Hotspur FC",
    "Spurs": "Tottenham Hotspur FC",
    "Newcastle Utd": "Newcastle United FC",
    "Newcastle": "Newcastle United FC",
    "West Ham": "West Ham United FC",
    "Nott'ham Forest": "Nottingham Forest FC",
    "Nottingham": "Nottingham Forest FC",
    "Wolves": "Wolverhampton Wanderers FC",
    "Brighton": "Brighton & Hove Albion FC",
    "Crystal Palace": "Crystal Palace FC",
    "Bournemouth": "AFC Bournemouth",
    "Ipswich Town": "Ipswich Town FC",
    "Leicester City": "Leicester City FC",
    "Everton": "Everton FC",
    "Fulham": "Fulham FC",
    "Brentford": "Brentford FC",
    "Chelsea": "Chelsea FC",
    "Arsenal": "Arsenal FC",
    "Liverpool": "Liverpool FC",
    "Aston Villa": "Aston Villa FC",
    "Leeds United": "Leeds United FC",
    "Southampton": "Southampton FC",
  },
  
  // Football-data.org name → Canonical name
  footballData: {
    "Manchester United FC": "Manchester United FC", // Already canonical
    "Manchester City FC": "Manchester City FC",
    "Tottenham Hotspur FC": "Tottenham Hotspur FC",
    "Newcastle United FC": "Newcastle United FC",
    "West Ham United FC": "West Ham United FC",
    "Nottingham Forest FC": "Nottingham Forest FC",
    "Wolverhampton Wanderers FC": "Wolverhampton Wanderers FC",
    "Brighton & Hove Albion FC": "Brighton & Hove Albion FC",
    "Crystal Palace FC": "Crystal Palace FC",
    "AFC Bournemouth": "AFC Bournemouth",
    "Ipswich Town FC": "Ipswich Town FC",
    "Leicester City FC": "Leicester City FC",
    "Everton FC": "Everton FC",
    "Fulham FC": "Fulham FC",
    "Brentford FC": "Brentford FC",
    "Chelsea FC": "Chelsea FC",
    "Arsenal FC": "Arsenal FC",
    "Liverpool FC": "Liverpool FC",
    "Aston Villa FC": "Aston Villa FC",
    "Leeds United FC": "Leeds United FC",
    "Southampton FC": "Southampton FC",
  }
};

export function normalizeFBRefTeam(fbrefName: string): string {
  return TEAM_NAME_NORMALIZATION.fbref[fbrefName] || fbrefName;
}

export function normalizeFootballDataTeam(fdName: string): string {
  return TEAM_NAME_NORMALIZATION.footballData[fdName] || fdName;
}

// For matching: get all possible variations
export function getTeamVariations(canonicalName: string): string[] {
  const variations: string[] = [canonicalName];
  
  // Add FBRef variations
  Object.entries(TEAM_NAME_NORMALIZATION.fbref).forEach(([fbref, canonical]) => {
    if (canonical === canonicalName) {
      variations.push(fbref);
    }
  });
  
  // Add football-data variations
  Object.entries(TEAM_NAME_NORMALIZATION.footballData).forEach(([fd, canonical]) => {
    if (canonical === canonicalName) {
      variations.push(fd);
    }
  });
  
  return [...new Set(variations)]; // Remove duplicates
}
```

---

## Player Name Matching Algorithm

### Enhanced with Team Validation

```typescript
// convex/imports/playerNameMatcher.ts

interface PlayerMatchResult {
  matched: boolean;
  confidence: number; // 0-1
  footballDataPlayer?: FootballDataPlayer;
  matchReason: string;
}

export function matchPlayer(
  fbrefName: string,
  fbrefTeamRaw: string,
  footballDataPlayers: FootballDataPlayer[]
): PlayerMatchResult {
  
  // 1. Normalize team names first
  const fbrefTeam = normalizeFBRefTeam(fbrefTeamRaw);
  
  // 2. Filter to same team only
  const sameTeamPlayers = footballDataPlayers.filter(p =>
    normalizeFootballDataTeam(p.team) === fbrefTeam
  );
  
  if (sameTeamPlayers.length === 0) {
    return { 
      matched: false, 
      confidence: 0, 
      matchReason: `No players from ${fbrefTeam} in football-data.org` 
    };
  }
  
  // 3. Exact name match (highest confidence)
  const exactMatch = sameTeamPlayers.find(p => 
    p.name.toLowerCase() === fbrefName.toLowerCase()
  );
  if (exactMatch) {
    return { 
      matched: true, 
      confidence: 1.0, 
      footballDataPlayer: exactMatch,
      matchReason: "Exact name match"
    };
  }
  
  // 4. Substring match (one contains the other)
  const substringMatch = sameTeamPlayers.find(p => {
    const pLower = p.name.toLowerCase();
    const fbLower = fbrefName.toLowerCase();
    return pLower.includes(fbLower) || fbLower.includes(pLower);
  });
  if (substringMatch) {
    return { 
      matched: true, 
      confidence: 0.85, 
      footballDataPlayer: substringMatch,
      matchReason: `Substring match: "${fbrefName}" ↔ "${substringMatch.name}"`
    };
  }
  
  // 5. Last name match (common for Brazilian players)
  const fbrefLastName = fbrefName.split(' ').pop()?.toLowerCase();
  const lastNameMatch = sameTeamPlayers.find(p => {
    const pLastName = p.name.split(' ').pop()?.toLowerCase();
    return fbrefLastName === pLastName && fbrefLastName && fbrefLastName.length > 3;
  });
  if (lastNameMatch) {
    return { 
      matched: true, 
      confidence: 0.75, 
      footballDataPlayer: lastNameMatch,
      matchReason: `Last name match: "${fbrefLastName}"`
    };
  }
  
  // 6. Levenshtein distance (fuzzy match)
  const fuzzyMatches = sameTeamPlayers
    .map(p => ({
      player: p,
      distance: levenshteinDistance(
        p.name.toLowerCase(), 
        fbrefName.toLowerCase()
      )
    }))
    .filter(m => m.distance <= 3) // Max 3 character difference
    .sort((a, b) => a.distance - b.distance);
    
  if (fuzzyMatches.length > 0) {
    const bestMatch = fuzzyMatches[0];
    return { 
      matched: true, 
      confidence: 0.65, 
      footballDataPlayer: bestMatch.player,
      matchReason: `Fuzzy match (distance: ${bestMatch.distance}): "${fbrefName}" ↔ "${bestMatch.player.name}"`
    };
  }
  
  // 7. No match found
  return { 
    matched: false, 
    confidence: 0,
    matchReason: `No match for "${fbrefName}" in ${fbrefTeam} squad`
  };
}

// Levenshtein distance implementation
function levenshteinDistance(str1: string, str2: string): number {
  const len1 = str1.length;
  const len2 = str2.length;
  const matrix: number[][] = [];
  
  for (let i = 0; i <= len1; i++) {
    matrix[i] = [i];
  }
  
  for (let j = 0; j <= len2; j++) {
    matrix[0][j] = j;
  }
  
  for (let i = 1; i <= len1; i++) {
    for (let j = 1; j <= len2; j++) {
      const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,      // deletion
        matrix[i][j - 1] + 1,      // insertion
        matrix[i - 1][j - 1] + cost // substitution
      );
    }
  }
  
  return matrix[len1][len2];
}
```

---

## Rate Limiting Strategy

### Football-data.org Rate Limiter (Already Implemented)

```typescript
// From convex/imports/footballData.ts (lines 34-58)

class RateLimiter {
  private requestTimes: number[] = [];
  
  constructor(private maxPerMinute: number = 10) {}
  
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
      console.log(`⏳ Rate limit: waiting ${Math.round(waitTime/1000)}s`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
    
    this.requestTimes.push(Date.now());
    return await fn();
  }
}

// Global instance
const rateLimiter = new RateLimiter(10);

// Usage
const teamData = await rateLimiter.throttle(() => 
  fetchFromAPI(`/teams/${teamId}`, apiKey)
);
```

### FBRef (No Rate Limiting Needed)
- FBRef data is **file-based** (CSV/JSON)
- No API calls = No rate limiting needed
- Just read local files

---

## Complete Import Flow with Images & Normalization

### Step-by-Step Process

```typescript
// STEP 1: Delete all data (2024/25 and old 2025/26)
await deleteAllPlayers();
await deleteAllProfiles();
await deleteAllTeams();
await deleteAllTactics();
await deleteOldSeasons(); // Remove 2024/25

// STEP 2: Ensure 2025/26 season exists
const season = await ensureSeason({
  comp: "Premier League",
  year: "2025/2026"
});

// STEP 3: Import teams from football-data.org (with images)
const fdTeams = await fetchFootballDataTeams("PL", apiKey);

for (const fdTeam of fdTeams) {
  const canonicalName = normalizeFootballDataTeam(fdTeam.name);
  
  await createTeam({
    name: canonicalName,
    league: "Premier League",
    season: "2025/2026",
    image: fdTeam.crest, // ← TEAM IMAGE
    external: [{
      source: "football-data.org",
      externalId: fdTeam.id.toString()
    }]
  });
}

// STEP 4: Parse FBRef data (all 366 players)
const fbrefPlayers = parseFBRefFiles({
  standard: "data/fbref/2025-26/epl/standard.csv",
  shooting: "data/fbref/2025-26/epl/shooting.csv",
  passing: "data/fbref/2025-26/epl/passing.csv",
  per90: "data/fbref/2025-26/epl/profiles.per90.json"
});

// STEP 5: Fetch football-data.org squads for each team
const fdSquads = {};
for (const team of teams) {
  const fdId = team.external.find(e => e.source === "football-data.org").externalId;
  
  // Rate limited
  const squadData = await rateLimiter.throttle(() =>
    fetchFromAPI(`/teams/${fdId}`, apiKey)
  );
  
  fdSquads[team.name] = squadData.squad;
}

// STEP 6: Match and import players
for (const fbrefPlayer of fbrefPlayers) {
  const canonicalTeam = normalizeFBRefTeam(fbrefPlayer.team);
  const fdSquad = fdSquads[canonicalTeam];
  
  // Match player
  const match = matchPlayer(
    fbrefPlayer.name,
    fbrefPlayer.team,
    fdSquad
  );
  
  // Create player record
  const player = await createPlayer({
    name: fbrefPlayer.name, // Use FBRef name as canonical
    dob: fbrefPlayer.birthYear,
    nationality: fbrefPlayer.nation,
    positions: match.matched 
      ? match.footballDataPlayer.positions 
      : [normalizeFBRefPosition(fbrefPlayer.position)],
    foot: match.matched 
      ? match.footballDataPlayer.foot 
      : "R", // Default
    image: match.matched
      ? getPlayerImageURL(match.footballDataPlayer.id) // ← PLAYER IMAGE
      : PLAYER_IMAGE_PLACEHOLDER,
    external: match.matched ? [{
      source: "football-data.org",
      externalId: match.footballDataPlayer.id.toString()
    }] : []
  });
  
  // Create profile with stats
  await createProfile({
    playerId: player._id,
    seasonId: season._id,
    teamId: getTeamId(canonicalTeam),
    metrics: {
      totals: fbrefPlayer.totals,
      per90: fbrefPlayer.per90 || calculatePer90(fbrefPlayer.totals)
    }
  });
  
  console.log(`✅ ${fbrefPlayer.name} (${canonicalTeam})`);
  console.log(`   Match: ${match.matchReason} (confidence: ${match.confidence})`);
}

// STEP 7: Generate team tactics
for (const team of teams) {
  const tactics = await generateTeamTactics(team._id, season._id);
  console.log(`✅ Generated tactics for ${team.name}`);
}

// STEP 8: Validate
const validation = await runValidationSuite();
console.log(validation.report);
```

---

## Player Image URL Strategy

### Option 1: Football-data.org (if available)
```typescript
// Check if football-data.org provides player images
// As of v4 API, direct URLs may not be available
const playerImageUrl = `https://img.football-data.org/players/${playerId}.png`;
```

### Option 2: UI Avatars (Placeholder)
```typescript
const PLAYER_IMAGE_PLACEHOLDER = (name: string) =>
  `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&size=200&background=random&color=fff`;
```

### Option 3: External Service (Future)
```typescript
// Consider integrating with:
// - Transfermarkt
// - FotMob
// - ESPN
// (Requires separate API access)
```

---

## Validation Checklist

### Pre-Import Validation
- [ ] Verify 2025/26 season focus (NO 2024/25 data)
- [ ] Check FBRef files exist and are from 2025/26
- [ ] Verify football-data.org API key is valid
- [ ] Test rate limiter functionality

### During Import Validation
- [ ] All 20 Premier League teams imported with images
- [ ] All 366 FBRef players imported
- [ ] Player-to-football-data matching rate >75%
- [ ] All players have positions (even if default)
- [ ] Team name normalization working correctly

### Post-Import Validation
- [ ] Zero 2024/25 season data remains
- [ ] All teams have crest images
- [ ] Players have images (or placeholders)
- [ ] Manchester United fit calculations work
- [ ] All validation checks pass

---

## Critical Reminders

### 1. SEASON: 2025/26 ONLY
```typescript
// ALWAYS check season
if (season.year !== "2025/2026") {
  throw new Error("WRONG SEASON! Must be 2025/2026");
}

// ALWAYS delete 2024/25
await deleteAllDataForSeason("2024/2025");
```

### 2. IMAGES: Required Fields
```typescript
// Team
if (!team.image) {
  console.warn(`⚠️ Team ${team.name} missing image`);
}

// Player
if (!player.image) {
  player.image = PLAYER_IMAGE_PLACEHOLDER(player.name);
}
```

### 3. NORMALIZATION: Test Thoroughly
```typescript
// Test cases
assert(normalizeFBRefTeam("Manchester Utd") === "Manchester United FC");
assert(normalizeFBRefTeam("Spurs") === "Tottenham Hotspur FC");
assert(normalizeFootballDataTeam("Manchester United FC") === "Manchester United FC");
```

### 4. RATE LIMITS: Always Respect
```typescript
// ALWAYS use rate limiter for football-data.org
await rateLimiter.throttle(() => fetchFromAPI(...));

// NEVER make bare fetch calls
// ❌ await fetch("https://api.football-data.org/..."); // WRONG
// ✅ await rateLimiter.throttle(() => fetch(...)); // CORRECT
```

---

## Next Steps

1. **Implement team name normalization map** → `convex/imports/teamNameMap.ts`
2. **Implement player name matcher** → `convex/imports/playerNameMatcher.ts`
3. **Update football-data import** → Add image extraction
4. **Create clean slate script** → With all above components
5. **Test with dry-run** → Validate before committing
6. **Full import** → All 20 teams, 366 players
7. **Validate** → Check all criteria pass

**REMEMBER: October 2025, 2025/26 season ONLY!**

