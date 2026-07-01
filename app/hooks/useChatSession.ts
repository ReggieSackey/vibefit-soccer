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
  const togglePinMutation = useMutation(api.chatSessions.togglePin);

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
      try {
        await togglePinMutation({ sessionId });
        console.log(`✅ Session pin toggled: ${sessionId}`);
      } catch (error) {
        console.error("Failed to toggle pin:", error);
        throw error;
      }
    },
    [togglePinMutation]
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




