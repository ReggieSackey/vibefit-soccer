"use client";

import { Football, Wrench } from "lucide-react";
import { useChat } from "@ai-sdk/react";
import { useState } from "react";
import { MarkdownContent } from "@/app/components/Chat/MarkdownContent";

export default function ChatPage() {
  const { messages, input, handleInputChange, handleSubmit, isLoading } = useChat();
  const [exampleQuery, setExampleQuery] = useState<string>("");

  const exampleQueries = [
    "Find me a pacy, clinical finisher",
    "Who are the best strikers for Amorim's system?",
    "How does Gyökeres fit as a CF?",
    "Compare Kane and Haaland as strikers",
    "Show me progressive midfielders",
  ];

  const handleExampleClick = (query: string) => {
    setExampleQuery(query);
    // Trigger submission with the example query
    const syntheticEvent = {
      preventDefault: () => {},
    } as React.FormEvent<HTMLFormElement>;
    handleInputChange({
      target: { value: query },
    } as React.ChangeEvent<HTMLInputElement>);
    setTimeout(() => handleSubmit(syntheticEvent), 100);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-900 to-gray-800 text-white">
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        {/* Header */}
        <div className="mb-8 text-center">
          <h1 className="text-4xl font-bold mb-2 bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent flex items-center justify-center gap-3">
            <Football size={40} className="text-blue-400" />
            VibeFit Soccer AI
          </h1>
          <p className="text-gray-400">
            Explore football players through vibe-based tactical analysis
          </p>
        </div>

        {/* Example Queries */}
        {messages.length === 0 && (
          <div className="mb-8 bg-gray-800/50 rounded-lg p-6 border border-gray-700">
            <h2 className="text-lg font-semibold mb-4 text-gray-300">
              Try these example queries:
            </h2>
            <div className="flex flex-wrap gap-2">
              {exampleQueries.map((query, index) => (
                <button
                  key={index}
                  onClick={() => handleExampleClick(query)}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-sm transition-colors"
                >
                  {query}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Chat Messages */}
        <div className="mb-6 space-y-4 max-h-[60vh] overflow-y-auto">
          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex ${
                message.role === "user" ? "justify-end" : "justify-start"
              }`}
            >
              <div
                className={`max-w-[80%] rounded-lg px-4 py-3 ${
                  message.role === "user"
                    ? "bg-blue-600 text-white"
                    : "bg-gray-700 text-gray-100"
                }`}
              >
                {message.role === "assistant" && (
                  <div className="flex items-center mb-2">
                    <span className="text-xs font-semibold text-blue-400">
                      VibeFit AI
                    </span>
                  </div>
                )}
                <MarkdownContent content={message.content} />
                {message.toolInvocations?.map((invocation) => (
                  <div
                    key={invocation.toolCallId}
                    className="mt-3 p-3 bg-gray-800/50 rounded border border-gray-600 text-xs"
                  >
                    <div className="font-semibold text-purple-400 mb-1 flex items-center gap-2">
                      <Wrench size={14} />
                      <span>{invocation.toolName}</span>
                    </div>
                    {invocation.state === "result" && (
                      <pre className="text-gray-400 overflow-x-auto whitespace-pre-wrap">
                        {JSON.stringify(invocation.result, null, 2)}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
          {isLoading && (
            <div className="flex justify-start">
              <div className="bg-gray-700 rounded-lg px-4 py-3">
                <div className="flex items-center space-x-2">
                  <div className="w-2 h-2 bg-blue-400 rounded-full animate-bounce" />
                  <div className="w-2 h-2 bg-blue-400 rounded-full animate-bounce delay-100" />
                  <div className="w-2 h-2 bg-blue-400 rounded-full animate-bounce delay-200" />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Input Form */}
        <form
          onSubmit={handleSubmit}
          className="bg-gray-800 rounded-lg p-4 border border-gray-700"
        >
          <div className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={handleInputChange}
              placeholder="Ask about players, tactics, or roles..."
              className="flex-1 bg-gray-900 text-white px-4 py-3 rounded-lg border border-gray-600 focus:outline-none focus:border-blue-500"
              disabled={isLoading}
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded-lg font-semibold transition-colors"
            >
              {isLoading ? "..." : "Send"}
            </button>
          </div>
        </form>

        {/* Info Footer */}
        <div className="mt-6 text-center text-sm text-gray-500">
          <p>
            Powered by Convex, Vercel AI SDK, and GPT-4
          </p>
        </div>
      </div>
    </div>
  );
}

