# VibeFit — Soccer AI Analysis Tool
_Revision 0.2 — Markdown Edition for Cursor Context_

## Overview
VibeFit is a canvas-style AI tool for exploring how football players fit into tactics, teams, and managers. 
It combines **free-text "vibe" inputs** (e.g. "good in the air, pacy, ruthless finisher") with statistical data and AI reasoning to produce:
- Player vibe profiles (vectors + summaries)
- Tactical fit maps and synergy visualizations
- Narrative explanations

Built with:
- **Next.js** + **Vercel AI SDK** — for streaming AI responses and chat logic
- **Convex** — as the backend and realtime data layer
- **React Canvas Components** — for interactive formation boards

---

## Core Concept: The “Vibe Compiler”
Users type any descriptive football phrase (“chaotic presser”, “ruthless poacher”, “press-resistant 8”), and the model converts that into measurable proxies and visual outputs.

### Pipeline
1. Parse intent → structured plan (player/team/manager/role/vibe tags)
2. Ground adjectives → metrics (via vibe tag lexicon)
3. Fetch relevant data (Convex actions)
4. Compute fit scores (role similarity × tactic alignment × usage compatibility)
5. Stream a narrative and render the formation canvas

---

## Database Design (Convex)
### Collections
#### players
| field | type | notes |
|-------|------|-------|
| id | string | primary key |
| name | string | |
| dob | string | optional |
| foot | string | 'L', 'R', 'B' |
| positions | [string] | ['CF', 'RW', 'LW', ...] |
| external | [{ source, externalId }] | links to API sources |

#### seasons
| id | string | |
| year | string | e.g. '2024/25' |
| comp | string | competition name |

#### profiles
| field | type | notes |
|--------|------|-------|
| id | string | |
| playerId | ref(players) | |
| seasonId | ref(seasons) | |
| metrics | object | per90 + totals |
| vibe | object | vector + archetype weights |

#### tactics
| id | string | |
| name | string | e.g. “3-4-3 Press” |
| formation | string | |
| sliders | object | { press, directness, width, restDefenseRisk } |
| roles | array | role objects w/ vectors |

#### canvases
| id | string | |
| name | string | |
| tacticId | ref(tactics) | |
| placements | array | roleId, playerId, x, y |
| edges | array | from, to, weight |

---

## Data Sources
### 1. **football-data.org (official, free)**
- Fixtures, teams, lineups, and player metadata.
- Excellent for squad and competition scaffolding.
- Use as canonical ID base.

### 2. **StatsBomb Open Data (research-grade)**
- Match event data for select leagues and tournaments.
- Perfect for computing action-based player metrics and building vibe vectors.
- Use event-level JSONs for deriving progressive carries, pressures, and shot quality.

### 3. **Community APIs (optional / experimental)**
- Unofficial FotMob wrappers — richer stats (xG, xA, shot maps, etc.)
- Use behind feature flags with caching and disclaimers.

### 4. **Derived Tables**
Create aggregate per90 metrics in Convex after import, normalized by position and league.

---

## VibeTag Lexicon (sample)
```ts
export const VIBE_TAGS = [
  {
    id: "good_in_air",
    synonyms: ["aerial beacon", "strong header"],
    proxies: [
      { metric: "aerial_duels_won_p90", weight: 0.35 },
      { metric: "aerial_duel_win_pct", weight: 0.35 },
      { metric: "headed_shots_p90", weight: 0.15 },
      { metric: "headed_xg_p90", weight: 0.15 }
    ]
  },
  {
    id: "pacy",
    synonyms: ["quick", "runner in behind"],
    proxies: [
      { metric: "sprints_p90", weight: 0.30 },
      { metric: "progressive_carry_distance_p90", weight: 0.20 },
      { metric: "carries_into_final_third_p90", weight: 0.20 },
      { metric: "receptions_in_behind_p90", weight: 0.20 }
    ]
  },
  {
    id: "ruthless_poacher",
    synonyms: ["clinical finisher", "box predator"],
    proxies: [
      { metric: "npxg_per_shot", weight: 0.25 },
      { metric: "shots_on_target_pct", weight: 0.20 },
      { metric: "goals_minus_npxg_p90", weight: 0.20 },
      { metric: "touches_in_box_p90", weight: 0.15 },
      { metric: "avg_shot_distance_m", weight: 0.10, invert: true }
    ]
  }
];
```

---

## Manager Preset: Rúben Amorim
```ts
export const MANAGERS = {
  ruben_amorim: {
    name: "Rúben Amorim",
    baseShape: "3-4-3",
    inPossessionShape: "3-2-5",
    sliders: {
      press: 0.72,
      directness: 0.65,
      width: 0.70,
      restDefenseRisk: 0.60
    },
    notes: "Energetic press, wing-back width, aerial CFs valuable for near-post and back-post attacks."
  }
};
```

---

## Example Prompt Flow
User: `good in the air, pacy, ruthless finisher under Ruben Amorim`

Planner Tool Output:
```json
{
  "players": [],
  "managers": ["ruben_amorim"],
  "roles": ["cf_poacher"],
  "vibeTags": ["good_in_air", "pacy", "ruthless_poacher"],
  "outputs": ["fit_canvas", "profile"]
}
```

Then Convex fetches player data, computes fit scores, and updates the tactical board automatically.

---

## Design Notes
- Store all raw data in normalized tables.
- Precompute z-scores for each metric per league and position.
- Use embeddings (PCA or autoencoder) to reduce to 16–24D vibe vectors.
- Compute role similarity with cosine distance.
- Cache manager presets for offline use.

---

## Cursor Usage
Keep this file in `/docs/vibefit_context.md` so Cursor can read it as project context. 
Use `/ask about this file` or pin it as workspace context for AI-assisted development.

---

(c) 2025 — VibeFit Project — built for exploration and data-driven creativity.
