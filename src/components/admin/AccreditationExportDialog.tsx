"use client";

import React, { useState } from "react";
import { Download, FileSpreadsheet, FileText, Loader2, X, AlertCircle } from "lucide-react";
import { CANONICAL_DEPARTMENTS } from "@/lib/departments";

export interface AccreditationExportDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AccreditationExportDialog: React.FC<AccreditationExportDialogProps> = ({
  isOpen,
  onClose,
}) => {
  const [format, setFormat] = useState<"csv" | "pdf">("csv");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [department, setDepartment] = useState("all");
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleExport = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (startDate && endDate && startDate > endDate) {
      setError("Start date must be earlier than or equal to end date.");
      return;
    }

    setIsExporting(true);
    try {
      const params = new URLSearchParams({ format });
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      if (department && department !== "all") params.set("department", department);

      const response = await fetch(`/api/admin/metrics/export?${params.toString()}`, {
        method: "GET",
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        const message =
          payload && typeof payload === "object" && "message" in payload && typeof payload.message === "string"
            ? payload.message
            : `Export failed with status ${response.status}.`;
        throw new Error(message);
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download =
        format === "pdf"
          ? "buildlab-accreditation-export.pdf"
          : "buildlab-accreditation-export.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to export accreditation report.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="accreditation-export-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <h3
              id="accreditation-export-title"
              className="text-base font-semibold text-[var(--text-pure)]"
            >
              Export Accreditation Report
            </h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Exports verified non-demo student contributions with generation timestamp.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            aria-label="Close export dialog"
            className="rounded-lg p-1.5 text-[var(--text-tertiary)] transition-colors hover:bg-[var(--bg-surface-elevated)] hover:text-[var(--text-pure)] disabled:opacity-50 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleExport} className="mt-5 space-y-4">
          <div>
            <label className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
              Export Format
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFormat("csv")}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                  format === "csv"
                    ? "border-emerald-500/60 bg-emerald-500/10 text-emerald-300"
                    : "border-[var(--border-default)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-pure)]"
                }`}
              >
                <FileSpreadsheet size={15} />
                CSV (RFC-4180)
              </button>
              <button
                type="button"
                onClick={() => setFormat("pdf")}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                  format === "pdf"
                    ? "border-emerald-500/60 bg-emerald-500/10 text-emerald-300"
                    : "border-[var(--border-default)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-pure)]"
                }`}
              >
                <FileText size={15} />
                PDF Summary
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="export-start-date"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Start Date
              </label>
              <input
                id="export-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-elevated)] px-3 py-2 text-xs text-[var(--text-pure)] focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="export-end-date"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                End Date
              </label>
              <input
                id="export-end-date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-elevated)] px-3 py-2 text-xs text-[var(--text-pure)] focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="export-department"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Department
            </label>
            <select
              id="export-department"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-elevated)] px-3 py-2 text-xs text-[var(--text-pure)] focus:border-emerald-500 focus:outline-none"
            >
              <option value="all">All Departments</option>
              {CANONICAL_DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200"
            >
              <AlertCircle size={14} className="mt-0.5 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isExporting}
              className="btn btn-secondary btn-sm cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isExporting}
              className="btn btn-primary btn-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isExporting ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  Exporting...
                </>
              ) : (
                <>
                  <Download size={14} />
                  Export {format.toUpperCase()}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
