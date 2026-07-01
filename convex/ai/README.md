# VibeFit Soccer AI Integration

## Setup

### 1. Install Dependencies

Already installed:
```bash
npm install ai @ai-sdk/openai convex
```

### 2. Environment Variables

Create a `.env.local` file in the project root with:

```bash
# OpenAI API Key (required for AI chat)
OPENAI_API_KEY=sk-...

# Convex (should already be configured)
CONVEX_DEPLOYMENT=...
NEXT_PUBLIC_CONVEX_URL=...
```

Get your OpenAI API key from: https://platform.openai.com/api-keys

### 3. Run the App

```bash
# Terminal 1: Start Convex
npx convex dev

# Terminal 2: Start Next.js
npm run dev
```

Navigate to: http://localhost:3000/chat

## How It Works

### AI Tools (`convex/ai/tools.ts`)

The AI has access to 6 tools:

1. **`searchPlayersByVibe`** - Search by natural language vibe descriptions
   - Example: "Find me a pacy, clinical finisher"
   - Parses keywords into vibe tags
   - Returns ranked players by vibe match

2. **`findPlayersForRole`** - Find best players for a tactical role
   - Example: "Who are the best strikers?"
   - Calculates fit scores for all players
   - Returns ranked by fit

3. **`analyzePlayerFit`** - Analyze specific player's fit
   - Example: "How does Gyökeres fit as a CF?"
   - Returns fit breakdown by vibe
   - Shows tactical alignment

4. **`comparePlayers`** - Compare two players
   - Example: "Compare Kane and Haaland"
   - Side-by-side vibe comparison
   - Fit comparison for roles

5. **`listTactics`** - Show available tactics/formations

6. **`listSeasons`** - Show available seasons

### Narrative Generator (`convex/ai/narrative.ts`)

Converts technical data into human-readable explanations:

- `generateRoleFitNarrative()` - Player-role fit explanation
- `generateComparisonNarrative()` - Player vs player comparison
- `generateBestPlayersNarrative()` - Ranked list explanation
- `generateTacticFitNarrative()` - Tactical alignment summary
- `generateVibeProfileNarrative()` - Player vibe profile

### Chat API (`app/api/chat/route.ts`)

Next.js Edge API route using Vercel AI SDK:

- Streams responses from GPT-4
- Function calling for tool execution
- Conversational context management
- Up to 5 tool roundtrips per query

### Chat UI (`app/chat/page.tsx`)

Simple chat interface with:

- Example queries to get started
- Streaming responses
- Tool invocation visibility
- Mobile-responsive design

## Example Queries

### Player Search
```
"Find me a pacy, clinical finisher"
"Show me physical strikers"
"Who's good in the air?"
"Find press-resistant midfielders"
```

### Role Analysis
```
"Who are the best strikers for Amorim's system?"
"Best wing-backs in the league?"
"Find me a box-to-box midfielder"
```

### Player Analysis
```
"How does Gyökeres fit as a CF?"
"Analyze Haaland's tactical fit"
"What are Kane's top vibes?"
```

### Comparisons
```
"Compare Kane and Haaland as strikers"
"Gyökeres vs Osimhen for Amorim"
"Who's better in the air, Kane or Watkins?"
```

## Architecture

```
User Query
    ↓
GPT-4 (via Vercel AI SDK)
    ↓
Function Calling → Convex Actions (tools.ts)
    ↓
Convex Queries (fitness.ts, vibes.ts)
    ↓
Database (players, profiles, tactics)
    ↓
Results → GPT-4
    ↓
Natural Language Response → User
```

## Extending the AI

### Add New Tools

1. Create action in `convex/ai/tools.ts`
2. Add tool definition in `app/api/chat/route.ts`
3. Test with example queries

### Improve Intent Parsing

Update `parseVibeQuery()` in `tools.ts` to recognize more keywords:

```typescript
const vibeMap: Record<string, { tagId: string; keywords: string[] }> = {
  pacy: {
    tagId: "pacy",
    keywords: ["pacy", "fast", "quick", "speed", "rapid", "lightning"],
  },
  // Add more...
};
```

### Custom System Prompt

Edit `SYSTEM_PROMPT` in `app/api/chat/route.ts` to:
- Add domain knowledge
- Change tone/style
- Add constraints
- Provide examples

## Testing

Try these queries to test different capabilities:

1. **Vibe Search**: "Find pacy strikers"
2. **Role Fit**: "Best CF for Amorim"
3. **Player Analysis**: "How does Gyökeres fit?"
4. **Comparison**: "Compare Kane and Haaland"
5. **Follow-up**: "Show me more" (context retention)

## Troubleshooting

### "No seasons available"
Run seed data:
```bash
npx convex run seed:seedAll
npx convex run seedExtended:seedMorePlayers
npx convex run metrics:computeZScoresForSeason '{"seasonId": "..."}'
npx convex run vibes:computeVibesForSeason '{"seasonId": "..."}'
```

### "Could not find player"
Check player names:
```bash
npx convex run players:list
```

### OpenAI API errors
- Check API key is set in `.env.local`
- Verify API key is valid
- Check rate limits/billing

### Slow responses
- GPT-4 is slower than GPT-3.5
- Multiple tool calls increase latency
- Consider caching common queries

## Future Enhancements

- [ ] Multi-turn conversation history
- [ ] Save/share analyses
- [ ] Visual canvas integration
- [ ] Voice input
- [ ] Team building wizard
- [ ] Export to PDF/image
- [ ] Real-time data updates
- [ ] Custom tactical presets

