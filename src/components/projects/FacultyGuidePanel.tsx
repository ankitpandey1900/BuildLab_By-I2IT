"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, GraduationCap, Loader2 } from "lucide-react";
import type { PublicTeamMemberDTO } from "@/app/api/teams/route";

export interface FacultyGuidePanelProps {
  projectId: string;
  facultyGuideId?: string | null;
  facultyGuideName?: string | null;
  currentUserRole?: string | null;
}

const AUTHORIZED_ASSIGN_ROLES = new Set(["admin", "faculty", "lead", "moderator"]);

export const FacultyGuidePanel: React.FC<FacultyGuidePanelProps> = ({
  projectId,
  facultyGuideId,
  facultyGuideName,
  currentUserRole,
}) => {
  const canAssign = Boolean(
    currentUserRole && AUTHORIZED_ASSIGN_ROLES.has(currentUserRole.toLowerCase())
  );

  const [selectedGuideId, setSelectedGuideId] = useState<string>(facultyGuideId || "");
  const [assignedName, setAssignedName] = useState<string | null>(facultyGuideName || null);
  const [facultyOptions, setFacultyOptions] = useState<PublicTeamMemberDTO[]>([]);
  const [isLoadingOptions, setIsLoadingOptions] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    setSelectedGuideId(facultyGuideId || "");
    setAssignedName(facultyGuideName || null);
  }, [facultyGuideId, facultyGuideName]);

  useEffect(() => {
    if (!canAssign) return;

    let cancelled = false;
    const loadFaculty = async () => {
      setIsLoadingOptions(true);
      try {
        const res = await fetch("/api/teams", { cache: "no-store" });
        if (!res.ok) {
          throw new Error("Failed to load verified faculty list.");
        }
        const data = (await res.json()) as { members?: PublicTeamMemberDTO[] };
        if (!cancelled) {
          const verifiedFaculty = (data.members || []).filter(
            (member) => member.role.toLowerCase() === "faculty"
          );
          setFacultyOptions(verifiedFaculty);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load faculty options.");
        }
      } finally {
        if (!cancelled) {
          setIsLoadingOptions(false);
        }
      }
    };

    void loadFaculty();
    return () => {
      cancelled = true;
    };
  }, [canAssign]);

  const handleAssign = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canAssign || !selectedGuideId) return;

    setIsSaving(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/faculty-guide`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ facultyGuideId: selectedGuideId }),
      });

      const payload = (await response.json().catch(() => null)) as {
        message?: string;
        facultyGuideName?: string;
      } | null;

      if (!response.ok) {
        throw new Error(payload?.message || "Failed to assign faculty guide.");
      }

      const matched = facultyOptions.find((f) => f.id === selectedGuideId);
      setAssignedName(payload?.facultyGuideName || matched?.name || "Assigned Faculty Guide");
      setSuccessMessage("Faculty guide updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to assign faculty guide.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section
      aria-label="Faculty guide assignment"
      className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GraduationCap size={16} className="text-amber-400" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-[var(--text-pure)]">Faculty Guide</h3>
        </div>
        <span className="text-xs text-[var(--text-secondary)]">
          {assignedName ? assignedName : "Unassigned"}
        </span>
      </div>

      {canAssign && (
        <form onSubmit={handleAssign} className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <select
            value={selectedGuideId}
            onChange={(e) => setSelectedGuideId(e.target.value)}
            disabled={isLoadingOptions || isSaving}
            aria-label="Select verified faculty guide"
            className="flex-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-elevated)] px-3 py-2 text-xs text-[var(--text-pure)] focus:border-amber-400 focus:outline-none disabled:opacity-60"
          >
            <option value="">
              {isLoadingOptions ? "Loading verified faculty..." : "Select a verified faculty guide"}
            </option>
            {facultyOptions.map((faculty) => (
              <option key={faculty.id} value={faculty.id}>
                {faculty.name}
                {faculty.department ? ` (${faculty.department})` : ""}
              </option>
            ))}
          </select>

          <button
            type="submit"
            disabled={!selectedGuideId || isSaving || isLoadingOptions}
            className="btn btn-primary btn-sm inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSaving && <Loader2 size={13} className="animate-spin" />}
            Assign Guide
          </button>
        </form>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
        >
          <AlertCircle size={14} className="mt-0.5 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200"
        >
          <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-400" />
          <span>{successMessage}</span>
        </div>
      )}
    </section>
  );
};
