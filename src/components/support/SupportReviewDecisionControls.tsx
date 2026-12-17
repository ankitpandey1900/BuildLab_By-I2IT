"use client";

import React, { useState } from "react";
import { AlertCircle, CheckCircle2, Clock, ShieldCheck, XCircle } from "lucide-react";
import { canReviewSupport } from "@/lib/permissions";
import type { SupportAppStatus } from "@/types";

export type SupportReviewDecision = "approved" | "changes_requested" | "declined";

export interface SupportReviewDecisionControlsProps {
  projectId: string;
  projectName?: string;
  currentStatus?: SupportAppStatus | string;
  currentUserRole?: string | null;
  onReviewDecision?: (
    projectId: string,
    decision: SupportReviewDecision,
    notes: string
  ) => Promise<void> | void;
}

const DECISION_LABELS: Record<SupportReviewDecision, string> = {
  approved: "Approve Sponsorship",
  changes_requested: "Request Changes",
  declined: "Decline Application",
};

export const SupportReviewDecisionControls: React.FC<
  SupportReviewDecisionControlsProps
> = ({
  projectId,
  projectName,
  currentStatus,
  currentUserRole,
  onReviewDecision,
}) => {
  const [notes, setNotes] = useState("");
  const [noConflictDeclared, setNoConflictDeclared] = useState(false);
  const [pendingDecision, setPendingDecision] =
    useState<SupportReviewDecision | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const isReviewer = canReviewSupport(currentUserRole || "");

  if (!isReviewer) {
    return (
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4 space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-pure)]">
          <ShieldCheck size={14} className="text-blue-400" />
          <span>Reviewer Decision Controls (Read-Only)</span>
        </div>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Only authorized community reviewers, moderators, or platform administrators can approve, request changes on, or decline sponsorship applications.
        </p>
        {currentStatus && (
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--text-tertiary)] pt-1">
            <Clock size={12} />
            <span>Current status: {currentStatus.replace("_", " ")}</span>
          </div>
        )}
      </div>
    );
  }

  const handleRequestConfirmation = (decision: SupportReviewDecision) => {
    setError(null);
    setSuccessMessage(null);

    if (!noConflictDeclared) {
      setError("Please confirm the conflict-of-interest declaration before recording a decision.");
      return;
    }

    if (
      (decision === "changes_requested" || decision === "declined") &&
      notes.trim().length < 5
    ) {
      setError("Please provide reviewer notes explaining the requested changes or reason.");
      return;
    }

    setPendingDecision(decision);
  };

  const handleConfirmDecision = async () => {
    if (!pendingDecision) return;
    setSubmitting(true);
    setError(null);
    setSuccessMessage(null);

    const trimmedNotes =
      notes.trim() || "Review completed per campus support governance criteria.";

    try {
      if (onReviewDecision) {
        await onReviewDecision(projectId, pendingDecision, trimmedNotes);
      } else {
        const res = await fetch(`/api/support-applications/${projectId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision: pendingDecision,
            notes: trimmedNotes,
          }),
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as {
            message?: string;
          } | null;
          throw new Error(body?.message || "Unable to record review decision.");
        }
      }

      setSuccessMessage(`Decision recorded: ${DECISION_LABELS[pendingDecision]}.`);
      setPendingDecision(null);
      setNotes("");
      setNoConflictDeclared(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to submit review decision."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <ShieldCheck size={15} className="text-emerald-400" />
          <h4 className="text-xs font-bold text-[var(--text-pure)]">
            Support Review Decision{projectName ? ` · ${projectName}` : ""}
          </h4>
        </div>
        {currentStatus && (
          <span className="text-[10.5px] font-mono px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
            Status: {currentStatus.replace("_", " ")}
          </span>
        )}
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor={`reviewer-notes-${projectId}`}
          className="text-[11px] font-medium text-[var(--text-secondary)] block"
        >
          Reviewer Notes & Governance Feedback
        </label>
        <textarea
          id={`reviewer-notes-${projectId}`}
          rows={3}
          value={notes}
          disabled={submitting}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Document evaluation rubric notes, milestone conditions, or required changes..."
          className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-pure)] placeholder:text-[var(--text-tertiary)] outline-none focus:border-[var(--accent-primary)] resize-none"
        />
      </div>

      <label className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
        <input
          type="checkbox"
          checked={noConflictDeclared}
          disabled={submitting}
          onChange={(e) => setNoConflictDeclared(e.target.checked)}
          className="mt-0.5 rounded border-[var(--border-default)]"
        />
        <span>
          I declare no conflict of interest with this project&apos;s owners or contributors.
        </span>
      </label>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-500/25 bg-red-500/10 p-2.5 text-[11px] text-red-400">
          <AlertCircle size={14} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {successMessage && (
        <div className="flex items-start gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-2.5 text-[11px] text-emerald-400">
          <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
          <span>{successMessage}</span>
        </div>
      )}

      {pendingDecision ? (
        <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 p-3 space-y-2.5">
          <p className="text-xs font-medium text-[var(--text-pure)]">
            Confirm action: <span className="text-amber-400">{DECISION_LABELS[pendingDecision]}</span>?
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirmDecision}
              className="btn btn-primary btn-sm text-xs cursor-pointer"
            >
              {submitting ? "Submitting…" : "Confirm Decision"}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => setPendingDecision(null)}
              className="btn btn-secondary btn-sm text-xs cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleRequestConfirmation("approved")}
            className="btn btn-sm text-xs bg-emerald-600 hover:bg-emerald-700 text-white border-transparent flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 size={13} />
            <span>Approve</span>
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => handleRequestConfirmation("changes_requested")}
            className="btn btn-secondary btn-sm text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <AlertCircle size={13} className="text-amber-400" />
            <span>Request Changes</span>
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => handleRequestConfirmation("declined")}
            className="btn btn-sm text-xs bg-red-600/90 hover:bg-red-700 text-white border-transparent flex items-center gap-1.5 cursor-pointer"
          >
            <XCircle size={13} />
            <span>Decline</span>
          </button>
        </div>
      )}
    </div>
  );
};
