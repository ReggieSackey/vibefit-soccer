# MEGA ENRICHMENT SCRIPT - COMPLETE SPECIFICATION

## WHAT IT MUST DO

### 1. Player Stats Scraping (from FBRef player pages)
- Find row where `year_id` includes current season (e.g., "2025-2026")
- Extract from "stats_standard" table:
  - `minutes`, `games` (appearances), `goals`, `assists`, `cards_yellow`, `cards_red`
  - `goals_per90`, `assists_per90`
- Extract DOB, height, weight, foot, positions, imageUrl (already working)

### 2. Formation Frequency (from FBRef team match log)
- Scrape all matches for the season
- Count formation occurrences
- Determine most frequent formation
- Store in/out possession shapes

### 3. Detailed Tactical Sliders (from FBRef team match logs)
- Scrape ALL categories: defense, shooting, passing, passing_types, gca, possession, misc
- Aggregate totals from tfoot
- Calculate granular sliders with nested objects:
  ```
  {
    press: calculated,
    directness: calculated,
    width: calculated,
    pressing: { high, mid, low, success },
    attack: { shotVolume, shotQuality, accuracy, xG, crosses, throughBalls },
    buildup: { passCompletion, totalPasses, progressive, longPasses, intoFinalThird, intoPenaltyArea },
    creativity: { sca, gca, scaPasses, scaDribbles },
    defense: { tackles, tacklesWon, blocks, interceptions, clearances }
  }
  ```

### 4. Team Updates
- Set `shortName` from football-data.org
- Set `tacticId` to link team to its tactic

### 5. League Corrections
- Move Leicester, Ipswich, Southampton to Championship
- Add Sunderland, Leeds, Burnley to Premier League

## EXECUTION ORDER
1. Update existing teams (league corrections, short names)
2. Add promoted teams (with managers, tactics)
3. For ALL teams (existing + new):
   a. Scrape formation frequency
   b. Scrape ALL match log categories
   c. Calculate detailed sliders
   d. Update tactic with formations + sliders
   e. For each player:
      - Scrape player page
      - Extract ALL stats from 2025-2026 row
      - Update player + profile

## SUCCESS CRITERIA
- All 20 PL teams in correct league
- All teams have shortName
- All teams have tacticId linking to their tactic
- All tactics have correct formation (not just 4-3-3)
- All tactics have detailed sliders (not just 0.5)
- All tactics have inPossessionShape and outOfPossessionShape
- All players have dob, height, weight, imageUrl
- All profiles have complete stats (minutes, appearances, goals, assists, per90s, yellows, reds)
