# Goalkeeper Fit Implementation

## Overview

Goalkeepers are handled separately from outfield players in the VibeFit system. While formations define 10 outfield player roles, goalkeepers are evaluated based on how well their attributes match the team's tactical style.

## Implementation Complete ✅

### Files Created

1. **`convex/fitness/goalkeeperFit.ts`** - Core calculation logic
2. **`convex/fitness/calculateGoalkeeperFit.ts`** - Convex queries for database integration

### How It Works

#### 1. Tactical Dimensions

Goalkeeper fit is calculated across 4 tactical dimensions that map to the tactic sliders:

| Dimension | Tactic Slider | GK Metrics Used |
|-----------|--------------|-----------------|
| **Directness** | `directness` | `prog_passes_per90`, `passes_final_third_per90`, `carry_prog_dist_per90` |
| **Press** | `press` | `touches_def_3rd_per90`, `touches_mid_3rd_per90`, `clearances_per90`, `pressures_per90` |
| **Width** | `width` | `switches_per90`, `passes_final_third_per90` |
| **Risk** | `restDefenseRisk` | `carries_per90`, `carry_prog_dist_per90`, `errors_per90` |

#### 2. Calculation Logic

For each dimension:
- **High slider value** (>0.5) → Rewards high activity in that dimension
- **Low slider value** (<0.5) → Rewards conservative play in that dimension

Example:
- **High Directness (0.8)**: Rewards GKs with high progressive passes
- **Low Directness (0.3)**: Rewards GKs with conservative, short passing
- **High Press (0.7)**: Rewards sweeper-keepers with touches outside box
- **Low Press (0.3)**: Rewards traditional keepers who stay in box

#### 3. Final Fit Score

```typescript
totalFit = (directnessFit + pressFit + widthFit + riskFit) / 4
penalizedFit = applyMinutesPenalty(totalFit, minutes)
```

Minutes penalties (same as outfield players):
- < 300 min: 40% penalty
- 300-600 min: 20% penalty
- 600-900 min: 10% penalty
- 900+ min: No penalty

## Usage

### Query 1: Calculate Single Goalkeeper Fit

```typescript
npx convex run fitness/calculateGoalkeeperFit:calculateSingleGoalkeeperFit '{
  "playerId": "j97feh8abwdz8yvmgs9m1jdc117sdzpc",
  "tacticId": "jn72dbe11310rng415xe05991d7sadvw",
  "seasonId": "jh76d8z1p7wqpyyhkjav7g7vvd7sf7c1"
}'
```

**Returns:**
```json
{
  "playerId": "j97feh8abwdz8yvmgs9m1jdc117sdzpc",
  "playerName": "Jordan Pickford",
  "tacticName": "Manchester United FC - 3-4-3 (2025/26)",
  "fit": 0.464,
  "breakdown": {
    "directnessFit": 0.260,
    "pressFit": 0.933,
    "widthFit": 0.189,
    "riskFit": 0.679
  },
  "profile": "Traditional Goalkeeper",
  "minutes": 630,
  "per90Stats": {
    "prog_passes_per90": 0,
    "touches_def_3rd_per90": 44,
    "touches_outside_box": 2.43,
    "switches_per90": 0.29,
    "errors_per90": 0
  }
}
```

### Query 2: Calculate All Goalkeepers Fit

```typescript
npx convex run fitness/calculateGoalkeeperFit:calculateAllGoalkeepersFit '{
  "tacticId": "jn72dbe11310rng415xe05991d7sadvw",
  "seasonId": "jh76d8z1p7wqpyyhkjav7g7vvd7sf7c1"
}'
```

Returns all goalkeepers sorted by fit score (descending).

### Query 3: Get Best Goalkeeper for Tactic

```typescript
npx convex run fitness/calculateGoalkeeperFit:getBestGoalkeeperForTactic '{
  "tacticId": "jn72dbe11310rng415xe05991d7sadvw",
  "seasonId": "jh76d8z1p7wqpyyhkjav7g7vvd7sf7c1",
  "teamId": "js7ee8nq3pn57vexqvv1713k4d7sckjc"
}'
```

Returns the single best goalkeeper for the tactic (optionally filtered by team).

## Goalkeeper Profiles

The system automatically classifies goalkeepers into profiles based on their stats:

| Profile | Characteristics |
|---------|----------------|
| **Sweeper-Keeper (Progressive)** | High touches outside box + High progressive passes |
| **Sweeper-Keeper (Traditional)** | High touches outside box + Low progressive passes |
| **Ball-Playing Goalkeeper** | High progressive passes + Stays in box |
| **Traditional Goalkeeper** | Low progressive passes + Stays in box |
| **Balanced Goalkeeper** | Moderate in all areas |

## Example Results

### Jordan Pickford (Everton)
- **Fit**: 46.4%
- **Profile**: Traditional Goalkeeper
- **Breakdown**:
  - Directness: 26% (low progressive passing)
  - Press: 93% (good for medium press)
  - Width: 19% (limited wide distribution)
  - Risk: 68% (moderate risk-taking)

**Analysis**: Pickford is a traditional keeper who stays in his box (44 touches in def third, only 2.4 outside). He doesn't play progressive passes (0 per 90), which doesn't fit a direct style well. However, his positioning is excellent for a medium-press team.

## Integration with Formation Fit

### Current System
- **Outfield Players**: Fit calculated per formation role (CB, LM, ST, etc.)
- **Goalkeepers**: Fit calculated per tactical style (not role-based)

### Recommended UI Approach

When displaying a complete lineup:

```typescript
{
  goalkeeper: {
    player: "Jordan Pickford",
    fit: 0.464,
    profile: "Traditional Goalkeeper"
  },
  outfield: [
    { role: "CB", player: "Matthijs de Ligt", fit: 0.741 },
    { role: "LM", player: "Luke Shaw", fit: 0.679 },
    // ... etc
  ],
  teamFit: calculateTeamFit() // Weighted average including GK
}
```

### Team Fit Calculation

When calculating overall team fit, include the goalkeeper:

```typescript
teamFit = (
  goalkeeperFit * 0.1 +  // GK weighted at 10%
  averageOutfieldFit * 0.9  // Outfield weighted at 90%
)
```

## Future Enhancements

### Phase 1 (Current) ✅
- Basic GK fit calculation
- Tactical dimension mapping
- Profile classification

### Phase 2 (Future)
- **GK-specific metrics**: Save percentage, goals prevented, distribution accuracy
- **Advanced profiles**: Shot-stopper vs Distributor vs Sweeper
- **Team synergy**: How GK fits with defensive line

### Phase 3 (Future)
- **Historical trends**: GK performance over time
- **Situational fit**: Different GK for different opponents
- **Advanced analytics**: xG prevented, distribution zones

## Testing

All tests passing ✅

```bash
# Test single GK
npx convex run fitness/calculateGoalkeeperFit:calculateSingleGoalkeeperFit '{...}'

# Test all GKs
npx convex run fitness/calculateGoalkeeperFit:calculateAllGoalkeepersFit '{...}'

# Test best GK
npx convex run fitness/calculateGoalkeeperFit:getBestGoalkeeperForTactic '{...}'
```

## Key Takeaways

1. ✅ **Formations have 10 outfield players** - GK not included in formation roles
2. ✅ **GK fit calculated separately** - Based on tactical style, not position
3. ✅ **Tactical dimensions matter** - Direct teams need different GKs than possession teams
4. ✅ **Data-driven profiles** - Automatic classification based on actual stats
5. ✅ **Realistic fit scores** - Jordan Pickford shows 46% fit (realistic for his style)

## Next Steps

1. **Integrate with UI** - Display GK fit alongside outfield players
2. **Team fit calculation** - Include GK in overall team fit score
3. **Testing** - Validate with more goalkeepers and tactical styles
4. **Documentation** - Update user-facing docs with GK fit explanation

