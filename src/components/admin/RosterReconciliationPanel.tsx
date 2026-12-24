"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";
import type {
  ReconcileDuplicateItem,
  ReconcileMatchedItem,
  ReconcileUnmatchedItem,
} from "@/app/api/admin/verifications/reconcile/route";

export interface RosterReconciliationPanelProps {
  onReconciled?: () => void;
}

interface ReconciliationReport {
  summary: {
    totalRows: number;
    uniqueRows: number;
    matchedCount: number;
    unmatchedCount: number;
    duplicateCount: number;
    departmentMismatchCount: number;
  };
  matched: ReconcileMatchedItem[];
  unmatched: ReconcileUnmatchedItem[];
  duplicates: ReconcileDuplicateItem[];
  departmentMismatches: ReconcileMatchedItem[];
}

export const RosterReconciliationPanel: React.FC<RosterReconciliationPanelProps> = ({
  onReconciled,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [csvText, setCsvText] = useState<string>("");
  const [report, setReport] = useState<ReconciliationReport | null>(null);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [activeReportTab, setActiveReportTab] = useState<
    "matched" | "mismatches" | "unmatched" | "duplicates"
  >("matched");
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const runPreview = async (rawCsv: string) => {
    setIsPreviewing(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const response = await fetch("/api/admin/verifications/reconcile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText: rawCsv, confirm: false }),
      });

      const payload = (await response.json()) as {
        message?: string;
        report?: ReconciliationReport;
      };

      if (!response.ok || !payload.report) {
        throw new Error(payload.message || "Failed to preview roster reconciliation.");
      }

      setReport(payload.report);
      // Pre-select only clean, unverified matches (exclude department mismatches for manual review)
      const cleanMatches = payload.report.matched
        .filter((item) => !item.departmentMismatch && item.currentStatus !== "VERIFIED")
        .map((item) => item.userId);
      setSelectedUserIds(cleanMatches);
      setActiveReportTab("matched");
    } catch (err) {
      setReport(null);
      setSelectedUserIds([]);
      setError(err instanceof Error ? err.message : "Failed to parse CSV roster.");
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    setCsvText(text);
    await runPreview(text);
    event.target.value = "";
  };

  const toggleUserSelection = (userId: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleConfirmReconciliation = async () => {
    if (!csvText || selectedUserIds.length === 0) return;
    setIsConfirming(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const response = await fetch("/api/admin/verifications/reconcile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csvText,
          confirm: true,
          selectedUserIds,
        }),
      });

      const payload = (await response.json()) as {
        message?: string;
        confirmedCount?: number;
        report?: ReconciliationReport;
      };

      if (!response.ok) {
        throw new Error(payload.message || "Failed to confirm roster reconciliation.");
      }

      if (payload.report) {
        setReport(payload.report);
      }
      setSuccessMessage(
        `Confirmed and verified ${payload.confirmedCount ?? selectedUserIds.length} student record(s) with audit logging.`
      );
      setSelectedUserIds([]);
      onReconciled?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to confirm reconciliation.");
    } finally {
      setIsConfirming(false);
    }
  };

  return (
    <section
      aria-label="Registrar roster reconciliation"
      className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <FileSpreadsheet size={16} className="text-emerald-400" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-pure)]">
              Registrar PRN Reconciliation
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Preview PRN matches, duplicates, and department mismatches before manual confirmation.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="btn btn-secondary btn-sm cursor-pointer">
            <Upload size={14} aria-hidden="true" />
            <span>{isPreviewing ? "Analyzing..." : "Upload Registrar CSV"}</span>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              disabled={isPreviewing || isConfirming}
              className="sr-only"
            />
          </label>
          {report && (
            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              className="btn btn-secondary btn-sm cursor-pointer"
            >
              {isExpanded ? "Hide Report" : "Show Report"}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
        >
          <XCircle size={14} className="mt-0.5 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="mt-3 flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200"
        >
          <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-400" />
          <span>{successMessage}</span>
        </div>
      )}

      {isPreviewing && (
        <div className="mt-4 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          <Loader2 size={14} className="animate-spin text-emerald-400" />
          <span>Reconciling {fileName || "CSV"} against student records...</span>
        </div>
      )}

      {report && (
        <div className="mt-4 space-y-4 border-t border-[var(--border-subtle)] pt-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2">
              <p className="text-[11px] text-[var(--text-secondary)]">Matched</p>
              <p className="text-lg font-semibold tabular-nums text-emerald-400">
                {report.summary.matchedCount}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2">
              <p className="text-[11px] text-[var(--text-secondary)]">Unmatched</p>
              <p className="text-lg font-semibold tabular-nums text-[var(--text-pure)]">
                {report.summary.unmatchedCount}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2">
              <p className="text-[11px] text-[var(--text-secondary)]">Duplicates</p>
              <p className="text-lg font-semibold tabular-nums text-amber-400">
                {report.summary.duplicateCount}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2">
              <p className="text-[11px] text-[var(--text-secondary)]">Dept Mismatches</p>
              <p className="text-lg font-semibold tabular-nums text-rose-400">
                {report.summary.departmentMismatchCount}
              </p>
            </div>
          </div>

          {!isExpanded && (
            <button
              type="button"
              onClick={() => setIsExpanded(true)}
              className="text-xs font-medium text-emerald-400 underline-offset-4 hover:underline cursor-pointer"
            >
              Inspect {report.summary.uniqueRows} unique rows and confirm verification
            </button>
          )}

          {isExpanded && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {(
                    [
                      ["matched", `Matched (${report.matched.length})`],
                      ["mismatches", `Dept Mismatches (${report.departmentMismatches.length})`],
                      ["unmatched", `Unmatched (${report.unmatched.length})`],
                      ["duplicates", `Duplicates (${report.duplicates.length})`],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setActiveReportTab(key)}
                      className={`rounded-lg px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                        activeReportTab === key
                          ? "bg-[var(--bg-surface-elevated)] text-[var(--text-pure)]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-pure)]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleConfirmReconciliation}
                  disabled={isConfirming || selectedUserIds.length === 0}
                  className="btn btn-primary btn-sm inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isConfirming ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <ShieldCheck size={14} />
                  )}
                  Confirm &amp; Verify Selected ({selectedUserIds.length})
                </button>
              </div>

              <div className="max-h-64 overflow-y-auto rounded-lg border border-[var(--border-subtle)]">
                {activeReportTab === "matched" && (
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]">
                      <tr>
                        <th className="px-3 py-2">Select</th>
                        <th className="px-3 py-2">PRN</th>
                        <th className="px-3 py-2">Student</th>
                        <th className="px-3 py-2">Department</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {report.matched.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-3 py-4 text-center text-[var(--text-secondary)]">
                            No matched PRNs found.
                          </td>
                        </tr>
                      ) : (
                        report.matched.map((item) => (
                          <tr key={`${item.rowNumber}-${item.userId}`}>
                            <td className="px-3 py-2">
                              <input
                                type="checkbox"
                                checked={selectedUserIds.includes(item.userId)}
                                onChange={() => toggleUserSelection(item.userId)}
                                aria-label={`Select ${item.userName} (${item.prn})`}
                              />
                            </td>
                            <td className="px-3 py-2 font-mono text-[var(--text-pure)]">{item.prn}</td>
                            <td className="px-3 py-2 text-[var(--text-pure)]">{item.userName}</td>
                            <td className="px-3 py-2 text-[var(--text-secondary)]">
                              {item.userDepartment || "Unassigned"}
                              {item.departmentMismatch && (
                                <span className="ml-2 inline-flex items-center gap-1 text-rose-400">
                                  <AlertTriangle size={12} />
                                  CSV: {item.csvDepartment}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 font-mono text-[var(--text-secondary)]">
                              {item.currentStatus}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}

                {activeReportTab === "mismatches" && (
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]">
                      <tr>
                        <th className="px-3 py-2">PRN</th>
                        <th className="px-3 py-2">Student</th>
                        <th className="px-3 py-2">Profile Dept</th>
                        <th className="px-3 py-2">Registrar CSV Dept</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {report.departmentMismatches.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-3 py-4 text-center text-[var(--text-secondary)]">
                            No department mismatches detected.
                          </td>
                        </tr>
                      ) : (
                        report.departmentMismatches.map((item) => (
                          <tr key={`${item.rowNumber}-${item.userId}`}>
                            <td className="px-3 py-2 font-mono text-[var(--text-pure)]">{item.prn}</td>
                            <td className="px-3 py-2 text-[var(--text-pure)]">{item.userName}</td>
                            <td className="px-3 py-2 text-amber-300">{item.userDepartment || "None"}</td>
                            <td className="px-3 py-2 text-rose-300">{item.csvDepartment || "None"}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}

                {activeReportTab === "unmatched" && (
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]">
                      <tr>
                        <th className="px-3 py-2">Row</th>
                        <th className="px-3 py-2">PRN</th>
                        <th className="px-3 py-2">CSV Name</th>
                        <th className="px-3 py-2">CSV Department</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {report.unmatched.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-3 py-4 text-center text-[var(--text-secondary)]">
                            All unique CSV PRNs matched user accounts.
                          </td>
                        </tr>
                      ) : (
                        report.unmatched.map((item) => (
                          <tr key={`${item.rowNumber}-${item.prn}`}>
                            <td className="px-3 py-2 font-mono text-[var(--text-secondary)]">#{item.rowNumber}</td>
                            <td className="px-3 py-2 font-mono text-[var(--text-pure)]">{item.prn}</td>
                            <td className="px-3 py-2 text-[var(--text-secondary)]">{item.name || "—"}</td>
                            <td className="px-3 py-2 text-[var(--text-secondary)]">{item.department || "—"}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}

                {activeReportTab === "duplicates" && (
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]">
                      <tr>
                        <th className="px-3 py-2">Duplicate Row</th>
                        <th className="px-3 py-2">PRN</th>
                        <th className="px-3 py-2">First Seen At</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {report.duplicates.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="px-3 py-4 text-center text-[var(--text-secondary)]">
                            No duplicate PRNs in CSV.
                          </td>
                        </tr>
                      ) : (
                        report.duplicates.map((item) => (
                          <tr key={`${item.rowNumber}-${item.prn}`}>
                            <td className="px-3 py-2 font-mono text-[var(--text-secondary)]">#{item.rowNumber}</td>
                            <td className="px-3 py-2 font-mono text-amber-300">{item.prn}</td>
                            <td className="px-3 py-2 text-[var(--text-secondary)]">Row #{item.firstSeenRow}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
