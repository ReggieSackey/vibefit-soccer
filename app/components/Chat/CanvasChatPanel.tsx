"use client";

import { useChat } from "@ai-sdk/react";
import { useEffect, useState, useRef, useCallback } from "react";
import { MessageSquare, Save, Sparkles } from "lucide-react";
import { FitScoreBadge } from "../UI/FitScoreBadge";
import { MarkdownContent } from "./MarkdownContent";
import type { Id } from "@/convex/_generated/dataModel";
import { ChatContext } from "@/app/hooks/useContextProvider";
import { useChatSession } from "@/app/hooks/useChatSession";

interface CanvasChatPanelProps {
  getContext: () => ChatContext | null;
  isContextValid: boolean;
  validateContext: () => boolean;
  clubId: Id<"teams">;
  seasonId: Id<"seasons">;
  onViewChange?: (viewType: string, viewData: any, title: string) => void;
}

/**
 * Canvas-Integrated AI Chat Panel
 * Provides AI assistance for lineup building and transfers
 */
export function CanvasChatPanel({
  getContext,
  isContextValid,
  validateContext,
  clubId,
  seasonId,
  onViewChange,
}: CanvasChatPanelProps) {
  const [input, setInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Session management
  const chatSession = useChatSession({
    clubId,
    seasonId,
  });

  // Get current context for display
  const context = getContext();

  // AI SDK chat hook
  const chat = useChat({
    api: "/api/chat",
    initialMessages: context
      ? [
          {
            id: "welcome",
            role: "assistant",
            content: `Hi! I'm your VibeFit AI assistant for tactical analysis.

**Current Setup:**
• Formation: ${context.tactic.formation}
• Manager: ${context.tactic.name}
• Squad: ${context.squad.totalPlayers} players

**I can help you:**
• Find players by characteristics ("pacy finisher", "ball-playing defender")
• Analyze fit for specific roles
• Compare players (squad vs. transfers)
• Suggest lineup optimizations
• Place/remove players on canvas

What would you like help with?`,
          },
        ]
      : [],
  } as any);

  const isDisabled = chat.status === "streaming" || input.trim().length === 0 || !isContextValid;

  const [suggestions] = useState([
    "Find me a pacy clinical finisher",
    "Who fits best as a CF in this formation?",
    "Compare Kane and Haaland",
    "Optimize my lineup",
  ]);

  /**
   * Send message with FRESH context injection
   * CRITICAL: getContext() called at send time
   */
  const sendMessage = useCallback(
    async (text: string) => {
      // Validate context before sending
      if (!isContextValid) {
        console.error("❌ Cannot send: context invalid");
        return;
      }

      try {
        // Validate context structure
        validateContext();

        // Get FRESH context at send time
        const freshContext = getContext();

        if (!freshContext) {
          console.error("❌ Cannot send: no context");
          return;
        }

        console.log("✅ Sending with fresh context:", {
          timestamp: freshContext.contextTimestamp,
          canvas: `${freshContext.canvas.filledRoles}/${freshContext.canvas.totalRoles}`,
        });

        // Send with fresh context in body
        // The useChat hook will add the new message to chat.messages automatically
        // We need to include both messages and context in the body
        await (chat.sendMessage as any)(
          { text },
          {
            body: {
              ...freshContext,
              // Messages are automatically included by useChat, but we ensure they're there
              messages: chat.messages,
            },
          }
        );
      } catch (error) {
        console.error("❌ Failed to send message:", error);
        // Could show error toast
      }
    },
    [chat, getContext, isContextValid, validateContext]
  );

  /**
   * Handle suggestion click
   */
  const onSuggestionClick = useCallback(
    async (query: string) => {
      await sendMessage(query);
    },
    [sendMessage]
  );

  /**
   * Auto-save messages periodically
   */
  useEffect(() => {
    if (chat.messages.length === 0) return;

    const timer = setTimeout(() => {
      chatSession.save(chat.messages).catch((error) => {
        console.error("Auto-save failed:", error);
      });
    }, 5000); // 5 second debounce

    return () => clearTimeout(timer);
  }, [chat.messages, chatSession]);

  /**
   * Load session handler
   */
  const handleLoadSession = useCallback(
    async (sessionId: Id<"chatSessions">) => {
      try {
        const messages = await chatSession.load(sessionId);
        (chat as any).setMessages(messages);
        console.log(`✅ Loaded ${messages.length} messages`);
      } catch (error) {
        console.error("Failed to load session:", error);
      }
    },
    [chatSession, chat]
  );

  /**
   * Manual save handler
   */
  const handleSaveSession = useCallback(
    async (name?: string) => {
      try {
        const sessionId = await chatSession.save(chat.messages, name);
        console.log(`✅ Session saved: ${sessionId}`);
        // Could show success toast
      } catch (error) {
        console.error("Failed to save:", error);
      }
    },
    [chatSession, chat.messages]
  );

  /**
   * Watch for view switch tool calls
   */
  useEffect(() => {
    if (!onViewChange) return;

    const lastMessage = chat.messages[chat.messages.length - 1];

    if (lastMessage?.role === "assistant" && (lastMessage as any).toolInvocations) {
      (lastMessage as any).toolInvocations.forEach((tool: any) => {
        if (tool.toolName === "switchCanvasView" && tool.state === "result") {
          const result = tool.result;

          if (result.success) {
            onViewChange(result.viewType, result.viewData, result.title);
          }
        }
      });
    }
  }, [chat.messages, onViewChange]);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chat.messages]);

  /**
   * Handle form submit
   */
  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (isDisabled) return;

      const text = input.trim();
      setInput("");
      sendMessage(text);
    },
    [input, isDisabled, sendMessage]
  );

  return (
    <div className="h-full flex flex-col bg-[#0a0a0a]">
      {/* Header */}
      <div className="bg-[#111111] border-b border-[#00d9ff]/20 p-4 grid-pattern-dense">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <MessageSquare size={18} className="text-[#00d9ff]" />
              <span>VibeFit AI</span>
            </h2>
            {context && (
              <p className="text-xs text-[#666666] mt-1 tech-text">
                {context.tactic.formation} • {context.squad.totalPlayers} players
              </p>
            )}
          </div>

          {/* Session Controls */}
          <div className="flex gap-2">
            <button
              onClick={() => handleSaveSession()}
              className="px-2 py-1 text-xs bg-[#0066ff]/20 hover:bg-[#0066ff]/30 text-[#00d9ff] rounded-sm border border-[#0066ff]/40 hover:border-[#0066ff]/60 transition-colors flex items-center justify-center"
              title="Save session"
            >
              <Save size={14} />
            </button>
            <button
              onClick={() => chatSession.startNew()}
              className="px-2 py-1 text-xs bg-[#111111] hover:bg-[#1a1a1a] text-[#b3b3b3] hover:text-[#00d9ff] rounded-sm border border-[#00d9ff]/20 hover:border-[#00d9ff]/40 transition-colors flex items-center justify-center"
              title="New session"
            >
              <Sparkles size={14} />
            </button>
          </div>
        </div>

        {/* Context Status Indicator */}
        <div className="mt-2 flex items-center gap-2 text-xs">
          <div
            className={`w-2 h-2 rounded-sm ${
              isContextValid ? "bg-[#00d9ff] glow-cyan" : "bg-[#ef4444]"
            }`}
          />
          <span className="text-[#666666] tech-text uppercase tracking-wider">
            {isContextValid ? "Context ready" : "Context invalid"}
          </span>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {chat.messages.map((message) => (
          <div
            key={message.id}
            className={`flex ${
              (message as any).role === "user" ? "justify-end" : "justify-start"
            }`}
          >
            <div
              className={`max-w-[85%] rounded-sm p-3 border ${
                (message as any).role === "user"
                  ? "bg-[#0066ff]/20 text-white border-[#00d9ff]/40"
                  : "bg-[#111111] text-[#b3b3b3] border-[#00d9ff]/20"
              }`}
            >
              {/* Tool calls */}
              {(message as any).toolInvocations?.map((tool: any) => (
                <div key={tool.toolCallId} className="mb-2 text-sm">
                  <div className="flex items-center gap-2 text-[#00d9ff] mb-1 tech-text">
                    <div className="w-4 h-4 border border-[#00d9ff] border-t-transparent rounded-sm animate-spin" />
                    <span>
                      {tool.toolName === "searchPlayersByVibe" && "Searching players..."}
                      {tool.toolName === "findPlayersForRole" && "Finding best fits..."}
                      {tool.toolName === "analyzePlayerFit" && "Analyzing player..."}
                      {tool.toolName === "comparePlayers" && "Comparing players..."}
                      {tool.toolName === "switchCanvasView" && "Switching view..."}
                    </span>
                  </div>
                  
                  {/* Tool results */}
                  {tool.state === "result" && tool.result && (
                    <div className="mt-2 space-y-2">
                      {/* Players list */}
                      {tool.result.players && (
                        <div className="space-y-1">
                          {tool.result.players.slice(0, 5).map((player: any, i: number) => (
                            <div
                              key={i}
                              className="flex items-center justify-between bg-[#0f0f0f] p-2 rounded-sm border border-[#00d9ff]/20 text-xs"
                            >
                              <div>
                                <span className="font-semibold text-white">
                                  {player.name}
                                </span>
                                <span className="text-[#666666] ml-2 tech-text">
                                  {player.position}
                                </span>
                              </div>
                              <FitScoreBadge score={player.fitScore / 100 || player.overallFit / 100} size="sm" />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {/* Message content (support text parts) */}
              <div className="text-sm">
                {Array.isArray((message as any).parts) && (message as any).parts.length
                  ? (message as any).parts
                      .filter((p: any) => p?.type === "text")
                      .map((p: any, i: number) => (
                        <MarkdownContent key={i} content={p.text} />
                      ))
                  : (message as any).content && (
                      <MarkdownContent content={(message as any).content} />
                    )}
              </div>
            </div>
          </div>
        ))}

        {/* Loading indicator */}
        {chat.status === "streaming" && (
          <div className="flex justify-start">
            <div className="bg-[#111111] rounded-sm p-3 border border-[#00d9ff]/20">
              <div className="flex items-center gap-2 text-[#00d9ff] tech-text">
                <div className="w-4 h-4 border border-[#00d9ff] border-t-transparent rounded-sm animate-spin" />
                <span className="text-sm uppercase tracking-wider">Thinking...</span>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Quick suggestions */}
      {chat.messages.length <= 2 && (
        <div className="p-3 border-t border-[#00d9ff]/20 bg-[#111111] grid-pattern-dense">
          <p className="text-xs text-[#666666] mb-2 tech-text uppercase tracking-wider">Try asking:</p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((suggestion, i) => (
              <button
                key={i}
                onClick={() => onSuggestionClick(suggestion)}
                className="text-xs px-2 py-1 bg-[#0f0f0f] hover:bg-[#1a1a1a] text-[#b3b3b3] hover:text-[#00d9ff] rounded-sm border border-[#00d9ff]/20 hover:border-[#00d9ff]/40 transition-colors"
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input Form */}
      <form onSubmit={handleSubmit} className="border-t border-[#00d9ff]/20 p-4 bg-[#111111]">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isContextValid
                ? "Ask about players or tactics..."
                : "Context loading..."
            }
            disabled={!isContextValid || chat.status === "streaming"}
            className="flex-1 bg-[#0f0f0f] text-white rounded-sm px-4 py-2 border border-[#00d9ff]/20 focus:outline-none focus:ring-1 focus:ring-[#00d9ff] focus:border-[#00d9ff]/60 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={isDisabled}
            className="bg-[#0066ff] hover:bg-[#0052cc] disabled:bg-[#111111] text-white px-4 py-2 rounded-sm border border-[#00d9ff]/30 transition-colors disabled:cursor-not-allowed disabled:border-[#00d9ff]/10"
          >
            {chat.status === "streaming" ? (
              <div className="w-5 h-5 border border-white border-t-transparent rounded-sm animate-spin" />
            ) : (
              "Send"
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
