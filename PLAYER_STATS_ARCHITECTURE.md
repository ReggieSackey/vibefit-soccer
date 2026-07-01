# 🎯 PLAYER STATS ARCHITECTURE - Per-Competition with Weighted Composite

**Design**: Mirror the team tactics architecture for player stats

---

## 📊 **DATA STRUCTURE**

### **Input** (from FBRef):
For each player, extract stats from `stats_*_expanded` tables:

**Example: Bukayo Saka 2025-2026**

| Competition | Minutes | Goals | Assists | Passes | Progressive Passes | Weight |
|-------------|---------|-------|---------|--------|-------------------|--------|
| Premier League | 346 | 2 | 0 | 134 | 6 | 1.0 |
| Champions Lg | 18 | 1 | 0 | 9 | 2 | 0.9 |
| EFL Cup | 62 | 0 | 0 | - | - | 0.5 |

---

## 🔧 **PROCESSING STEPS**

### **Step 1: Extract Per-Competition Stats**

```typescript
interface CompetitionStats {
  competition: string;       // "Premier League", "Champions Lg", etc.
  competitionId: string;     // "9", "8", etc.
  weight: number;            // 1.0, 0.9, 0.5
  totals: {
    minutes: number;
    goals: number;
    assists: number;
    // ... all other totals
  };
}

// Extract from each row in stats_standard_expanded, stats_passing_expanded, etc.
const competitionBreakdown: CompetitionStats[] = [
  { competition: "Premier League", competitionId: "9", weight: 1.0, totals: { minutes: 346, goals: 2, ... } },
  { competition: "Champions Lg", competitionId: "8", weight: 0.9, totals: { minutes: 18, goals: 1, ... } },
  { competition: "EFL Cup", competitionId: "690", weight: 0.5, totals: { minutes: 62, goals: 0, ... } },
];
```

### **Step 2: Calculate Weighted Composite**

```typescript
// Weight by: (minutes × competition_weight)
const totalWeightedMinutes = (346 × 1.0) + (18 × 0.9) + (62 × 0.5) = 393.2

// Goals composite:
const weightedGoals = ((2 × 346 × 1.0) + (1 × 18 × 0.9) + (0 × 62 × 0.5)) / 393.2
                    = (692 + 16.2 + 0) / 393.2
                    = 1.80 goals (composite)

// Progressive passes composite:
const weightedProgPasses = ((6 × 346 × 1.0) + (2 × 18 × 0.9) + (0 × 62 × 0.5)) / 393.2
                         = (2076 + 32.4 + 0) / 393.2
                         = 5.36 progressive passes (composite)
```

### **Step 3: Calculate Per90 from Composite**

```typescript
// Use TOTAL weighted minutes for per90 calculation
const compositeMins90 = 426 / 90 = 4.73

const composite_per90 = {
  goals: 1.80 / 4.73 = 0.38,
  progressivePasses: 5.36 / 4.73 = 1.13,
  // ... etc
}
```

---

## 💾 **STORAGE FORMAT**

Store in player profile with rich metadata:

```typescript
{
  playerId: "...",
  seasonId: "...",
  teamId: "...",
  metrics: {
    totals: {
      minutes: 426,           // Sum of all comps
      goals: 3,               // Sum of all comps
      assists: 0,
      additional: {
        passes: 143,          // Sum (134 + 9)
        progressivePasses: 8, // Sum (6 + 2)
        // ...
      }
    },
    per90: {
      goals: 0.38,            // Composite / mins90
      assists: 0.00,
      additional: {
        passes: 30.23,        // Composite / mins90
        progressivePasses: 1.13,
        // ...
      }
    },
    _meta: {
      competitionBreakdown: [
        {
          competition: "Premier League",
          competitionId: "9",
          weight: 1.0,
          totals: { minutes: 346, goals: 2, passes: 134, progressivePasses: 6, ... }
        },
        {
          competition: "Champions Lg",
          competitionId: "8",
          weight: 0.9,
          totals: { minutes: 18, goals: 1, passes: 9, progressivePasses: 2, ... }
        },
        {
          competition: "EFL Cup",
          competitionId: "690",
          weight: 0.5,
          totals: { minutes: 62, goals: 0, passes: 0, progressivePasses: 0, ... }
        }
      ],
      composite: {
        // Weighted composite values (before per90 conversion)
        goals: 1.80,
        assists: 0.00,
        passes: 142.1,
        progressivePasses: 5.36,
        // ...
      },
      dataQuality: {
        totalCompetitions: 3,
        totalMinutes: 426,
        primaryCompetition: "Premier League" // Competition with most minutes
      }
    }
  }
}
```

---

## 🎯 **ADVANTAGES**

1. ✅ **Transparency**: Know which competitions contributed to stats
2. ✅ **Weighted accuracy**: Premier League matters more than EFL Cup
3. ✅ **Complete data**: All 2025-2026 minutes captured
4. ✅ **Consistent with tactics**: Same architecture across system
5. ✅ **Future-proof**: Can adjust weights or add competitions

---

## 🔧 **IMPLEMENTATION CHANGES**

### **What needs to change in Script 6:**

1. **Extract competition name** from each row:
   ```typescript
   const compLink = $row.find('td[data-stat="comp_level"] a');
   const compName = compLink.text().trim();
   const compHref = compLink.attr('href');
   const compId = compHref?.match(/\/comps\/(\d+)\//)?.[1];
   ```

2. **Map competitions to weights**:
   ```typescript
   const COMPETITION_WEIGHTS: Record<string, number> = {
     'Premier League': 1.0,
     'Champions Lg': 0.9,
     'Europa Lg': 0.8,
     'FA Cup': 0.6,
     'EFL Cup': 0.5,
   };
   ```

3. **Aggregate stats per competition**:
   - First pass: Group rows by competition
   - Store each competition's stats separately

4. **Calculate weighted composite**:
   - Weight each stat by (minutes × competition_weight)
   - Normalize by total weighted minutes

5. **Calculate per90 from composite**:
   - Use total minutes across all comps for denominator

---

## ⏱️ **RUNTIME IMPACT**

**Current approach**: ~45 minutes for 521 players  
**New approach**: ~45 minutes (same scraping, just different processing)

**No additional scraping needed** - just smarter processing of the data we already get!

---

## ✅ **RECOMMENDATION**

Implement this architecture! It:
- Matches what we did for team tactics
- Provides richer, more accurate player data
- Maintains transparency on data sources
- Sets up perfectly for future enhancements

**Should I implement this for Script 6?**


