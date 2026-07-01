# Anthropic API Setup Guide

## Getting Your Anthropic API Key

1. **Sign up for Anthropic**:
   - Visit: https://console.anthropic.com/
   - Create an account or sign in

2. **Get your API key**:
   - Go to "API Keys" in the console
   - Click "Create Key"
   - Copy your API key (starts with `sk-ant-`)

3. **Add to your environment**:
   ```bash
   # Create .env.local file in project root
   echo "ANTHROPIC_API_KEY=your_api_key_here" > .env.local
   ```

4. **Replace placeholder**:
   - Open `.env.local`
   - Replace `your_api_key_here` with your actual Anthropic API key

## Example .env.local File

```
# Anthropic API Key
ANTHROPIC_API_KEY=sk-ant-api03-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

# Convex (auto-configured by `npx convex dev`)
# CONVEX_DEPLOYMENT=prod:xxxxxx-xxxx
```

## Verify Setup

1. **Restart your development server**:
   ```bash
   # Stop the current server (Ctrl+C)
   # Restart Next.js
   npm run dev
   ```

2. **Test the chat**:
   - Navigate to: http://localhost:3000/chat
   - Send a message: "Find me a pacy clinical finisher"
   - If working, you'll see Claude's response

## Model Options

The AI SDK now supports multiple Claude models:

### Production (Recommended)
- `claude-3-5-sonnet-20241022` - Latest, most capable (currently used)
- `claude-3-5-haiku-20241022` - Fastest, most affordable

### Available Models
```typescript
// In app/api/chat/route.ts, line 72:
model: anthropic("claude-3-5-sonnet-20241022")

// Can change to:
model: anthropic("claude-3-5-haiku-20241022")  // Faster, cheaper
model: anthropic("claude-3-opus-20240229")     // Most powerful (expensive)
```

## Pricing (as of 2024)

**Claude 3.5 Sonnet**:
- Input: $3 / 1M tokens
- Output: $15 / 1M tokens

**Claude 3.5 Haiku** (recommended for high-volume):
- Input: $0.80 / 1M tokens
- Output: $4 / 1M tokens

See latest pricing: https://www.anthropic.com/api

## Troubleshooting

### "ANTHROPIC_API_KEY is not defined"
- Ensure `.env.local` exists in project root
- Verify the key starts with `sk-ant-`
- Restart your dev server after adding the key

### "API key is invalid"
- Check for typos in your API key
- Ensure you copied the entire key
- Generate a new key in the Anthropic console

### "Rate limit exceeded"
- You've exceeded your API quota
- Check your usage: https://console.anthropic.com/settings/usage
- Consider upgrading your plan or using Haiku model

## Next Steps

Once your API key is set up:
1. Test the chat at `/chat`
2. Try integrating chat with the canvas (see CANVAS_CHAT_INTEGRATION.md)
3. Customize the system prompt in `app/api/chat/route.ts`

## Security Note

⚠️ **NEVER commit `.env.local` to git!**
- It's already in `.gitignore`
- Keep your API keys secret
- Don't share your keys publicly

For production deployment on Vercel:
1. Go to Project Settings → Environment Variables
2. Add `ANTHROPIC_API_KEY` with your key
3. Deploy!

