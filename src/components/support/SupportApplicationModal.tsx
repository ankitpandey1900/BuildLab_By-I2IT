"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  FolderGit2,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import type { Project, SupportAppStatus, SupportApplication } from "../../types";

export const SUPPORT_OFFERING_OPTIONS = [
  "College GitHub Org Admission",
  "Cloud & Hosting Grants",
  "Subdomain Routing (.isquareit.edu.in)",
  "Robotics & IoT Lab Access",
  "Faculty & Alumni Mentorship",
  "Security & Architecture Review",
] as const;

const PROBLEM_MAX = 2000;
const TARGET_AUDIENCE_MAX = 500;
const RISKS_MAX = 2000;
const NEXT_MILESTONE_MAX = 500;
const SUPPORT_ITEM_MAX = 120;
const SUPPORT_ITEMS_MAX_COUNT = 15;

export interface SavedSupportApplicationResponse {
  id: string;
  projectId: string;
  status: SupportAppStatus;
  problem: string;
  targetAudience: string;
  requestedSupport: string[];
  risksAndMitigations: string;
  nextMilestone: string;
  reviewerNotes?: string | null;
  reviewedBy?: string | null;
  decisionDate?: string | null;
  createdAt?: string;
  updatedAt?: string;
  isResubmission?: boolean;
}

interface SupportApplicationModalProps {
  isOpen: boolean;
  project: Project | null;
  onClose: () => void;
  onSubmitted: (
    projectId: string,
    application: SavedSupportApplicationResponse,
    isResubmission: boolean
  ) => void;
}

type FieldKey =
  | "problem"
  | "targetAudience"
  | "requestedSupport"
  | "risksAndMitigations"
  | "nextMilestone";

interface FormValues {
  problem: string;
  targetAudience: string;
  requestedSupport: string[];
  risksAndMitigations: string;
  nextMilestone: string;
}

function getInitialValues(project: Project | null): FormValues {
  const existing = project?.supportApplication;
  if (!existing) {
    return {
      problem: "",
      targetAudience: "",
      requestedSupport: [],
      risksAndMitigations: "",
      nextMilestone: "",
    };
  }
  return {
    problem: existing.problem || "",
    targetAudience: existing.targetAudience || "",
    requestedSupport: Array.isArray(existing.requestedSupport)
      ? existing.requestedSupport.filter((item) => item.trim().length > 0)
      : [],
    risksAndMitigations: existing.risksAndMitigations || "",
    nextMilestone: existing.nextMilestone || "",
  };
}

function validateForm(values: FormValues): Partial<Record<FieldKey, string>> {
  const errors: Partial<Record<FieldKey, string>> = {};

  const problem = values.problem.trim();
  if (!problem) {
    errors.problem = "Problem statement is required.";
  } else if (problem.length > PROBLEM_MAX) {
    errors.problem = `Problem statement must be ${PROBLEM_MAX} characters or fewer.`;
  }

  const targetAudience = values.targetAudience.trim();
  if (!targetAudience) {
    errors.targetAudience = "Target audience is required.";
  } else if (targetAudience.length > TARGET_AUDIENCE_MAX) {
    errors.targetAudience = `Target audience must be ${TARGET_AUDIENCE_MAX} characters or fewer.`;
  }

  const cleanSupport = Array.from(
    new Set(values.requestedSupport.map((item) => item.trim()).filter(Boolean))
  );
  if (cleanSupport.length === 0) {
    errors.requestedSupport = "Select at least one type of community support.";
  } else if (cleanSupport.length > SUPPORT_ITEMS_MAX_COUNT) {
    errors.requestedSupport = `You can request at most ${SUPPORT_ITEMS_MAX_COUNT} support items.`;
  } else if (cleanSupport.some((item) => item.length > SUPPORT_ITEM_MAX)) {
    errors.requestedSupport = `Each requested support item must be ${SUPPORT_ITEM_MAX} characters or fewer.`;
  }

  const risks = values.risksAndMitigations.trim();
  if (!risks) {
    errors.risksAndMitigations = "Risks and mitigations are required.";
  } else if (risks.length > RISKS_MAX) {
    errors.risksAndMitigations = `Risks and mitigations must be ${RISKS_MAX} characters or fewer.`;
  }

  const milestone = values.nextMilestone.trim();
  if (!milestone) {
    errors.nextMilestone = "Next milestone is required.";
  } else if (milestone.length > NEXT_MILESTONE_MAX) {
    errors.nextMilestone = `Next milestone must be ${NEXT_MILESTONE_MAX} characters or fewer.`;
  }

  return errors;
}

export const SupportApplicationModal: React.FC<SupportApplicationModalProps> = ({
  isOpen,
  project,
  onClose,
  onSubmitted,
}) => {
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const problemId = `${baseId}-problem`;
  const problemHintId = `${baseId}-problem-hint`;
  const problemErrorId = `${baseId}-problem-error`;
  const audienceId = `${baseId}-audience`;
  const audienceHintId = `${baseId}-audience-hint`;
  const audienceErrorId = `${baseId}-audience-error`;
  const supportErrorId = `${baseId}-support-error`;
  const customSupportId = `${baseId}-custom-support`;
  const risksId = `${baseId}-risks`;
  const risksHintId = `${baseId}-risks-hint`;
  const risksErrorId = `${baseId}-risks-error`;
  const milestoneId = `${baseId}-milestone`;
  const milestoneHintId = `${baseId}-milestone-hint`;
  const milestoneErrorId = `${baseId}-milestone-error`;

  const dialogRef = useRef<HTMLDialogElement>(null);
  const problemRef = useRef<HTMLTextAreaElement>(null);
  const audienceRef = useRef<HTMLInputElement>(null);
  const firstCheckboxRef = useRef<HTMLInputElement>(null);
  const risksRef = useRef<HTMLTextAreaElement>(null);
  const milestoneRef = useRef<HTMLInputElement>(null);
  const submitLockRef = useRef(false);
  const pressedOutsideRef = useRef(false);

  const [values, setValues] = useState<FormValues>(() => getInitialValues(project));
  const [customSupportInput, setCustomSupportInput] = useState("");
  const [customSupportError, setCustomSupportError] = useState<string | null>(null);
  const [supportLimitError, setSupportLimitError] = useState<string | null>(null);
  const [touched, setTouched] = useState<Partial<Record<FieldKey, boolean>>>({});
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasSavedSuccessfully, setHasSavedSuccessfully] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [postSaveNotice, setPostSaveNotice] = useState<string | null>(null);

  const projectId = project?.id ?? "";
  const isResubmission = Boolean(project?.supportApplication);

  useEffect(() => {
    if (!isOpen || !project) return;
    setValues(getInitialValues(project));
    setCustomSupportInput("");
    setCustomSupportError(null);
    setSupportLimitError(null);
    setTouched({});
    setHasAttemptedSubmit(false);
    setIsSubmitting(false);
    setHasSavedSuccessfully(false);
    setApiError(null);
    setPostSaveNotice(null);
    submitLockRef.current = false;
  }, [isOpen, projectId, project]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && project) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen, project]);

  const validationErrors = useMemo(() => validateForm(values), [values]);

  const showError = (field: FieldKey): string | undefined => {
    if (touched[field] || hasAttemptedSubmit) {
      return validationErrors[field];
    }
    return undefined;
  };

  const customSelectedItems = useMemo(() => {
    const presets = new Set<string>(SUPPORT_OFFERING_OPTIONS);
    return values.requestedSupport.filter((item) => !presets.has(item));
  }, [values.requestedSupport]);

  if (!isOpen || !project) {
    return null;
  }

  const handleToggleSupportOption = (option: string) => {
    setApiError(null);
    setTouched((prev) => ({ ...prev, requestedSupport: true }));

    const exists = values.requestedSupport.includes(option);
    if (exists) {
      setSupportLimitError(null);
      setValues((prev) => ({
        ...prev,
        requestedSupport: prev.requestedSupport.filter((item) => item !== option),
      }));
      return;
    }

    if (values.requestedSupport.length >= SUPPORT_ITEMS_MAX_COUNT) {
      setSupportLimitError(
        `You can select at most ${SUPPORT_ITEMS_MAX_COUNT} support items.`
      );
      return;
    }

    setSupportLimitError(null);
    setValues((prev) => ({
      ...prev,
      requestedSupport: [...prev.requestedSupport, option],
    }));
  };

  const handleAddCustomSupport = () => {
    const trimmed = customSupportInput.trim();
    if (!trimmed) {
      setCustomSupportError("Enter a support item before adding.");
      return;
    }
    if (trimmed.length > SUPPORT_ITEM_MAX) {
      setCustomSupportError(
        `Support items must be ${SUPPORT_ITEM_MAX} characters or fewer.`
      );
      return;
    }
    if (
      values.requestedSupport.some(
        (item) => item.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      setCustomSupportError("This support item is already selected.");
      return;
    }
    if (values.requestedSupport.length >= SUPPORT_ITEMS_MAX_COUNT) {
      setCustomSupportError(
        `You can request at most ${SUPPORT_ITEMS_MAX_COUNT} support items.`
      );
      return;
    }

    setCustomSupportError(null);
    setSupportLimitError(null);
    setApiError(null);
    setValues((prev) => ({
      ...prev,
      requestedSupport: [...prev.requestedSupport, trimmed],
    }));
    setTouched((prev) => ({ ...prev, requestedSupport: true }));
    setCustomSupportInput("");
  };

  const focusFirstInvalidField = (errors: Partial<Record<FieldKey, string>>) => {
    if (errors.problem) {
      problemRef.current?.focus();
    } else if (errors.targetAudience) {
      audienceRef.current?.focus();
    } else if (errors.requestedSupport) {
      firstCheckboxRef.current?.focus();
    } else if (errors.risksAndMitigations) {
      risksRef.current?.focus();
    } else if (errors.nextMilestone) {
      milestoneRef.current?.focus();
    }
  };

  const handleCloseSafe = () => {
    if (isSubmitting) return;
    if (dialogRef.current?.open) {
      dialogRef.current.close();
    }
    onClose();
  };

  const isPointerOutsideDialog = (event: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || isSubmitting || hasSavedSuccessfully) return;

    setHasAttemptedSubmit(true);
    setApiError(null);
    setPostSaveNotice(null);

    const errors = validateForm(values);
    if (Object.keys(errors).length > 0) {
      focusFirstInvalidField(errors);
      return;
    }

    const payload = {
      projectId: project.id,
      problem: values.problem.trim(),
      targetAudience: values.targetAudience.trim(),
      requestedSupport: Array.from(
        new Set(values.requestedSupport.map((item) => item.trim()).filter(Boolean))
      ),
      risksAndMitigations: values.risksAndMitigations.trim(),
      nextMilestone: values.nextMilestone.trim(),
    };

    submitLockRef.current = true;
    setIsSubmitting(true);

    let response: Response;
    let body: (SavedSupportApplicationResponse & { message?: string }) | null = null;

    try {
      response = await fetch("/api/support-applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      body = (await response.json().catch(() => null)) as
        | (SavedSupportApplicationResponse & { message?: string })
        | null;
    } catch {
      setApiError(
        "Network error submitting support application. Please check your connection and try again."
      );
      submitLockRef.current = false;
      setIsSubmitting(false);
      return;
    }

    if (!response.ok || !body) {
      setApiError(
        body?.message ||
          "Unable to submit community support application. Please review your details and try again."
      );
      submitLockRef.current = false;
      setIsSubmitting(false);
      return;
    }

    const normalizedApplication: SavedSupportApplicationResponse = {
      ...body,
      requestedSupport: Array.isArray(body.requestedSupport)
        ? body.requestedSupport
        : payload.requestedSupport,
    };

    setHasSavedSuccessfully(true);

    try {
      await Promise.resolve(
        onSubmitted(project.id, normalizedApplication, response.status === 200)
      );
      if (dialogRef.current?.open) {
        dialogRef.current.close();
      }
      onClose();
    } catch {
      setPostSaveNotice(
        "Your application was saved on the server, but updating the view encountered an error. You can close this dialog safely without resubmitting."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const problemError = showError("problem");
  const audienceError = showError("targetAudience");
  const supportError = showError("requestedSupport") || supportLimitError || undefined;
  const risksError = showError("risksAndMitigations");
  const milestoneError = showError("nextMilestone");

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        handleCloseSafe();
      }}
      onPointerDown={(e) => {
        pressedOutsideRef.current = isPointerOutsideDialog(e);
      }}
      onPointerUp={(e) => {
        if (pressedOutsideRef.current && isPointerOutsideDialog(e)) {
          handleCloseSafe();
        }
        pressedOutsideRef.current = false;
      }}
      className="bg-transparent p-0 m-auto max-w-2xl w-[calc(100%-1.25rem)] max-h-[90vh] backdrop:bg-black/70 backdrop:backdrop-blur-sm overscroll-contain rounded-2xl"
    >
      <div className="c-modal-card rounded-2xl flex flex-col max-h-[90vh] overflow-hidden overscroll-contain">
        {/* Header */}
        <div className="modal-gh-header shrink-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/25 text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
              <ShieldCheck size={17} />
            </div>
            <div className="min-w-0">
              <h1 id={titleId} className="modal-gh-title flex items-center gap-2 flex-wrap">
                <span>
                  {isResubmission
                    ? "Update Community Support Application"
                    : "Apply for Community Support"}
                </span>
              </h1>
              <p className="text-xs text-[var(--text-tertiary)] mt-0.5 flex items-center gap-1.5 flex-wrap">
                <FolderGit2 size={12} className="text-blue-400 shrink-0" />
                <span className="font-mono text-[var(--text-secondary)] truncate max-w-[260px] sm:max-w-md">
                  {project.name}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCloseSafe}
            disabled={isSubmitting}
            aria-label="Close application modal"
            className="btn btn-ghost btn-sm text-[var(--text-tertiary)] hover:text-[var(--text-pure)] cursor-pointer disabled:opacity-50 shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex flex-col flex-1 min-h-0"
        >
          <div className="modal-gh-body overflow-y-auto flex-1">
            {isResubmission && project.supportApplication?.reviewerNotes && (
              <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/25 text-xs space-y-1">
                <span className="text-[10.5px] font-mono uppercase text-amber-300 font-semibold block">
                  Previous Reviewer Notes
                </span>
                <p className="text-amber-100/90 leading-relaxed break-words">
                  &ldquo;{project.supportApplication.reviewerNotes}&rdquo;
                </p>
              </div>
            )}

            {postSaveNotice && (
              <div
                role="status"
                aria-live="polite"
                className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-300 text-xs flex items-start gap-2 leading-relaxed"
              >
                <AlertCircle size={15} className="shrink-0 mt-0.5 text-amber-400" />
                <span>{postSaveNotice}</span>
              </div>
            )}

            {apiError && (
              <div
                role="alert"
                aria-live="polite"
                className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-400 text-xs flex items-start gap-2 leading-relaxed"
              >
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{apiError}</span>
              </div>
            )}

            {/* 1. Problem Statement */}
            <div className="form-group-clean">
              <label htmlFor={problemId} className="form-label-clean flex items-center justify-between gap-2">
                <span>
                  Problem Statement <span className="text-rose-400" aria-hidden="true">*</span>
                </span>
                <span className="text-[10.5px] font-mono text-[var(--text-tertiary)]">
                  {values.problem.trim().length}/{PROBLEM_MAX}
                </span>
              </label>
              <span id={problemHintId} className="form-hint-clean">
                Explain the campus or engineering challenge your project addresses and why college sponsorship is needed.
              </span>
              <textarea
                ref={problemRef}
                id={problemId}
                name="problem"
                rows={3}
                maxLength={PROBLEM_MAX}
                required
                autoFocus
                disabled={isSubmitting}
                value={values.problem}
                onChange={(e) => {
                  setApiError(null);
                  setValues((prev) => ({ ...prev, problem: e.target.value }));
                }}
                onBlur={() => setTouched((prev) => ({ ...prev, problem: true }))}
                aria-invalid={problemError ? "true" : "false"}
                aria-describedby={
                  problemError ? `${problemHintId} ${problemErrorId}` : problemHintId
                }
                placeholder="Describe the concrete problem, current bottlenecks, and expected impact..."
                className={`textarea-clean min-h-[84px] ${
                  problemError ? "!border-rose-500/70" : ""
                }`}
              />
              {problemError && (
                <p id={problemErrorId} className="text-xs text-rose-400 flex items-center gap-1.5 mt-0.5">
                  <AlertCircle size={12} className="shrink-0" />
                  <span>{problemError}</span>
                </p>
              )}
            </div>

            {/* 2. Target Audience */}
            <div className="form-group-clean">
              <label htmlFor={audienceId} className="form-label-clean flex items-center justify-between gap-2">
                <span>
                  Target Audience <span className="text-rose-400" aria-hidden="true">*</span>
                </span>
                <span className="text-[10.5px] font-mono text-[var(--text-tertiary)]">
                  {values.targetAudience.trim().length}/{TARGET_AUDIENCE_MAX}
                </span>
              </label>
              <span id={audienceHintId} className="form-hint-clean">
                Specify the students, departments, labs, or engineering teams who will use this project.
              </span>
              <input
                ref={audienceRef}
                id={audienceId}
                name="targetAudience"
                type="text"
                maxLength={TARGET_AUDIENCE_MAX}
                required
                disabled={isSubmitting}
                value={values.targetAudience}
                onChange={(e) => {
                  setApiError(null);
                  setValues((prev) => ({ ...prev, targetAudience: e.target.value }));
                }}
                onBlur={() =>
                  setTouched((prev) => ({ ...prev, targetAudience: true }))
                }
                aria-invalid={audienceError ? "true" : "false"}
                aria-describedby={
                  audienceError ? `${audienceHintId} ${audienceErrorId}` : audienceHintId
                }
                placeholder="e.g., Undergraduate lab teams and department student clubs"
                className={`input-clean ${audienceError ? "!border-rose-500/70" : ""}`}
              />
              {audienceError && (
                <p id={audienceErrorId} className="text-xs text-rose-400 flex items-center gap-1.5 mt-0.5">
                  <AlertCircle size={12} className="shrink-0" />
                  <span>{audienceError}</span>
                </p>
              )}
            </div>

            {/* 3. Requested Support (Multi-select) */}
            <fieldset
              className="form-group-clean border-0 p-0 m-0"
              aria-describedby={supportError ? supportErrorId : undefined}
            >
              <legend className="form-label-clean flex items-center justify-between w-full mb-1">
                <span>
                  Requested Support <span className="text-rose-400" aria-hidden="true">*</span>
                </span>
                <span className="text-[10.5px] font-mono text-[var(--text-tertiary)]">
                  {values.requestedSupport.length}/{SUPPORT_ITEMS_MAX_COUNT} selected
                </span>
              </legend>
              <span className="form-hint-clean mb-1.5">
                Select one or more campus resources needed for your repository.
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SUPPORT_OFFERING_OPTIONS.map((option, idx) => {
                  const checked = values.requestedSupport.includes(option);
                  const checkboxId = `${baseId}-support-opt-${idx}`;
                  return (
                    <label
                      key={option}
                      htmlFor={checkboxId}
                      className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                        checked
                          ? "bg-blue-500/10 border-blue-500/40 text-[var(--text-pure)]"
                          : "bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-default)]"
                      }`}
                    >
                      <input
                        ref={idx === 0 ? firstCheckboxRef : undefined}
                        id={checkboxId}
                        name="requestedSupport"
                        type="checkbox"
                        value={option}
                        checked={checked}
                        disabled={isSubmitting}
                        onChange={() => handleToggleSupportOption(option)}
                        className="accent-blue-500 rounded shrink-0"
                      />
                      <span className="leading-snug flex-1">{option}</span>
                      {checked && (
                        <Check size={13} className="text-blue-400 shrink-0" />
                      )}
                    </label>
                  );
                })}
              </div>

              {/* Selected custom support items */}
              {customSelectedItems.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap pt-2">
                  {customSelectedItems.map((item) => (
                    <span
                      key={item}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-300 text-[11px]"
                    >
                      <span>{item}</span>
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => handleToggleSupportOption(item)}
                        aria-label={`Remove ${item}`}
                        className="hover:text-white cursor-pointer"
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {/* Add custom support item */}
              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                <label htmlFor={customSupportId} className="sr-only">
                  Custom requested support item
                </label>
                <input
                  id={customSupportId}
                  type="text"
                  maxLength={SUPPORT_ITEM_MAX}
                  disabled={isSubmitting}
                  value={customSupportInput}
                  onChange={(e) => {
                    setCustomSupportError(null);
                    setCustomSupportInput(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      handleAddCustomSupport();
                    }
                  }}
                  placeholder="Add custom resource need (e.g., GPU Lab Access)"
                  className="input-clean flex-1"
                />
                <button
                  type="button"
                  disabled={isSubmitting || values.requestedSupport.length >= SUPPORT_ITEMS_MAX_COUNT}
                  onClick={handleAddCustomSupport}
                  className="btn btn-secondary btn-sm text-xs flex items-center justify-center gap-1 shrink-0 cursor-pointer"
                >
                  <Plus size={13} />
                  <span>Add Item</span>
                </button>
              </div>
              {customSupportError && (
                <p className="text-xs text-amber-400 mt-0.5">{customSupportError}</p>
              )}
              {supportError && (
                <p id={supportErrorId} className="text-xs text-rose-400 flex items-center gap-1.5 mt-0.5">
                  <AlertCircle size={12} className="shrink-0" />
                  <span>{supportError}</span>
                </p>
              )}
            </fieldset>

            {/* 4. Risks and Mitigations */}
            <div className="form-group-clean">
              <label htmlFor={risksId} className="form-label-clean flex items-center justify-between gap-2">
                <span>
                  Risks &amp; Mitigations <span className="text-rose-400" aria-hidden="true">*</span>
                </span>
                <span className="text-[10.5px] font-mono text-[var(--text-tertiary)]">
                  {values.risksAndMitigations.trim().length}/{RISKS_MAX}
                </span>
              </label>
              <span id={risksHintId} className="form-hint-clean">
                Identify key technical, maintenance, or handover risks and how your team plans to mitigate them.
              </span>
              <textarea
                ref={risksRef}
                id={risksId}
                name="risksAndMitigations"
                rows={3}
                maxLength={RISKS_MAX}
                required
                disabled={isSubmitting}
                value={values.risksAndMitigations}
                onChange={(e) => {
                  setApiError(null);
                  setValues((prev) => ({
                    ...prev,
                    risksAndMitigations: e.target.value,
                  }));
                }}
                onBlur={() =>
                  setTouched((prev) => ({ ...prev, risksAndMitigations: true }))
                }
                aria-invalid={risksError ? "true" : "false"}
                aria-describedby={
                  risksError ? `${risksHintId} ${risksErrorId}` : risksHintId
                }
                placeholder="Outline operational, dependency, or contributor-continuity risks and mitigation steps..."
                className={`textarea-clean min-h-[84px] ${
                  risksError ? "!border-rose-500/70" : ""
                }`}
              />
              {risksError && (
                <p id={risksErrorId} className="text-xs text-rose-400 flex items-center gap-1.5 mt-0.5">
                  <AlertCircle size={12} className="shrink-0" />
                  <span>{risksError}</span>
                </p>
              )}
            </div>

            {/* 5. Next Milestone */}
            <div className="form-group-clean">
              <label htmlFor={milestoneId} className="form-label-clean flex items-center justify-between gap-2">
                <span>
                  Next Milestone <span className="text-rose-400" aria-hidden="true">*</span>
                </span>
                <span className="text-[10.5px] font-mono text-[var(--text-tertiary)]">
                  {values.nextMilestone.trim().length}/{NEXT_MILESTONE_MAX}
                </span>
              </label>
              <span id={milestoneHintId} className="form-hint-clean">
                Define the immediate deliverable your team will complete if sponsorship is granted.
              </span>
              <input
                ref={milestoneRef}
                id={milestoneId}
                name="nextMilestone"
                type="text"
                maxLength={NEXT_MILESTONE_MAX}
                required
                disabled={isSubmitting}
                value={values.nextMilestone}
                onChange={(e) => {
                  setApiError(null);
                  setValues((prev) => ({ ...prev, nextMilestone: e.target.value }));
                }}
                onBlur={() =>
                  setTouched((prev) => ({ ...prev, nextMilestone: true }))
                }
                aria-invalid={milestoneError ? "true" : "false"}
                aria-describedby={
                  milestoneError ? `${milestoneHintId} ${milestoneErrorId}` : milestoneHintId
                }
                placeholder="e.g., Ship v1.0 release with CI checks and staging deployment"
                className={`input-clean ${milestoneError ? "!border-rose-500/70" : ""}`}
              />
              {milestoneError && (
                <p id={milestoneErrorId} className="text-xs text-rose-400 flex items-center gap-1.5 mt-0.5">
                  <AlertCircle size={12} className="shrink-0" />
                  <span>{milestoneError}</span>
                </p>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="modal-gh-footer shrink-0 flex-col-reverse sm:flex-row">
            <button
              type="button"
              onClick={handleCloseSafe}
              disabled={isSubmitting}
              className="btn btn-secondary btn-sm w-full sm:w-auto justify-center cursor-pointer disabled:opacity-50"
            >
              {hasSavedSuccessfully ? "Close" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={isSubmitting || hasSavedSuccessfully}
              className="btn btn-primary btn-sm w-full sm:w-auto justify-center flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw size={13} className="animate-spin" />
                  <span>Submitting Application...</span>
                </>
              ) : hasSavedSuccessfully ? (
                <>
                  <Check size={13} />
                  <span>Application Saved</span>
                </>
              ) : (
                <>
                  <Send size={13} />
                  <span>
                    {isResubmission ? "Resubmit Application" : "Submit Application"}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
};
