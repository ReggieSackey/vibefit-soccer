"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface MarkdownContentProps {
  content: string;
  className?: string;
}

/**
 * Renders markdown content with proper styling for chat messages
 */
export function MarkdownContent({ content, className = "" }: MarkdownContentProps) {
  return (
    <div className={`markdown-content ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          // Headings
          h1: ({ node, ...props }) => (
            <h1 className="text-xl font-bold mb-2 mt-4 first:mt-0" {...props} />
          ),
          h2: ({ node, ...props }) => (
            <h2 className="text-lg font-bold mb-2 mt-3 first:mt-0" {...props} />
          ),
          h3: ({ node, ...props }) => (
            <h3 className="text-base font-semibold mb-1 mt-2 first:mt-0" {...props} />
          ),
          // Paragraphs
          p: ({ node, ...props }) => (
            <p className="mb-2 last:mb-0 leading-relaxed" {...props} />
          ),
          // Lists
          ul: ({ node, ...props }) => (
            <ul className="list-disc list-inside mb-2 space-y-1 ml-2" {...props} />
          ),
          ol: ({ node, ...props }) => (
            <ol className="list-decimal list-inside mb-2 space-y-1 ml-2" {...props} />
          ),
          li: ({ node, ...props }) => (
            <li className="leading-relaxed" {...props} />
          ),
          // Code blocks
          code: ({ node, className, children, ...props }: any) => {
            const isInline = !className;
            if (isInline) {
              return (
                <code
                  className="bg-[#0f0f0f] text-[#00d9ff] px-1.5 py-0.5 rounded-sm text-sm font-mono border border-[#00d9ff]/20"
                  {...props}
                >
                  {children}
                </code>
              );
            }
            return (
              <code
                className="block bg-[#0f0f0f] p-3 rounded-sm overflow-x-auto text-sm font-mono mb-2 border border-[#00d9ff]/20"
                {...props}
              >
                {children}
              </code>
            );
          },
          pre: ({ node, ...props }) => (
            <pre className="bg-[#0f0f0f] p-3 rounded-sm overflow-x-auto mb-2 border border-[#00d9ff]/20" {...props} />
          ),
          // Links
          a: ({ node, ...props }) => (
            <a
              className="text-[#00d9ff] hover:text-[#0066ff] underline"
              target="_blank"
              rel="noopener noreferrer"
              {...props}
            />
          ),
          // Blockquotes
          blockquote: ({ node, ...props }) => (
            <blockquote
              className="border-l-2 border-[#00d9ff]/40 pl-4 italic my-2 text-[#b3b3b3]"
              {...props}
            />
          ),
          // Strong and emphasis
          strong: ({ node, ...props }) => (
            <strong className="font-semibold text-white" {...props} />
          ),
          em: ({ node, ...props }) => (
            <em className="italic" {...props} />
          ),
          // Horizontal rule
          hr: ({ node, ...props }) => (
            <hr className="border-gray-700 my-3" {...props} />
          ),
          // Tables (from remark-gfm)
          table: ({ node, ...props }) => (
            <div className="overflow-x-auto my-2">
              <table className="min-w-full border-collapse border border-[#00d9ff]/20" {...props} />
            </div>
          ),
          thead: ({ node, ...props }) => (
            <thead className="bg-[#111111]" {...props} />
          ),
          tbody: ({ node, ...props }) => (
            <tbody {...props} />
          ),
          tr: ({ node, ...props }) => (
            <tr className="border-b border-[#00d9ff]/20" {...props} />
          ),
          th: ({ node, ...props }) => (
            <th className="border border-[#00d9ff]/20 px-3 py-2 text-left font-semibold text-white" {...props} />
          ),
          td: ({ node, ...props }) => (
            <td className="border border-[#00d9ff]/20 px-3 py-2 text-[#b3b3b3]" {...props} />
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}


