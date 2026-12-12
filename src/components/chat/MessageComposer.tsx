"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowUp, Code2, Plus } from "lucide-react";

interface MessageComposerProps {
  mentorName: string;
  contextTaskTitle?: string;
  disabled: boolean;
  onSend: (content: string) => Promise<boolean>;
  onTypingChange: (isTyping: boolean) => void;
}

export const MessageComposer: React.FC<MessageComposerProps> = ({
  mentorName,
  contextTaskTitle,
  disabled,
  onSend,
  onTypingChange,
}) => {
  const [content, setContent] = useState("");
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);

  const firstName = mentorName.trim().split(/\s+/)[0] || "teammate";
  const placeholder = contextTaskTitle
    ? `Message ${firstName} about "${contextTaskTitle}"`
    : `Message ${firstName}`;

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      if (isTypingRef.current) {
        onTypingChange(false);
      }
    };
  }, [onTypingChange]);

  const notifyTyping = (nextValue: string) => {
    if (disabled) return;
    const hasText = nextValue.trim().length > 0;

    if (hasText && !isTypingRef.current) {
      isTypingRef.current = true;
      onTypingChange(true);
    }

    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
    }

    if (hasText) {
      typingTimerRef.current = setTimeout(() => {
        isTypingRef.current = false;
        onTypingChange(false);
      }, 2000);
    } else if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingChange(false);
    }
  };

  const handleSubmit = async () => {
    const trimmed = content.trim();
    if (!trimmed || disabled) return;

    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingChange(false);
    }

    setContent("");
    void onSend(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const insertSnippet = (snippet: string) => {
    setContent((prev) => {
      const next = prev ? `${prev}\n${snippet}` : snippet;
      notifyTyping(next);
      return next;
    });
  };

  return (
    <div className="bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] p-4 shrink-0">
      <div className="bg-[var(--input-bg)] border border-[var(--border-default)] focus-within:border-[var(--border-focus)] rounded-[var(--radius-md)] p-3 flex flex-col gap-2 transition-colors">
        <textarea
          rows={2}
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            notifyTyping(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          placeholder={disabled ? "Chat unavailable while offline" : placeholder}
          className="w-full resize-none bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] outline-none disabled:opacity-50"
        />

        <div className="flex items-center justify-between gap-2 h-7">
          <div className="flex items-center gap-2 text-[var(--text-tertiary)]">
            <button
              type="button"
              disabled={disabled}
              onClick={() => insertSnippet("Question: ")}
              title="Insert question prompt"
              aria-label="Insert question prompt"
              className="p-1 rounded-[var(--radius-xs)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer disabled:opacity-40"
            >
              <Plus size={16} strokeWidth={1.5} />
            </button>

            <button
              type="button"
              disabled={disabled}
              onClick={() => insertSnippet("```\n\n```")}
              title="Insert code block"
              aria-label="Insert code block"
              className="p-1 rounded-[var(--radius-xs)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer disabled:opacity-40"
            >
              <Code2 size={16} strokeWidth={1.5} />
            </button>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[var(--text-tertiary)] whitespace-nowrap">
              <kbd className="px-1.5 py-0.5 rounded-[var(--radius-xs)] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[11px] font-mono text-[var(--text-secondary)]">
                Enter
              </kbd>
              <span>to send</span>
              <span>·</span>
              <kbd className="px-1.5 py-0.5 rounded-[var(--radius-xs)] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[11px] font-mono text-[var(--text-secondary)]">
                Shift+Enter
              </kbd>
              <span>new line</span>
            </span>

            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={disabled || !content.trim()}
              aria-label="Send message"
              className="h-7 w-8 rounded-[var(--radius-sm)] bg-[var(--text-pure)] hover:opacity-90 text-[var(--text-inverse)] flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
            >
              <ArrowUp size={16} strokeWidth={2} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
