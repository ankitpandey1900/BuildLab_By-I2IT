"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowUp, Code2, Plus, Smile } from "lucide-react";

interface MessageComposerProps {
  mentorName: string;
  contextTaskTitle?: string;
  disabled: boolean;
  sending: boolean;
  onSend: (content: string) => Promise<boolean>;
  onTypingChange: (isTyping: boolean) => void;
}

const QUICK_EMOJIS = ["👍", "🙏", "🚀", "👀", "✅", "💡"];

export const MessageComposer: React.FC<MessageComposerProps> = ({
  mentorName,
  contextTaskTitle,
  disabled,
  sending,
  onSend,
  onTypingChange,
}) => {
  const [content, setContent] = useState("");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);
  const emojiRef = useRef<HTMLDivElement>(null);

  const firstName = mentorName.trim().split(/\s+/)[0] || "mentor";
  const placeholder = contextTaskTitle
    ? `Message ${firstName} about "${contextTaskTitle}"...`
    : `Message ${firstName} about this project...`;

  useEffect(() => {
    if (!showEmojiPicker) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (emojiRef.current && !emojiRef.current.contains(e.target as Node)) {
        setShowEmojiPicker(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showEmojiPicker]);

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
    if (!trimmed || disabled || sending) return;

    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingChange(false);
    }

    const ok = await onSend(trimmed);
    if (ok) {
      setContent("");
    }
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
    <div className="bg-[#111114] border-t border-[#29292f] p-[14px] shrink-0">
      <div className="bg-[#18181b] border border-[#393342] focus-within:border-[#8b5cf6]/70 rounded-[9px] p-[10px] flex flex-col gap-[6px]">
        <textarea
          rows={2}
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            notifyTyping(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          placeholder={
            disabled
              ? "Chat composer disabled while offline or without an active shared task"
              : placeholder
          }
          className="w-full resize-none bg-transparent text-[12px] text-[#f4f4f5] placeholder:text-[#a1a1aa] outline-none disabled:opacity-50"
        />

        {/* Composer tools (Figma 49:145) */}
        <div className="flex items-center justify-between gap-2 h-[26px]">
          <div className="flex items-center gap-[12px] text-[#a1a1aa]">
            <button
              type="button"
              disabled={disabled}
              onClick={() => insertSnippet("Question: ")}
              title="Insert structured question prompt"
              className="hover:text-[#f4f4f5] cursor-pointer disabled:opacity-40"
            >
              <Plus size={15} />
            </button>

            <button
              type="button"
              disabled={disabled}
              onClick={() => insertSnippet("```\n\n```")}
              title="Insert code snippet block"
              className="hover:text-[#f4f4f5] cursor-pointer disabled:opacity-40"
            >
              <Code2 size={14} />
            </button>

            <div className="relative" ref={emojiRef}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => setShowEmojiPicker((v) => !v)}
                title="Insert reaction"
                className="hover:text-[#f4f4f5] cursor-pointer disabled:opacity-40 flex items-center"
              >
                <Smile size={14} />
              </button>

              {showEmojiPicker && (
                <div className="absolute bottom-full left-0 mb-2 z-30 flex items-center gap-1 rounded-[8px] border border-[#29292f] bg-[#18181b] p-1.5 shadow-xl">
                  {QUICK_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        setContent((prev) => `${prev}${emoji}`);
                        setShowEmojiPicker(false);
                      }}
                      className="size-7 rounded hover:bg-[#22202b] flex items-center justify-center text-sm cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-[9px] text-[#71717a] whitespace-nowrap">
              Enter to send &nbsp;·&nbsp; Shift + Enter for new line
            </span>

            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={disabled || sending || !content.trim()}
              aria-label="Send message"
              className="h-[26px] w-[30px] rounded-[7px] bg-[#8b5cf6] hover:bg-[#7c3aed] text-white flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ArrowUp size={15} strokeWidth={2.5} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
