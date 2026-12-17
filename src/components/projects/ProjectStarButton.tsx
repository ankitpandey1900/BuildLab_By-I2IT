"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Star } from "lucide-react";

export interface ProjectStarButtonProps {
  projectId: string;
  initialCount?: number;
  initialStarred?: boolean;
  isGuest?: boolean;
  compact?: boolean;
  onCountChange?: (starred: boolean, count: number) => void;
}

export const ProjectStarButton: React.FC<ProjectStarButtonProps> = ({
  projectId,
  initialCount = 0,
  initialStarred = false,
  isGuest = false,
  compact = false,
  onCountChange,
}) => {
  const router = useRouter();
  const [count, setCount] = useState<number>(initialCount);
  const [starred, setStarred] = useState<boolean>(initialStarred);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setCount(initialCount);
  }, [initialCount]);

  useEffect(() => {
    setStarred(initialStarred);
  }, [initialStarred]);

  useEffect(() => {
    const controller = new AbortController();

    async function syncStarState() {
      try {
        const response = await fetch(`/api/projects/${projectId}/star`, {
          method: "GET",
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) return;
        const data = (await response.json()) as {
          count?: number;
          starred?: boolean;
        };
        if (controller.signal.aborted) return;
        if (typeof data.count === "number") {
          setCount(data.count);
        }
        if (typeof data.starred === "boolean") {
          setStarred(data.starred);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
      }
    }

    void syncStarState();
    return () => controller.abort();
  }, [projectId]);

  const handleToggle = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setFeedback(null);

    if (isGuest) {
      setFeedback("Sign in to star projects.");
      router.push("/sign-in");
      return;
    }

    if (busy) return;

    const prevStarred = starred;
    const prevCount = count;
    const nextStarred = !prevStarred;
    const nextCount = Math.max(0, prevCount + (nextStarred ? 1 : -1));

    setStarred(nextStarred);
    setCount(nextCount);
    setBusy(true);

    try {
      const response = await fetch(`/api/projects/${projectId}/star`, {
        method: "POST",
      });

      if (response.status === 401) {
        setStarred(prevStarred);
        setCount(prevCount);
        setFeedback("Sign in to star projects.");
        router.push("/sign-in");
        return;
      }

      if (!response.ok) {
        throw new Error("Failed to update star.");
      }

      const data = (await response.json()) as {
        starred?: boolean;
        count?: number;
      };
      const resolvedStarred =
        typeof data.starred === "boolean" ? data.starred : nextStarred;
      const resolvedCount =
        typeof data.count === "number" ? data.count : nextCount;

      setStarred(resolvedStarred);
      setCount(resolvedCount);
      onCountChange?.(resolvedStarred, resolvedCount);
    } catch {
      // Optimistic rollback on failure
      setStarred(prevStarred);
      setCount(prevCount);
      setFeedback("Unable to update star.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={handleToggle}
        disabled={busy}
        aria-pressed={starred}
        title={isGuest ? "Sign in to star this project" : starred ? "Remove star" : "Star project"}
        className={`inline-flex items-center gap-1.5 font-mono text-[11.5px] rounded-md border transition-colors cursor-pointer ${
          compact ? "px-2 py-0.5" : "px-2.5 py-1"
        } ${
          starred
            ? "bg-amber-500/15 border-amber-500/35 text-amber-300"
            : "bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-amber-500/30"
        }`}
      >
        <Star
          size={12}
          className={
            starred ? "text-amber-400 fill-amber-400" : "text-[var(--text-tertiary)]"
          }
        />
        <span>{compact ? count : `${count} stars`}</span>
      </button>
      {feedback && (
        <span className="text-[10.5px] text-amber-400 font-mono">{feedback}</span>
      )}
    </div>
  );
};
