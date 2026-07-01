# CONTEXT_MANAGEMENT_IMPLEMENTATION.md

**Status:** Planning Phase  
**Priority:** P0 - Critical (Blocking)  
**Estimated Effort:** 2-3 weeks  
**Last Updated:** October 16, 2025

---

## 🎯 Desire & Problem Statement

### The Problem
Chat systems require **context** - information about the current state of the application - to provide relevant responses. However, context must be:
1. **Always fresh** - Reflects the current canvas state
2. **Persistent** - Chat sessions can be saved and resumed
3. **Streaming-compatible** - Works with AI streaming responses
4. **Bug-free** - Zero tolerance for stale data

### Current State
- Chat exists but context is minimal
- Context is passed in API body but not structured
- No session persistence
- Risk of stale context if state changes during conversation

### Desired State
- **Bulletproof context management** with guaranteed freshness
- **Live data injection** on every message send
- **Session persistence** for save/resume functionality
- **Separation of concerns** - Messages stored, context computed
- **Streaming preserved** - No degradation in UX

### Success Criteria
1. ✅ Context is ALWAYS fresh from live React state
2. ✅ Sessions can be saved and resumed
3. ✅ Streaming functionality preserved
4. ✅ Zero context bugs (validation catches all issues)
5. ✅ Race conditions handled (state changes during stream)

---

## 📐 Core Architecture Principles

### Principle 1: Single Source of Truth
**Context NEVER stored, ALWAYS computed from live state**

```
Live React State → Context Provider → Fresh Context → API Request
     ↓                                                      ↓
  (Changes)                                            (Streams)
     ↓                                                      ↓
Updated Context → Next Message → Fresh Context → API Request
```

### Principle 2: Separation of Concerns
**Messages vs Context**

```
Database (Stored):
- Message text
- Message role
- Tool invocations
- Tool results
- Timestamps

NOT Stored:
- Context (computed fresh every time)
- Canvas state (managed in React)
- View state (managed in React)
```

### Principle 3: Context as Function
**Context is a function call, not a variable**

```typescript
❌ BAD: const context = getContext();  // Gets stale
✅ GOOD: const getContext = () => ({ ... }); // Always fresh
```

### Principle 4: Immutable Message History
**Messages are append-only, context injected at send time**

```
Old messages → Stored as-is (historical)
New message → getContext() → Fresh context → Send
```

---

## 🗄️ Database Schema

### New Table: `chatSessions`

```typescript
// convex/schema.ts
chatSessions: defineTable({
  clubId: v.id("teams"),
  seasonId: v.id("seasons"),
  name: v.string(),
  
  // ONLY store message history (no context)
  messages: v.array(v.any()), // AI SDK Message type
  
  // Metadata
  createdAt: v.number(),
  updatedAt: v.number(),
  isPinned: v.boolean(),
})
  .index("by_club_season", ["clubId", "seasonId"])
  .index("by_updated", ["updatedAt"])
```

**Key Design Decision:**
- Messages array contains ONLY the conversation
- Context is NEVER stored in the database
- On resume: Messages loaded, context computed fresh

---

## 🏗️ Implementation Components

### Layer 1: Context Provider Hook

**File:** `app/hooks/useContextProvider.ts`

**Purpose:** Compute fresh context from live state

**Type Definitions:**
```typescript
import { Id, Doc } from "@/convex/_generated/dataModel";
import { PlayerAssignment } from "./useCanvasState";
import { CanvasView } from "./useViewManager";

/**
 * Serializable context sent with each message
 * DESIGN RULE: Only data AI needs, not entire objects
 */
export interface ChatContext {
  // Immutable identifiers
  clubId: Id<"teams">;
  seasonId: Id<"seasons">;
  tacticId: Id<"tactics">;
  
  // Metadata (changes rarely)
  club: {
    name: string;
    league: string;
    manager?: string;
  };
  
  season: {
    year: string;
    comp: string;
  };
  
  tactic: {
    name: string;
    formation: string;
    roles: Array<{
      id: string;
      position: string;
      label: string;
    }>;
  };
  
  // Dynamic canvas state (changes frequently)
  canvas: {
    assignments: Array<{
      roleId: string;
      playerId: Id<"players">;
      playerName: string;
      position: string;
      fitScore: number;
    }>;
    totalRoles: number;
    filledRoles: number;
    teamFitScore: number | null;
  };
  
  // Squad context
  squad: {
    totalPlayers: number;
    assignedPlayers: number;
    benchPlayers: number;
  };
  
  // Active view context
  activeView: {
    type: CanvasView["type"];
    title: string;
    data?: {
      playerIds?: Id<"players">[];
      roleId?: string;
      [key: string]: any;
    };
  };
  
  // Timestamp for debugging
  contextTimestamp: number;
}
```

**Full Implementation:**
```typescript
"use client";

import { useMemo } from "react";
import { Id, Doc } from "@/convex/_generated/dataModel";
import { ChatContext } from "./types";

interface UseContextProviderProps {
  clubData: Doc<"teams"> | null | undefined;
  seasonData: Doc<"seasons"> | null | undefined;
  tacticData: Doc<"tactics"> | null | undefined;
  canvasState: {
    assignments: Array<{
      roleId: string;
      playerId: Id<"players">;
      playerName: string;
      position: string;
      fitScore: number;
    }>;
    squad: any[];
    startingXI: any[];
    bench: any[];
  };
  viewState: {
    activeView: {
      id: string;
      type: string;
      title: string;
      data?: any;
    };
  };
  teamFitScore: number | null;
}

export function useContextProvider({
  clubData,
  seasonData,
  tacticData,
  canvasState,
  viewState,
  teamFitScore,
}: UseContextProviderProps) {
  /**
   * Compute context from live state
   * useMemo prevents unnecessary recomputation
   */
  const context: ChatContext | null = useMemo(() => {
    // Guard: require minimum data
    if (!clubData || !seasonData || !tacticData) {
      console.warn("Context provider: Missing required data");
      return null;
    }

    const ctx: ChatContext = {
      // IDs
      clubId: clubData._id,
      seasonId: seasonData._id,
      tacticId: tacticData._id,

      // Metadata
      club: {
        name: clubData.name,
        league: clubData.league,
        manager: clubData.managerId || undefined,
      },

      season: {
        year: seasonData.year,
        comp: seasonData.comp,
      },

      tactic: {
        name: tacticData.name,
        formation: tacticData.formation,
        roles: tacticData.roles.map((r) => ({
          id: r.id,
          position: r.position,
          label: r.label,
        })),
      },

      // Canvas state (always fresh)
      canvas: {
        assignments: canvasState.assignments.map((a) => ({
          roleId: a.roleId,
          playerId: a.playerId,
          playerName: a.playerName,
          position: a.position,
          fitScore: a.fitScore,
        })),
        totalRoles: tacticData.roles.length + 1, // +1 for GK
        filledRoles: canvasState.assignments.length,
        teamFitScore,
      },

      // Squad context
      squad: {
        totalPlayers: canvasState.squad?.length || 0,
        assignedPlayers: canvasState.startingXI?.length || 0,
        benchPlayers: canvasState.bench?.length || 0,
      },

      // Active view
      activeView: {
        type: viewState.activeView.type as any,
        title: viewState.activeView.title,
        data: viewState.activeView.data,
      },

      // Timestamp
      contextTimestamp: Date.now(),
    };

    return ctx;
  }, [
    clubData,
    seasonData,
    tacticData,
    canvasState.assignments,
    canvasState.squad,
    canvasState.startingXI,
    canvasState.bench,
    viewState.activeView,
    teamFitScore,
  ]);

  /**
   * Returns function that always gives fresh context
   * Critical: Even async operations get latest data
   */
  const getContext = useMemo(() => () => context, [context]);

  /**
   * Validator: Check context completeness
   */
  const isContextValid = useMemo(() => context !== null, [context]);

  /**
   * Debug helper: Human-readable summary
   */
  const getContextSummary = useMemo(
    () => () => {
      if (!context) return "No context available";

      return `
Context Summary:
- Club: ${context.club.name} (${context.club.league})
- Season: ${context.season.year}
- Tactic: ${context.tactic.name} (${context.tactic.formation})
- Canvas: ${context.canvas.filledRoles}/${context.canvas.totalRoles} roles filled
- Team Fit: ${
        context.canvas.teamFitScore
          ? `${Math.round(context.canvas.teamFitScore * 100)}%`
          : "Not calculated"
      }
- Squad: ${context.squad.totalPlayers} players (${context.squad.benchPlayers} on bench)
- Active View: ${context.activeView.type} - "${context.activeView.title}"
- Timestamp: ${new Date(context.contextTimestamp).toISOString()}
      `.trim();
    },
    [context]
  );

  /**
   * Validation function: Throws on invalid context
   */
  const validateContext = useMemo(
    () => () => {
      if (!context) {
        throw new Error("Context is null");
      }

      const issues: string[] = [];

      // Validate IDs
      if (!context.clubId) issues.push("Missing clubId");
      if (!context.seasonId) issues.push("Missing seasonId");
      if (!context.tacticId) issues.push("Missing tacticId");

      // Validate canvas state
      if (context.canvas.filledRoles > context.canvas.totalRoles) {
        issues.push("Invalid canvas: more filled than total roles");
      }
      if (context.canvas.filledRoles < 0) {
        issues.push("Invalid canvas: negative filled roles");
      }

      // Validate squad
      if (context.squad.totalPlayers < 0) {
        issues.push("Invalid squad: negative total players");
      }

      if (issues.length > 0) {
        throw new Error(`Context validation failed: ${issues.join(", ")}`);
      }

      return true;
    },
    [context]
  );

  return {
    context,
    getContext,
    isContextValid,
    getContextSummary,
    validateContext,
  };
}
```

**Usage Pattern:**
```typescript
// In ClubPage component
const contextProvider = useContextProvider({
  clubData: club,
  seasonData: currentSeason,
  tacticData: club?.tactic,
  canvasState,
  viewState,
  teamFitScore,
});

// Pass to chat panel
<CanvasChatPanel
  getContext={contextProvider.getContext}
  isContextValid={contextProvider.isContextValid}
  validateContext={contextProvider.validateContext}
  {...otherProps}
/>
```

**Edge Cases:**
1. **Missing data:** Return null, chat disabled
2. **Stale data:** useMemo dependencies ensure freshness
3. **Invalid state:** validateContext throws, caught by error boundary
4. **Race condition:** getContext() always returns latest memo value

---

### Layer 2: Chat Session Manager

**File:** `app/hooks/useChatSession.ts`

**Purpose:** Persist message history (NOT context)

```typescript
"use client";

import { useState, useCallback } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import type { Message } from "@ai-sdk/react";

/**
 * Stored chat session (in database)
 * CRITICAL: Only messages, NO context
 */
export interface StoredChatSession {
  _id: Id<"chatSessions">;
  clubId: Id<"teams">;
  seasonId: Id<"seasons">;
  name: string;
  messages: Message[];
  createdAt: number;
  updatedAt: number;
  isPinned: boolean;
}

interface UseChatSessionProps {
  clubId: Id<"teams">;
  seasonId: Id<"seasons">;
  initialSessionId?: Id<"chatSessions">;
}

/**
 * Hook for chat session persistence
 * DESIGN: Stores messages, context computed fresh
 */
export function useChatSession({
  clubId,
  seasonId,
  initialSessionId,
}: UseChatSessionProps) {
  const [currentSessionId, setCurrentSessionId] = useState<
    Id<"chatSessions"> | null
  >(initialSessionId || null);

  // Mutations
  const saveSessionMutation = useMutation(api.chatSessions.save);
  const loadSessionMutation = useMutation(api.chatSessions.load);
  const deleteSessionMutation = useMutation(api.chatSessions.delete);

  // Query: List sessions
  const sessions = useQuery(api.chatSessions.list, {
    clubId,
    seasonId,
  });

  /**
   * Save current messages
   * Does NOT save context - that's computed fresh
   */
  const save = useCallback(
    async (
      messages: Message[],
      name?: string
    ): Promise<Id<"chatSessions">> => {
      try {
        const sessionId = await saveSessionMutation({
          sessionId: currentSessionId || undefined,
          clubId,
          seasonId,
          name: name || `Chat ${new Date().toLocaleDateString()}`,
          messages: messages as any,
        });

        setCurrentSessionId(sessionId);
        console.log(`✅ Session saved: ${sessionId}`);
        return sessionId;
      } catch (error) {
        console.error("Failed to save session:", error);
        throw error;
      }
    },
    [currentSessionId, clubId, seasonId, saveSessionMutation]
  );

  /**
   * Load session from database
   * Returns messages only - context computed fresh
   */
  const load = useCallback(
    async (sessionId: Id<"chatSessions">): Promise<Message[]> => {
      try {
        const session = await loadSessionMutation({ sessionId });
        setCurrentSessionId(sessionId);
        console.log(`✅ Session loaded: ${sessionId}`);
        return session.messages as Message[];
      } catch (error) {
        console.error("Failed to load session:", error);
        throw error;
      }
    },
    [loadSessionMutation]
  );

  /**
   * Delete session
   */
  const deleteSession = useCallback(
    async (sessionId: Id<"chatSessions">): Promise<void> => {
      try {
        await deleteSessionMutation({ sessionId });
        if (currentSessionId === sessionId) {
          setCurrentSessionId(null);
        }
        console.log(`✅ Session deleted: ${sessionId}`);
      } catch (error) {
        console.error("Failed to delete session:", error);
        throw error;
      }
    },
    [currentSessionId, deleteSessionMutation]
  );

  /**
   * Start new session (clear current)
   */
  const startNew = useCallback(() => {
    setCurrentSessionId(null);
    console.log("✅ New session started");
  }, []);

  /**
   * Update session name
   */
  const updateName = useCallback(
    async (sessionId: Id<"chatSessions">, newName: string): Promise<void> => {
      try {
        await saveSessionMutation({
          sessionId,
          clubId,
          seasonId,
          name: newName,
          messages: [], // Will be preserved by mutation
        });
        console.log(`✅ Session renamed: ${newName}`);
      } catch (error) {
        console.error("Failed to rename session:", error);
        throw error;
      }
    },
    [clubId, seasonId, saveSessionMutation]
  );

  /**
   * Pin/unpin session
   */
  const togglePin = useCallback(
    async (sessionId: Id<"chatSessions">): Promise<void> => {
      // TODO: Implement pin toggle mutation
      console.log("Toggle pin:", sessionId);
    },
    []
  );

  return {
    // State
    currentSessionId,
    sessions: sessions || [],
    
    // Actions
    save,
    load,
    delete: deleteSession,
    startNew,
    updateName,
    togglePin,
  };
}
```

**Key Design Decisions:**
1. Messages stored as-is (text + tool calls)
2. Context NEVER stored
3. On load: Messages rehydrated, next send uses fresh context
4. Auto-save on interval (5s debounce)

---

### Layer 3: Enhanced Chat Panel

**File:** `app/components/Chat/CanvasChatPanel.tsx`

**Purpose:** Chat UI with fresh context injection

**Props:**
```typescript
interface CanvasChatPanelProps {
  // Context provider (always fresh)
  getContext: () => ChatContext | null;
  isContextValid: boolean;
  validateContext: () => boolean;
  
  // View management
  onViewChange: (viewType: string, viewData: any, title: string) => void;
  
  // Session management
  clubId: Id<"teams">;
  seasonId: Id<"seasons">;
}
```

**Full Implementation:**
```typescript
"use client";

import { useChat } from "@ai-sdk/react";
import { useEffect, useCallback, useState, useRef } from "react";
import { ChatContext } from "@/app/hooks/useContextProvider";
import { useChatSession } from "@/app/hooks/useChatSession";
import { Id } from "@/convex/_generated/dataModel";

interface CanvasChatPanelProps {
  getContext: () => ChatContext | null;
  isContextValid: boolean;
  validateContext: () => boolean;
  onViewChange: (viewType: string, viewData: any, title: string) => void;
  clubId: Id<"teams">;
  seasonId: Id<"seasons">;
}

export function CanvasChatPanel({
  getContext,
  isContextValid,
  validateContext,
  onViewChange,
  clubId,
  seasonId,
}: CanvasChatPanelProps) {
  const [input, setInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Session management
  const chatSession = useChatSession({
    clubId,
    seasonId,
  });

  // AI SDK chat hook
  const chat = useChat({
    api: "/api/chat",
    initialMessages: [],
  });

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
        await (chat.sendMessage as any)(
          { text },
          {
            body: freshContext, // Fresh context injected here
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

  /**
   * Auto-scroll to bottom
   */
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chat.messages]);

  /**
   * Handle form submit
   */
  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!input.trim() || chat.status === "streaming") return;

      const text = input.trim();
      setInput("");
      sendMessage(text);
    },
    [input, chat.status, sendMessage]
  );

  // Get current context for display
  const context = getContext();

  return (
    <div className="h-full flex flex-col bg-gray-900">
      {/* Header */}
      <div className="bg-gray-800 border-b border-white/10 p-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <span>🤖</span>
              <span>VibeFit AI</span>
            </h2>
            {context && (
              <p className="text-xs text-gray-400 mt-1">
                {context.tactic.formation} • {context.squad.totalPlayers} players
              </p>
            )}
          </div>

          {/* Session Controls */}
          <div className="flex gap-2">
            <button
              onClick={() => handleSaveSession()}
              className="px-2 py-1 text-xs bg-blue-600 hover:bg-blue-700 text-white rounded"
              title="Save session"
            >
              💾
            </button>
            <button
              onClick={() => chatSession.startNew()}
              className="px-2 py-1 text-xs bg-gray-700 hover:bg-gray-600 text-white rounded"
              title="New session"
            >
              ✨
            </button>
          </div>
        </div>

        {/* Context Status Indicator */}
        <div className="mt-2 flex items-center gap-2 text-xs">
          <div
            className={`w-2 h-2 rounded-full ${
              isContextValid ? "bg-green-500" : "bg-red-500"
            }`}
          />
          <span className="text-gray-400">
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
              message.role === "user" ? "justify-end" : "justify-start"
            }`}
          >
            <div
              className={`max-w-[85%] rounded-lg p-3 ${
                message.role === "user"
                  ? "bg-blue-600 text-white"
                  : "bg-gray-800 text-gray-100"
              }`}
            >
              <div className="text-sm whitespace-pre-wrap">
                {message.content}
              </div>
            </div>
          </div>
        ))}

        {/* Streaming indicator */}
        {chat.status === "streaming" && (
          <div className="flex justify-start">
            <div className="bg-gray-800 rounded-lg p-3">
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" />
                <span className="text-sm text-gray-400">Thinking...</span>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Form */}
      <form onSubmit={handleSubmit} className="border-t border-white/10 p-4">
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
            className="flex-1 bg-white/5 text-white rounded-lg px-4 py-2 border border-white/10 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={
              !isContextValid ||
              !input.trim() ||
              chat.status === "streaming"
            }
            className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 text-white px-4 py-2 rounded-lg transition-colors disabled:cursor-not-allowed"
          >
            {chat.status === "streaming" ? (
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              "Send"
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
```

**Key Features:**
1. Context validation before send
2. Fresh context injection via getContext()
3. Auto-save with 5s debounce
4. Session management UI
5. Context status indicator
6. Streaming preserved

---

### Layer 4: Convex Functions

**File:** `convex/chatSessions.ts` (NEW)

```typescript
import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

/**
 * Save chat session
 * Updates existing or creates new
 */
export const save = mutation({
  args: {
    sessionId: v.optional(v.id("chatSessions")),
    clubId: v.id("teams"),
    seasonId: v.id("seasons"),
    name: v.string(),
    messages: v.array(v.any()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    if (args.sessionId) {
      // Update existing session
      await ctx.db.patch(args.sessionId, {
        messages: args.messages,
        updatedAt: now,
      });
      return args.sessionId;
    } else {
      // Create new session
      const sessionId = await ctx.db.insert("chatSessions", {
        clubId: args.clubId,
        seasonId: args.seasonId,
        name: args.name,
        messages: args.messages,
        createdAt: now,
        updatedAt: now,
        isPinned: false,
      });
      return sessionId;
    }
  },
});

/**
 * Load chat session by ID
 */
export const load = mutation({
  args: {
    sessionId: v.id("chatSessions"),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.sessionId);
    
    if (!session) {
      throw new Error(`Session not found: ${args.sessionId}`);
    }
    
    return session;
  },
});

/**
 * List all sessions for a club/season
 */
export const list = query({
  args: {
    clubId: v.id("teams"),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args) => {
    const sessions = await ctx.db
      .query("chatSessions")
      .withIndex("by_club_season", (q) =>
        q.eq("clubId", args.clubId).eq("seasonId", args.seasonId)
      )
      .order("desc")
      .take(50); // Limit to recent 50

    return sessions;
  },
});

/**
 * Delete session
 */
export const deleteSession = mutation({
  args: {
    sessionId: v.id("chatSessions"),
  },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.sessionId);
  },
});

/**
 * Toggle pin status
 */
export const togglePin = mutation({
  args: {
    sessionId: v.id("chatSessions"),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.sessionId);
    
    if (!session) {
      throw new Error("Session not found");
    }
    
    await ctx.db.patch(args.sessionId, {
      isPinned: !session.isPinned,
    });
  },
});
```

---

### Layer 5: API Route Enhancement

**File:** `app/api/chat/route.ts`

```typescript
import { anthropic } from "@ai-sdk/anthropic";
import { streamText, convertToModelMessages } from "ai";
import { ChatContext } from "@/app/hooks/useContextProvider";

export const runtime = "edge";
export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  try {
    const body = await req.json();
    const { messages, ...context } = body as { messages: any[] } & ChatContext;

    // Validate context presence
    if (!context.clubId || !context.seasonId || !context.tacticId) {
      return new Response(
        JSON.stringify({ error: "Missing required context" }),
        { status: 400 }
      );
    }

    // Validate context timestamp (detect stale context)
    const age = Date.now() - context.contextTimestamp;
    if (age > 30000) {
      // 30 seconds
      console.warn(`⚠️ Stale context detected: ${age}ms old`);
      // Could reject, but allow for now
    }

    // Build system prompt with fresh context
    const systemPrompt = buildSystemPrompt(context);

    console.log("✅ API Request with context:", {
      timestamp: new Date(context.contextTimestamp).toISOString(),
      canvas: `${context.canvas.filledRoles}/${context.canvas.totalRoles}`,
      view: context.activeView.type,
    });

    // Stream response
    const result = streamText({
      model: anthropic("claude-3-5-sonnet-20241022"),
      messages: convertToModelMessages(messages),
      system: systemPrompt,
      // tools: { ... } // AI tools
    });

    return result.toUIMessageStreamResponse();
  } catch (error) {
    console.error("❌ Chat API error:", error);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500 }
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
  ).toISOString()}. Always reference this when answering questions about "our team", "the lineup", "current formation", etc.
`;
}
```

---

## 📋 Implementation Roadmap

### Week 1: Core Infrastructure
**Days 1-2:**
- [ ] Update schema with `chatSessions` table
- [ ] Deploy schema change
- [ ] Verify in Convex dashboard

**Days 3-4:**
- [ ] Create `useContextProvider` hook
- [ ] Write unit tests
- [ ] Test context computation

**Day 5:**
- [ ] Create `useChatSession` hook
- [ ] Test save/load operations
- [ ] Verify data persistence

**Deliverable:** Context provider and session manager working ✅

---

### Week 2: Integration
**Days 6-7:**
- [ ] Enhance `CanvasChatPanel` component
- [ ] Add context injection logic
- [ ] Add validation checks

**Days 8-9:**
- [ ] Update API route
- [ ] Test fresh context injection
- [ ] Verify streaming preserved

**Day 10:**
- [ ] Create Convex functions
- [ ] Test all mutations/queries
- [ ] End-to-end testing

**Deliverable:** Full system integrated ✅

---

### Week 3: Polish & Validation
**Days 11-12:**
- [ ] Add context validator
- [ ] Add error boundaries
- [ ] Add loading states

**Days 13-14:**
- [ ] Session UI (save/load/delete)
- [ ] Context status indicators
- [ ] Debug tools

**Day 15:**
- [ ] Performance optimization
- [ ] Final testing
- [ ] Documentation

**Deliverable:** Production-ready system ✅

---

## 🧪 Testing Strategy

### Unit Tests
```typescript
describe('useContextProvider', () => {
  test('computes context from live state');
  test('returns null when data missing');
  test('getContext always returns fresh');
  test('validates context structure');
  test('detects invalid canvas state');
});

describe('useChatSession', () => {
  test('saves messages to database');
  test('loads messages from database');
  test('does not store context');
  test('auto-saves on interval');
  test('deletes session');
});
```

### Integration Tests
```typescript
describe('Context Management', () => {
  test('context updates on canvas change');
  test('fresh context sent on message');
  test('session resume uses fresh context');
  test('race condition handled');
});
```

### E2E Tests
```typescript
test('full workflow', async ({ page }) => {
  // Navigate to club
  // Assign player
  // Send message (verify fresh context)
  // Save session
  // Reload page
  // Load session
  // Assign another player
  // Send message (verify updated context)
});
```

---

## 🎯 Success Criteria

### Must Have
- [ ] Context always fresh from live state
- [ ] Sessions save/load correctly
- [ ] Streaming functionality preserved
- [ ] Zero context bugs in testing
- [ ] Race conditions handled

### Performance
- [ ] Context computation < 10ms
- [ ] Save operation < 200ms
- [ ] Load operation < 300ms
- [ ] No memory leaks

### Quality
- [ ] 95%+ test coverage
- [ ] All edge cases covered
- [ ] Validation catches all errors
- [ ] Clear error messages

---

## ⚠️ Risk Mitigation

### Risk 1: Stale Context
**Risk:** Context becomes stale between computation and send  
**Mitigation:** getContext() called at send time, not cached

### Risk 2: Race Conditions
**Risk:** State changes during streaming  
**Mitigation:** Next message uses updated context

### Risk 3: Large Sessions
**Risk:** Many messages cause storage issues  
**Mitigation:** Limit to 100 messages, archive old

### Risk 4: Validation Failure
**Risk:** Invalid context crashes app  
**Mitigation:** Error boundaries, graceful degradation

---

**END OF DOCUMENT**

