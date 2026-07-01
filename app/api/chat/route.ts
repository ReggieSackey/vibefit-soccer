// app/api/chat/route.ts
import { anthropic } from "@ai-sdk/anthropic";
import { streamText, convertToModelMessages, type CoreMessage } from "ai";
import { ChatContext } from "@/app/hooks/useContextProvider";

export const runtime = "edge";
export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  try {
    const body = await req.json();
    
    // Log the incoming request structure for debugging
    console.log("📥 Incoming request keys:", Object.keys(body));
    console.log("📥 Request body sample:", JSON.stringify(body).substring(0, 500));
    
    // The useChat hook sends messages in the body, and we merge context
    // Extract messages and context - messages should be in body, context should be merged
    const messages = (body.messages || []) as CoreMessage[];
    const context = body as ChatContext & { messages?: CoreMessage[] };

    // Validate messages
    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      console.error("❌ Invalid messages:", messages);
      return new Response(
        JSON.stringify({ error: "Missing or invalid messages array" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    // Validate context presence - check if context fields exist (they might be at root level)
    const hasContext = context && (
      (context.clubId && context.seasonId && context.tacticId) ||
      (body.clubId && body.seasonId && body.tacticId)
    );
    
    if (!hasContext) {
      console.error("❌ Missing required context:", {
        hasContext: !!context,
        bodyKeys: Object.keys(body),
        clubId: context?.clubId || body.clubId,
        seasonId: context?.seasonId || body.seasonId,
        tacticId: context?.tacticId || body.tacticId,
      });
      return new Response(
        JSON.stringify({ error: "Missing required context" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }
    
    // Use context from body if context object doesn't have the fields
    const finalContext: ChatContext = {
      clubId: context.clubId || body.clubId,
      seasonId: context.seasonId || body.seasonId,
      tacticId: context.tacticId || body.tacticId,
      club: context.club || body.club,
      season: context.season || body.season,
      tactic: context.tactic || body.tactic,
      canvas: context.canvas || body.canvas,
      squad: context.squad || body.squad,
      activeView: context.activeView || body.activeView || { type: "tactical", title: "Tactical Canvas" },
      contextTimestamp: context.contextTimestamp || body.contextTimestamp || Date.now(),
    };

    // Validate context timestamp (detect stale context)
    const age = Date.now() - finalContext.contextTimestamp;
    if (age > 30000) {
      // 30 seconds
      console.warn(`⚠️ Stale context detected: ${age}ms old`);
      // Could reject, but allow for now
    }

    // Build system prompt with fresh context
    const systemPrompt = buildSystemPrompt(finalContext);

    console.log("✅ API Request with context:", {
      timestamp: new Date(finalContext.contextTimestamp).toISOString(),
      canvas: `${finalContext.canvas.filledRoles}/${finalContext.canvas.totalRoles}`,
      view: finalContext.activeView.type,
    });

    // Stream response
    const result = streamText({
      model: anthropic("claude-sonnet-4-5-20250929"),
      messages: convertToModelMessages(messages as CoreMessage[]),
      system: systemPrompt,
      // tools: { ... } // AI tools can be added here
    });

    return result.toUIMessageStreamResponse();
  } catch (error) {
    console.error("❌ Chat API error:", error);
    console.error("❌ Error stack:", error instanceof Error ? error.stack : "No stack trace");
    return new Response(
      JSON.stringify({ 
        error: "Internal server error",
        message: error instanceof Error ? error.message : String(error)
      }),
      { 
        status: 500,
        headers: { "Content-Type": "application/json" }
      }
    );
  }
}

/**
 * Build system prompt with full context
 */
function buildSystemPrompt(context: ChatContext): string {
  return `You are VibeFit AI, a tactical analysis assistant for ${context.club.name}.

## Current Context (LIVE - Updated: ${new Date(context.contextTimestamp).toISOString()})

**Club:** ${context.club.name} (${context.club.league})
${context.club.manager ? `**Manager:** ${context.club.manager}` : ""}
**Season:** ${context.season.year} - ${context.season.comp}

**Tactical System:**
- Formation: ${context.tactic.formation}
- System: ${context.tactic.name}
- Roles: ${context.tactic.roles.length} positions

**Current Canvas State:**
- Formation filled: ${context.canvas.filledRoles}/${context.canvas.totalRoles} positions
${
  context.canvas.teamFitScore
    ? `- Team Fit Score: ${Math.round(context.canvas.teamFitScore * 100)}%`
    : ""
}
- Assigned players:
${
  context.canvas.assignments.length > 0
    ? context.canvas.assignments
        .map(
          (a) =>
            `  • ${a.playerName} (${a.position}) as ${a.roleId} - Fit: ${Math.round(
              a.fitScore * 100
            )}%`
        )
        .join("\n")
    : "  (None)"
}

**Squad:**
- Total squad size: ${context.squad.totalPlayers} players
- Players on bench: ${context.squad.benchPlayers}
- Players in starting XI: ${context.squad.assignedPlayers}

**Active View:**
- Current view: ${context.activeView.type}
- View title: "${context.activeView.title}"

## Your Capabilities:
- Find players by characteristics
- Analyze player fit for roles
- Compare players
- Suggest lineup optimizations
- Switch canvas views to visualize data

**IMPORTANT:** The context above is LIVE and reflects the current state at ${new Date(
    context.contextTimestamp
  ).toISOString()}. Always reference this when answering questions about "our team", "the lineup", "current formation", etc.`;
}
