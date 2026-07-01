# Canvas + AI Chat Integration Guide 🤖⚽

## Overview

Your VibeFit Soccer canvas now has an **AI-powered assistant** that can help you build lineups through natural conversation! The chat is context-aware of your current formation and player assignments.

## ✅ Setup Complete

You now have:
- ✅ AI SDK installed (`ai` + `@ai-sdk/anthropic`)
- ✅ Chat API using **Claude 3.5 Sonnet** (Anthropic)
- ✅ Integrated chat panel in canvas UI
- ✅ AI Assistant button in header
- ✅ Context-aware chat (knows your formation and players)

---

## 🚀 How to Use

### Step 1: Set Up Your Anthropic API Key

1. **Create `.env.local` in project root**:
   ```bash
   touch .env.local
   ```

2. **Add your API key**:
   ```
   ANTHROPIC_API_KEY=sk-ant-api03-xxxxxxxxxxxxx
   ```
   
   Get your key from: https://console.anthropic.com/

3. **Restart your dev server**:
   ```bash
   # Stop current server (Ctrl+C)
   npm run dev
   ```

### Step 2: Open the Canvas

Navigate to: **http://localhost:3000/canvas**

### Step 3: Click "🤖 AI Assistant"

The chat panel slides in from the right side!

---

## 💬 What You Can Ask

### 🔍 **Find Players by Characteristics**

```
"Find me a pacy clinical finisher"
"Show me physical defenders good in the air"
"Who's a creative midfielder with good passing?"
"I need a press-resistant ball player"
```

**What happens**: AI searches your database for players matching those "vibes" and shows fit scores.

### 📊 **Analyze Player Fit**

```
"How does Gyökeres fit as a CF?"
"Is Kane good for this formation?"
"Analyze Haaland's fit"
```

**What happens**: AI calculates detailed fit scores for the player in your current formation.

### ⚖️ **Compare Players**

```
"Compare Kane and Haaland"
"Kane vs Gyökeres as a striker"
"Who's better: Kane or Osimhen?"
```

**What happens**: Side-by-side comparison with vibe breakdowns.

### 🎯 **Get Role-Specific Recommendations**

```
"Who fits best as a CF in this formation?"
"Find me the best left wing-back"
"Who should I use at CAM?"
```

**What happens**: AI finds players with highest fit scores for that specific role.

### 🔧 **Tactical Questions**

```
"What players work well in a high press?"
"Who suits a possession-based system?"
"I need players for counter-attacking football"
```

**What happens**: AI interprets tactical styles and finds matching players.

---

## 🎨 UI Features

### Chat Panel Features

- **Slide-in panel** - Opens from right side, doesn't block canvas
- **Quick suggestions** - Pre-made questions to get started
- **Tool execution** - See AI searching/analyzing in real-time
- **Player cards in chat** - Results show as interactive cards with fit scores
- **Context-aware** - Knows your formation (e.g., "3-4-3 • 5/11 players")

### Canvas Integration

- **AI Assistant button** - Top-right header, purple button
- **Toggle open/close** - Click to show/hide chat
- **Works alongside** - Doesn't interfere with drag-and-drop
- **Responsive** - Chat overlays on smaller screens

---

## 🔥 Example Workflows

### Workflow 1: Build a Full Lineup

1. Click "🤖 AI Assistant"
2. Ask: "Who are the best strikers for Amorim's system?"
3. Review the list with fit scores
4. Drag the top-rated player from left panel onto CF role
5. Ask: "Find me fast wingers"
6. Drag the suggested wingers to LW and RW
7. Continue for all positions

### Workflow 2: Analyze Your Current Lineup

1. Build a lineup manually (drag players)
2. Open AI chat
3. Ask: "How good is my current lineup?"
4. Get detailed analysis of fit scores
5. Ask: "What can I improve?"
6. Get suggestions for position upgrades

### Workflow 3: Player Comparison

1. Ask: "Compare Kane, Haaland, and Gyökeres"
2. Review their vibe profiles
3. Ask: "Which one fits best as a CF here?"
4. Get fit scores for your specific tactic
5. Make informed decision

---

## 🧠 How It Works

### AI Tools Available

The chat uses **function calling** to access your data:

1. **searchPlayersByVibe**
   - Parses natural language (e.g., "pacy finisher")
   - Maps to vibe tags (e.g., `pacy`, `ruthless_finisher`)
   - Searches database with vibe matching
   - Returns top players with scores

2. **findPlayersForRole**
   - Takes role ID (e.g., "cf", "lwb")
   - Calculates fit for all players
   - Returns ranked list with vibe breakdowns

3. **analyzePlayerFit**
   - Searches player by name
   - Calculates fit for role or full tactic
   - Returns detailed breakdown

4. **comparePlayers**
   - Gets profiles for multiple players
   - Compares vibe vectors
   - Optionally calculates role-specific fit

### Context Passing

The chat knows:
- Your current formation (e.g., "3-4-3")
- How many players you've assigned (e.g., "5/11")
- Which tactic you're using (e.g., "Amorim 3-4-3")

This makes responses more relevant!

---

## 🎯 Pro Tips

### 1. Be Specific

✅ Good: "Find me a pacy, clinical finisher with good movement"
❌ Vague: "Find me a striker"

### 2. Use Football Terminology

The AI understands:
- Technical terms: "press-resistant", "progressive passer"
- Tactical concepts: "high press", "possession-based"
- Player archetypes: "target man", "inverted winger"

### 3. Ask Follow-Up Questions

```
You: "Find me a creative midfielder"
AI: [shows results]
You: "Which one has the best passing?"
AI: [provides detailed breakdown]
```

### 4. Combine Chat + Drag

1. Ask AI for suggestions
2. Use player panel to drag them onto canvas
3. Ask AI to analyze your lineup
4. Iterate and improve

---

## 🐛 Troubleshooting

### "ANTHROPIC_API_KEY is not defined"

**Fix**: Create `.env.local` with your API key and restart server.

### "No seasons available"

**Fix**: Seed your database:
```bash
npx convex run seed:seedAll
npx convex run seedExtended:seedMorePlayers
```

### Chat isn't opening

**Fix**: Check browser console for errors. Ensure AI SDK is installed:
```bash
npm install ai @ai-sdk/anthropic
```

### Responses are slow

This is normal! The AI:
1. Parses your question
2. Calls Convex functions
3. Calculates fit scores
4. Generates natural language

Typically takes 2-5 seconds.

### "Tool execution failed"

**Fix**: Check that Convex dev server is running:
```bash
npx convex dev
```

---

## 💰 Cost Considerations

### Claude 3.5 Sonnet Pricing

- **Input**: $3 / 1M tokens
- **Output**: $15 / 1M tokens

### Typical Usage

- Simple query: ~500 tokens = $0.01
- Complex analysis: ~2000 tokens = $0.04
- Heavy session (20 queries): ~$0.50

### Cost Optimization

1. **Use Haiku for simple queries**:
   ```typescript
   // In app/api/chat/route.ts
   model: anthropic("claude-3-5-haiku-20241022")
   // 80% cheaper! ($0.80/$4 per 1M tokens)
   ```

2. **Limit tool roundtrips**:
   ```typescript
   maxToolRoundtrips: 3  // Default is 5
   ```

3. **Cache system prompts** (future enhancement)

---

## 🚀 Next Steps

### Enhancement Ideas

1. **Player Suggestions in Canvas**
   - AI suggests players
   - One-click to add to canvas
   - Auto-fill empty positions

2. **Tactical Advice**
   - "This lineup lacks pace on the wings"
   - "Your midfield is too attacking"
   - Real-time formation analysis

3. **Historical Comparisons**
   - "Compare to my previous lineups"
   - "Show me lineups I've saved"

4. **Voice Input** 🎤
   - Speak commands instead of typing
   - Hands-free lineup building

5. **Multi-Canvas Chat**
   - Chat across multiple canvases
   - Compare lineups side-by-side

---

## 📚 Related Documentation

- **AI SDK**: See `/app/api/chat/route.ts` for implementation
- **Anthropic Setup**: See `/ANTHROPIC_SETUP.md` for API key guide
- **Canvas UI**: See `/convex/PHASE5_COMPLETE.md` for canvas features
- **AI Tools**: See `/convex/ai/tools.ts` for available functions

---

## 🎉 You're All Set!

You now have a **fully integrated AI-powered tactical canvas**! 

Try it out:
1. Open `/canvas`
2. Click "🤖 AI Assistant"
3. Ask: "Find me a pacy clinical finisher"
4. Watch the magic happen! ✨

**Enjoy building your dream lineup with AI assistance!** ⚽🤖

---

## 🆘 Need Help?

- Check the browser console for errors
- Verify `.env.local` has your API key
- Ensure Convex is running (`npx convex dev`)
- Check Anthropic console for API usage/errors
- See `ANTHROPIC_SETUP.md` for detailed setup

**Have fun with your AI-powered canvas!** 🚀

