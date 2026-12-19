import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Project, SupportAppStatus } from '../types';
import {
  CheckCircle2,
  XCircle,
  AlertCircle,
  FileText,
  ShieldCheck,
  Cloud,
  Cpu,
  Users,
  GraduationCap,
  Send,
  Sparkles,
  ExternalLink,
  Plus,
  Star,
  Award,
  Check,
  FolderGit2,
  ChevronRight,
  Clock,
  Globe,
  GitPullRequest,
  Code2,
  BookOpen,
  RefreshCw,
} from 'lucide-react';
import { TechBadge } from './ui/TechBadge';
import { canReviewSupport } from '../lib/permissions';

const MIN_NEGATIVE_DECISION_NOTES_LENGTH = 10;
const SUBMITTED_OR_REVIEWABLE_STATUSES: SupportAppStatus[] = ['submitted', 'under_review'];
const RESUBMITTABLE_STATUSES: SupportAppStatus[] = [
  'changes_requested',
  'declined',
  'deferred',
  'withdrawn',
];

export interface SupportApplicationApiRecord {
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
  project?: {
    id: string;
    name: string;
    slug: string;
    ownerId: string;
    repositoryUrl?: string | null;
  };
}

interface SupportReviewerWorkspaceProps {
  projects: Project[];
  currentUsername: string;
  currentUserId?: string;
  currentUserRole?: string;
  onApplySupport: (project: Project) => void;
  onReviewDecision: (
    applicationId: string,
    projectId: string,
    decision: 'approved' | 'changes_requested' | 'declined',
    notes?: string
  ) => Promise<SupportApplicationApiRecord>;
  onSelectProject?: (project: Project) => void;
  onOpenCreateProject?: () => void;
}

export const formatReviewerIdentity = (
  reviewedBy?: string | null
): { label: string; display: string } => {
  if (!reviewedBy) {
    return { label: 'Reviewer', display: 'Review Committee' };
  }
  const trimmed = reviewedBy.trim();
  const isId =
    trimmed.startsWith('usr_') ||
    trimmed.startsWith('user_') ||
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed) ||
    /^c[a-z0-9]{24}$/i.test(trimmed) ||
    (!trimmed.includes(' ') && /^[a-zA-Z0-9_-]{20,}$/.test(trimmed));

  if (isId) {
    return { label: 'Reviewer ID', display: trimmed };
  }
  return { label: 'Reviewer Name', display: trimmed };
};

export function getSupportStatusMeta(status?: SupportAppStatus | 'independent'): {
  label: string;
  pillClass: string;
} {
  switch (status) {
    case 'approved':
      return {
        label: 'Approved',
        pillClass: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/25',
      };
    case 'submitted':
      return {
        label: 'Submitted',
        pillClass: 'bg-amber-500/10 text-amber-400 border border-amber-500/25',
      };
    case 'under_review':
      return {
        label: 'Under Review',
        pillClass: 'bg-blue-500/10 text-blue-400 border border-blue-500/25',
      };
    case 'changes_requested':
      return {
        label: 'Changes Requested',
        pillClass: 'bg-amber-500/10 text-amber-300 border border-amber-500/30',
      };
    case 'declined':
      return {
        label: 'Declined',
        pillClass: 'bg-rose-500/10 text-rose-400 border border-rose-500/25',
      };
    case 'deferred':
      return {
        label: 'Deferred',
        pillClass: 'bg-zinc-500/10 text-zinc-300 border border-zinc-500/25',
      };
    case 'withdrawn':
      return {
        label: 'Withdrawn',
        pillClass: 'bg-zinc-800 text-zinc-400 border border-zinc-700',
      };
    default:
      return {
        label: 'Independent',
        pillClass: 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]',
      };
  }
}

function getFilteredApplications(
  apps: SupportApplicationApiRecord[],
  department: 'all' | 'computer' | 'it' | 'entc',
  status: 'all' | SupportAppStatus
): SupportApplicationApiRecord[] {
  if (department !== 'all') return [];
  if (status === 'all') return apps;
  return apps.filter((app) => app.status === status);
}

function formatDisplayDate(value?: string | null, fallback = 'Recorded'): string {
  if (!value) return fallback;
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return value;
  return new Date(parsed).toLocaleDateString();
}

export const SupportReviewerWorkspace: React.FC<SupportReviewerWorkspaceProps> = ({
  projects,
  currentUsername,
  currentUserId,
  currentUserRole = 'student',
  onApplySupport,
  onReviewDecision,
  onSelectProject,
  onOpenCreateProject,
}) => {
  // Server enforces authorization on PATCH/GET; UI hides reviewer controls for non-reviewers
  const isAuthorizedReviewer = canReviewSupport(currentUserRole);
  const [activeMode, setActiveMode] = useState<'student' | 'reviewer'>('student');
  const effectiveMode = isAuthorizedReviewer ? activeMode : 'student';

  const [selectedDepartment, setSelectedDepartment] = useState<'all' | 'computer' | 'it' | 'entc'>('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<'all' | SupportAppStatus>('all');
  const [applications, setApplications] = useState<SupportApplicationApiRecord[]>([]);
  const [isLoadingApplications, setIsLoadingApplications] = useState(false);
  const [applicationsError, setApplicationsError] = useState<string | null>(null);
  const [selectedApplicationId, setSelectedApplicationId] = useState<string>('');

  const [notes, setNotes] = useState('');
  const [noConflictDeclared, setNoConflictDeclared] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [decisionSuccess, setDecisionSuccess] = useState<string | null>(null);
  const [submittingDecision, setSubmittingDecision] = useState<
    'approved' | 'changes_requested' | 'declined' | null
  >(null);

  const notesId = useId();
  const notesHintId = useId();
  const notesErrorId = useId();
  const notesTextareaRef = useRef<HTMLTextAreaElement>(null);
  const filterRef = useRef({
    department: selectedDepartment,
    status: selectedStatusFilter,
  });
  filterRef.current = {
    department: selectedDepartment,
    status: selectedStatusFilter,
  };
  const selectedApplicationIdRef = useRef(selectedApplicationId);
  selectedApplicationIdRef.current = selectedApplicationId;

  const resetReviewFormState = useCallback(() => {
    setDecisionError(null);
    setDecisionSuccess(null);
    setNotes('');
    setNoConflictDeclared(false);
  }, []);

  useEffect(() => {
    if (!isAuthorizedReviewer && activeMode === 'reviewer') {
      setActiveMode('student');
    }
  }, [isAuthorizedReviewer, activeMode]);

  const fetchReviewerApplications = useCallback(async () => {
    if (!isAuthorizedReviewer) return;
    setIsLoadingApplications(true);
    setApplicationsError(null);
    try {
      const response = await fetch('/api/support-applications', { cache: 'no-store' });
      const data = (await response.json().catch(() => null)) as
        | SupportApplicationApiRecord[]
        | { message?: string }
        | null;

      if (!response.ok || !Array.isArray(data)) {
        const message =
          data && !Array.isArray(data) && data.message
            ? data.message
            : 'Unable to load support applications from the server.';
        setApplicationsError(message);
        return;
      }

      setApplications(data);
      const nextFiltered = getFilteredApplications(
        data,
        filterRef.current.department,
        filterRef.current.status
      );
      const currentId = selectedApplicationIdRef.current;
      const stillInFiltered =
        Boolean(currentId) && nextFiltered.some((item) => item.id === currentId);

      if (!stillInFiltered) {
        const firstPending = nextFiltered.find((item) =>
          SUBMITTED_OR_REVIEWABLE_STATUSES.includes(item.status)
        );
        const nextId = firstPending?.id || nextFiltered[0]?.id || '';
        if (nextId !== currentId) {
          setSelectedApplicationId(nextId);
          resetReviewFormState();
        }
      }
    } catch {
      setApplicationsError('Network error while loading community support applications.');
    } finally {
      setIsLoadingApplications(false);
    }
  }, [isAuthorizedReviewer, resetReviewFormState]);

  useEffect(() => {
    if (effectiveMode === 'reviewer') {
      void fetchReviewerApplications();
    }
  }, [effectiveMode, fetchReviewerApplications]);

  const projectsById = useMemo(() => {
    const map = new Map<string, Project>();
    projects.forEach((p) => map.set(p.id, p));
    return map;
  }, [projects]);

  // Department filtering remains unavailable because Project.department is not in schema or API responses
  const filteredReviewerApplications = useMemo(
    () => getFilteredApplications(applications, selectedDepartment, selectedStatusFilter),
    [applications, selectedDepartment, selectedStatusFilter]
  );

  const selectedApplication = useMemo(
    () =>
      filteredReviewerApplications.find((app) => app.id === selectedApplicationId) ||
      null,
    [filteredReviewerApplications, selectedApplicationId]
  );

  const selectedLinkedProject = selectedApplication
    ? projectsById.get(selectedApplication.projectId)
    : undefined;

  const handleSelectApplication = (nextId: string) => {
    if (nextId === selectedApplicationId) return;
    setSelectedApplicationId(nextId);
    resetReviewFormState();
  };

  const handleStatusFilterChange = (nextStatus: 'all' | SupportAppStatus) => {
    setSelectedStatusFilter(nextStatus);
    const nextFiltered = getFilteredApplications(
      applications,
      selectedDepartment,
      nextStatus
    );
    const stillInFiltered = nextFiltered.some((app) => app.id === selectedApplicationId);
    const nextId = stillInFiltered ? selectedApplicationId : (nextFiltered[0]?.id ?? '');
    if (nextId !== selectedApplicationId) {
      setSelectedApplicationId(nextId);
      resetReviewFormState();
    }
  };

  const handleDepartmentChange = (nextDept: 'all' | 'computer' | 'it' | 'entc') => {
    setSelectedDepartment(nextDept);
    const nextFiltered = getFilteredApplications(
      applications,
      nextDept,
      selectedStatusFilter
    );
    const stillInFiltered = nextFiltered.some((app) => app.id === selectedApplicationId);
    const nextId = stillInFiltered ? selectedApplicationId : (nextFiltered[0]?.id ?? '');
    if (nextId !== selectedApplicationId) {
      setSelectedApplicationId(nextId);
      resetReviewFormState();
    }
  };

  // Filter projects owned or maintained by current user for Student Hub
  const userProjects = useMemo(
    () =>
      projects.filter((p) => {
        const isOwnerMatch = Boolean(currentUserId && p.owner.id === currentUserId);
        const isMaintainerOrLead = Boolean(
          currentUserId &&
            p.members?.some(
              (m) =>
                m.userId === currentUserId &&
                ['maintainer', 'lead'].includes(m.role?.trim().toLowerCase() || '')
            )
        );
        return Boolean(isOwnerMatch || isMaintainerOrLead);
      }),
    [projects, currentUserId, currentUsername]
  );

  const communitySupportedProjects = useMemo(
    () => projects.filter((p) => p.track === 'community_supported'),
    [projects]
  );

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: applications.length,
      submitted: 0,
      under_review: 0,
      changes_requested: 0,
      approved: 0,
      declined: 0,
    };
    applications.forEach((app) => {
      counts[app.status] = (counts[app.status] || 0) + 1;
    });
    return counts;
  }, [applications]);

  const selectedHasConflictOfInterest = Boolean(
    selectedApplication &&
      currentUserId &&
      (selectedApplication.project?.ownerId === currentUserId ||
        selectedLinkedProject?.owner.id === currentUserId ||
        selectedLinkedProject?.members?.some((m) => m.userId === currentUserId))
  );

  const isSelectedReviewable = Boolean(
    selectedApplication &&
      SUBMITTED_OR_REVIEWABLE_STATUSES.includes(selectedApplication.status)
  );

  const handleDecision = async (
    decision: 'approved' | 'changes_requested' | 'declined'
  ) => {
    if (!selectedApplication || submittingDecision) return;
    setDecisionError(null);
    setDecisionSuccess(null);

    if (!noConflictDeclared) {
      setDecisionError(
        'Please confirm the conflict-of-interest declaration before recording a decision.'
      );
      return;
    }

    const trimmedNotes = notes.trim();
    if (
      (decision === 'changes_requested' || decision === 'declined') &&
      trimmedNotes.length < MIN_NEGATIVE_DECISION_NOTES_LENGTH
    ) {
      setDecisionError(
        `Please enter at least ${MIN_NEGATIVE_DECISION_NOTES_LENGTH} characters of reviewer notes when ${
          decision === 'changes_requested'
            ? 'requesting changes'
            : 'declining an application'
        }.`
      );
      notesTextareaRef.current?.focus();
      return;
    }

    setSubmittingDecision(decision);
    try {
      const updated = await onReviewDecision(
        selectedApplication.id,
        selectedApplication.projectId,
        decision,
        trimmedNotes || undefined
      );

      const nextApplications = applications.map((app) =>
        app.id === selectedApplication.id
          ? {
              ...app,
              status: updated.status,
              reviewerNotes: updated.reviewerNotes,
              reviewedBy: updated.reviewedBy,
              decisionDate: updated.decisionDate,
              requestedSupport: Array.isArray(updated.requestedSupport)
                ? updated.requestedSupport
                : app.requestedSupport,
            }
          : app
      );

      setApplications(nextApplications);
      const nextFiltered = getFilteredApplications(
        nextApplications,
        selectedDepartment,
        selectedStatusFilter
      );
      const stillInFiltered = nextFiltered.some((app) => app.id === selectedApplication.id);

      if (stillInFiltered) {
        setNotes('');
        setNoConflictDeclared(false);
        setDecisionSuccess(
          `Recorded decision: ${getSupportStatusMeta(updated.status).label}.`
        );
      } else {
        setSelectedApplicationId(nextFiltered[0]?.id ?? '');
        resetReviewFormState();
      }
    } catch (err) {
      setDecisionError(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to record review decision.'
      );
    } finally {
      setSubmittingDecision(null);
    }
  };

  const handleStudentApply = (p: Project) => {
    onApplySupport(p);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-7">
      {/* 1. Header & Navigation */}
      <div className="relative overflow-hidden rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 sm:p-7 shadow-sm">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-mono font-medium">
              <Sparkles size={12} className="text-blue-400" />
              <span>Campus Grant Program · 2026 Cohort</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-pure)]">
              {effectiveMode === 'student'
                ? 'Campus Sponsorship & Grants'
                : 'Community Support Review Desk'}
            </h1>

            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              {effectiveMode === 'student'
                ? 'Official college backing for student open-source repositories: GitHub Organization transfer, funded cloud deployments, and faculty mentorship.'
                : 'Assess candidate repositories against the campus governance rubric to grant formal college organization backing and resources.'}
            </p>
          </div>

          {/* Mode Switcher Segmented Control: Review Desk only visible to authorized reviewers/moderators/admins */}
          {isAuthorizedReviewer && (
            <div className="flex items-center p-1 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs shrink-0 self-start md:self-center shadow-inner">
              <button
                type="button"
                onClick={() => setActiveMode('student')}
                className={`px-3.5 py-2 rounded-lg font-medium transition-all cursor-pointer flex items-center gap-2 ${
                  effectiveMode === 'student'
                    ? 'bg-blue-600 text-white shadow-md font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-pure)]'
                }`}
              >
                <GraduationCap size={15} />
                <span>Student Hub</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveMode('reviewer')}
                className={`px-3.5 py-2 rounded-lg font-medium transition-all cursor-pointer flex items-center gap-2 ${
                  effectiveMode === 'reviewer'
                    ? 'bg-blue-600 text-white shadow-md font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-pure)]'
                }`}
              >
                <ShieldCheck size={14} />
                <span>Review Desk</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ============================================================== */}
      {/* MODE 1: STUDENT VIEW                                           */}
      {/* ============================================================== */}
      {effectiveMode === 'student' && (
        <div className="space-y-7">
          {/* 2. Asymmetrical Resource & Grants Program Grid */}
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            {/* Major Highlight: College Org Admission (3 cols) */}
            <div className="md:col-span-3 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 flex flex-col justify-between shadow-sm space-y-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/25 text-blue-400 flex items-center justify-center">
                    <ShieldCheck size={20} />
                  </div>
                  <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 font-medium">
                    @college-dev GitHub Org
                  </span>
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--text-pure)]">
                    Official Institutional Namespace &amp; Provenance
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed mt-1.5">
                    Accepted repositories transfer under the official college GitHub organization. Gain verified campus maintainer attributions, institutional credibility for resumes, and official subdomain routing (<span className="text-blue-400 font-mono">project.isquareit.edu.in</span>).
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--border-subtle)] flex items-center gap-3 flex-wrap text-xs text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] font-mono text-[11px]">
                  <Globe size={12} className="text-emerald-400" />
                  <span>College DNS</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] font-mono text-[11px]">
                  <Award size={12} className="text-amber-400" />
                  <span>Capstone Credit</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] font-mono text-[11px]">
                  <CheckCircle2 size={12} className="text-blue-400" />
                  <span>Verified Badging</span>
                </span>
              </div>
            </div>

            {/* Minor Highlights: Cloud, Hardware & Advisory (2 cols) */}
            <div className="md:col-span-2 space-y-3 flex flex-col justify-between">
              <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1.5 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Cloud size={16} className="text-emerald-400" />
                    <h4 className="text-xs font-bold text-[var(--text-pure)]">
                      Cloud &amp; Hosting Grants
                    </h4>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-semibold">
                    $500 Value
                  </span>
                </div>
                <p className="text-[11.5px] text-[var(--text-secondary)] leading-relaxed">
                  Deployment vouchers for Supabase PostgreSQL database pooling, Vercel edge staging, and AWS production hosting.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1.5 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Cpu size={16} className="text-amber-400" />
                    <h4 className="text-xs font-bold text-[var(--text-pure)]">
                      Robotics &amp; IoT Lab Priority
                    </h4>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 font-semibold">
                    Lab Keys
                  </span>
                </div>
                <p className="text-[11.5px] text-[var(--text-secondary)] leading-relaxed">
                  Direct workbench access to ESP32 microcontrollers, logic analyzers, sensor testbeds, and 3D printing equipment.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1.5 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users size={16} className="text-purple-400" />
                    <h4 className="text-xs font-bold text-[var(--text-pure)]">
                      Faculty &amp; Alumni Advisory
                    </h4>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-purple-500/10 text-purple-400 font-semibold">
                    Bi-Weekly
                  </span>
                </div>
                <p className="text-[11.5px] text-[var(--text-secondary)] leading-relaxed">
                  Code reviews, system architecture consulting, and direct career guidance from computer engineering faculty and alumni.
                </p>
              </div>
            </div>
          </div>

          {/* 3. Section: Your Repositories & Sponsorship Status */}
          <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 space-y-4 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-[var(--text-pure)]">
                    Your Repositories &amp; Sponsorship Status
                  </h2>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    {userProjects.length}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Track backing requests or submit your repository for college community endorsement.
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="text-xs text-[var(--text-tertiary)] font-mono hidden sm:inline">
                  @{currentUsername}
                </span>
                {onOpenCreateProject && (
                  <button
                    type="button"
                    onClick={onOpenCreateProject}
                    className="btn btn-secondary btn-sm text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>New Project</span>
                  </button>
                )}
              </div>
            </div>

            {userProjects.length > 0 ? (
              <div className="space-y-3">
                {userProjects.map((p) => {
                  const app = p.supportApplication;
                  const hasApp = Boolean(app);
                  const appStatus = app?.status;
                  const isApproved = p.track === 'community_supported' || appStatus === 'approved';
                  const canResubmit = Boolean(
                    appStatus && RESUBMITTABLE_STATUSES.includes(appStatus)
                  );
                  const statusMeta = getSupportStatusMeta(
                    isApproved ? 'approved' : appStatus || 'independent'
                  );

                  return (
                    <div
                      key={p.id}
                      className="p-4 sm:p-5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-default)] transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <div className="flex items-center gap-1.5">
                            <FolderGit2 size={15} className="text-blue-400 shrink-0" />
                            <h4
                              onClick={() => onSelectProject?.(p)}
                              className="text-sm font-bold text-[var(--text-pure)] hover:text-blue-400 transition-colors cursor-pointer"
                            >
                              {p.name}
                            </h4>
                          </div>

                          <span
                            className={`text-[10px] px-2.5 py-0.5 rounded-full font-mono font-medium flex items-center gap-1 ${statusMeta.pillClass}`}
                          >
                            {isApproved ? (
                              <>
                                <Check size={11} className="text-emerald-400" />
                                <span>College Backed</span>
                              </>
                            ) : hasApp ? (
                              <>
                                <Clock size={11} />
                                <span>Status: {statusMeta.label}</span>
                              </>
                            ) : (
                              <span>Independent</span>
                            )}
                          </span>

                          <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-[var(--bg-surface)] text-[var(--text-tertiary)] border border-[var(--border-subtle)]">
                            {p.maturity}
                          </span>
                        </div>

                        <p className="text-xs text-[var(--text-secondary)] line-clamp-1 max-w-2xl">
                          {p.summary || p.problemStatement}
                        </p>

                        <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                          {p.skills.slice(0, 4).map((sk) => (
                            <TechBadge key={sk} name={sk} />
                          ))}
                          {p.verifiedCommitsCount > 0 && (
                            <span className="text-[10.5px] font-mono text-cyan-400 flex items-center gap-1 ml-1">
                              <CheckCircle2 size={11} />
                              <span>{p.verifiedCommitsCount} verified commits</span>
                            </span>
                          )}
                        </div>

                        {app && (app.reviewedBy || app.decisionDate || app.reviewerNotes) && (
                          <div className="text-[11px] text-[var(--text-tertiary)] pt-1 flex items-center gap-1.5 flex-wrap">
                            {app.reviewedBy && (
                              <span>
                                {(() => {
                                  const rev = formatReviewerIdentity(app.reviewedBy);
                                  return (
                                    <>
                                      {rev.label}:{' '}
                                      <strong className="text-[var(--text-primary)]">
                                        {rev.display}
                                      </strong>
                                    </>
                                  );
                                })()}
                              </span>
                            )}
                            {app.decisionDate && (
                              <span>• {formatDisplayDate(app.decisionDate)}</span>
                            )}
                            {app.reviewerNotes && (
                              <span className="text-[var(--text-secondary)] italic break-words max-w-md">
                                &ldquo;{app.reviewerNotes}&rdquo;
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0 self-start md:self-center flex-wrap">
                        {isApproved ? (
                          <div className="text-right">
                            <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5 justify-end">
                              <Award size={14} />
                              <span>Active Sponsorship</span>
                            </span>
                            <span className="text-[10.5px] text-[var(--text-tertiary)] font-mono block">
                              Assigned to @college-dev Org
                            </span>
                          </div>
                        ) : canResubmit ? (
                          <button
                            type="button"
                            onClick={() => handleStudentApply(p)}
                            className="btn btn-primary btn-sm text-xs flex items-center gap-1.5 shadow-sm group cursor-pointer"
                          >
                            <Send size={12} className="group-hover:translate-x-0.5 transition-transform" />
                            <span>Update &amp; Resubmit</span>
                          </button>
                        ) : hasApp ? (
                          <div className="text-right bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-1.5 rounded-lg">
                            <span className="text-xs font-semibold text-amber-400 block">
                              {statusMeta.label}
                            </span>
                            <span className="text-[10px] text-[var(--text-tertiary)] block">
                              Awaiting Committee Review
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleStudentApply(p)}
                            className="btn btn-primary btn-sm text-xs flex items-center gap-1.5 shadow-sm group cursor-pointer"
                          >
                            <Send size={12} className="group-hover:translate-x-0.5 transition-transform" />
                            <span>Apply for Sponsorship</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onSelectProject?.(p)}
                          className="btn btn-secondary btn-sm text-xs p-2 text-[var(--text-tertiary)] hover:text-[var(--text-pure)] cursor-pointer"
                          title="View project details"
                          aria-label={`View ${p.name} details`}
                        >
                          <ChevronRight size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* Clean Empty State */
              <div className="rounded-xl border border-dashed border-[var(--border-default)] p-8 text-center space-y-3 bg-[var(--bg-surface)]">
                <div className="w-10 h-10 mx-auto rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center">
                  <FolderGit2 size={20} />
                </div>
                <div className="space-y-1 max-w-sm mx-auto">
                  <h3 className="text-sm font-bold text-[var(--text-pure)]">
                    No Published Repositories
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Publish your project to apply for formal college organization sponsorship, cloud hosting credits, and faculty mentorship.
                  </p>
                </div>
                {onOpenCreateProject && (
                  <button
                    type="button"
                    onClick={onOpenCreateProject}
                    className="btn btn-primary btn-sm text-xs inline-flex items-center gap-1.5 shadow-sm mt-1 cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>Publish Project</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 4. Section: Sponsored Showcase OR Committee Evaluation Standards */}
          {communitySupportedProjects.length > 0 ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Star size={15} className="text-amber-400 fill-amber-400" />
                  <h3 className="text-sm font-bold text-[var(--text-pure)] tracking-tight">
                    Sponsored Campus Repositories ({communitySupportedProjects.length})
                  </h3>
                </div>
                <span className="text-xs text-[var(--text-tertiary)] font-mono">
                  Official College Registry
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {communitySupportedProjects.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => onSelectProject?.(p)}
                    className="p-5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-default)] space-y-3 shadow-sm cursor-pointer transition-all"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-[var(--text-pure)] hover:text-blue-400 transition-colors">
                          {p.name}
                        </h4>
                        <p className="text-xs text-[var(--text-secondary)] mt-1 line-clamp-2 leading-relaxed">
                          {p.summary}
                        </p>
                      </div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 shrink-0 flex items-center gap-1">
                        <Check size={10} />
                        <span>Backed</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {p.skills.slice(0, 4).map((skill) => (
                        <TechBadge key={skill} name={skill} />
                      ))}
                    </div>

                    <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-tertiary)]">
                      <span className="font-mono text-[var(--text-secondary)]">
                        @{p.owner.username}
                      </span>
                      <span className="text-blue-400 font-mono text-[11px] flex items-center gap-1">
                        <span>Inspect Project</span>
                        <ChevronRight size={12} />
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 space-y-4 shadow-sm">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
                <div className="flex items-center gap-2">
                  <BookOpen size={16} className="text-blue-400" />
                  <h3 className="text-sm font-bold text-[var(--text-pure)]">
                    Sponsorship Eligibility &amp; Governance Standards
                  </h3>
                </div>
                <span className="text-[11px] font-mono text-[var(--text-tertiary)]">
                  Evaluation Rubric
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-1">
                <div className="p-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-pure)]">
                    <Code2 size={14} className="text-blue-400" />
                    <span>1. Permissive License</span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                    Repository must carry an OSI-approved license (MIT, Apache-2.0, BSD) allowing campus collaboration and educational forkability.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-pure)]">
                    <GitPullRequest size={14} className="text-emerald-400" />
                    <span>2. Active Development</span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                    Minimum 3 cryptographically verifiable GitHub commits and working build scripts or functional prototype demonstrations.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-pure)]">
                    <FileText size={14} className="text-amber-400" />
                    <span>3. Architecture README</span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                    Complete documentation containing problem statement, system design diagram, environment variables, and local setup commands.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-pure)]">
                    <Users size={14} className="text-purple-400" />
                    <span>4. Student Maintenance</span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                    Led by at least one enrolled college engineer committed to mentoring peer contributors and reviewing community pull requests.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* MODE 2: REVIEW COMMITTEE DESK (Authorized reviewers/mods/admins) */}
      {/* ============================================================== */}
      {effectiveMode === 'reviewer' && isAuthorizedReviewer && (
        <div className="space-y-6">
          {/* Reviewer Context Banner */}
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-start justify-between gap-3 text-xs text-amber-200 flex-wrap">
            <div className="flex items-start gap-3">
              <ShieldCheck size={18} className="text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <strong className="font-semibold block text-amber-300">
                  Faculty &amp; Review Board Workspace
                </strong>
                <span className="text-[11.5px] leading-relaxed text-amber-200/80">
                  You are evaluating candidate applications against the official college engineering rubric. Server authorization and conflict-of-interest checks are enforced on every decision.
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void fetchReviewerApplications()}
              disabled={isLoadingApplications}
              className="btn btn-secondary btn-sm text-xs flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                size={12}
                className={isLoadingApplications ? 'animate-spin' : ''}
              />
              <span>Refresh Queue</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Left Column: Queue (1 col) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-tertiary)] uppercase tracking-wider">
                <span>Applications ({filteredReviewerApplications.length})</span>
                <span className="font-mono text-[10px] text-blue-400">
                  {currentUserRole}
                </span>
              </div>

              {/* Status Filter Chips */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { id: 'all', label: `All (${statusCounts.all})` },
                    { id: 'submitted', label: `Submitted (${statusCounts.submitted})` },
                    { id: 'under_review', label: `Under Review (${statusCounts.under_review})` },
                    { id: 'changes_requested', label: `Changes (${statusCounts.changes_requested})` },
                    { id: 'approved', label: `Approved (${statusCounts.approved})` },
                    { id: 'declined', label: `Declined (${statusCounts.declined})` },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => handleStatusFilterChange(chip.id)}
                    className={`status-pill cursor-pointer text-[10.5px] py-0.5 px-2.5 ${
                      selectedStatusFilter === chip.id ? 'active' : ''
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              {/* Department Filter Chips (Honest unavailability notice) */}
              <div className="space-y-2 pb-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-mono text-[var(--text-tertiary)] uppercase font-semibold mr-0.5">
                    Dept:
                  </span>
                  {[
                    { id: 'all' as const, label: 'All' },
                    { id: 'computer' as const, label: 'Computer (Unavailable)' },
                    { id: 'it' as const, label: 'IT (Unavailable)' },
                    { id: 'entc' as const, label: 'E&TC (Unavailable)' },
                  ].map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      className={`status-pill cursor-pointer text-[10.5px] py-0.5 px-2.5 ${
                        selectedDepartment === chip.id ? 'active' : ''
                      }`}
                      onClick={() => handleDepartmentChange(chip.id)}
                      title={
                        chip.id !== 'all'
                          ? 'Department metadata is not stored in the Project schema or returned by /api/support-applications'
                          : 'Show all applications'
                      }
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
                {selectedDepartment !== 'all' && (
                  <div className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 p-2 rounded-lg flex items-start gap-1.5 leading-relaxed">
                    <AlertCircle size={13} className="shrink-0 mt-0.5 text-amber-400" />
                    <span>
                      Department metadata is unavailable: Project.department is not stored in the database or returned by the support applications API.
                    </span>
                  </div>
                )}
              </div>

              {/* Queue List with Loading, Error & Empty States */}
              <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
                {selectedDepartment !== 'all' ? (
                  <div className="p-5 text-center text-xs space-y-2.5 bg-[var(--bg-surface)] border border-amber-500/30 rounded-xl">
                    <div className="flex items-center justify-center gap-1.5 text-amber-400 font-semibold">
                      <AlertCircle size={15} />
                      <span>Department Filtering Unavailable</span>
                    </div>
                    <p className="text-[11.5px] text-[var(--text-secondary)] leading-relaxed">
                      Department filtering cannot be performed until department metadata is added to the Project schema and support applications API.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleDepartmentChange('all')}
                      className="btn btn-secondary btn-sm text-[11px] cursor-pointer"
                    >
                      View All Applications
                    </button>
                  </div>
                ) : isLoadingApplications ? (
                  <div className="p-6 text-center text-xs text-[var(--text-secondary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl space-y-2">
                    <RefreshCw size={18} className="mx-auto animate-spin text-blue-400" />
                    <p>Loading support applications...</p>
                  </div>
                ) : applicationsError ? (
                  <div
                    role="alert"
                    className="p-5 text-center text-xs space-y-2.5 bg-[var(--bg-surface)] border border-rose-500/30 rounded-xl"
                  >
                    <div className="flex items-center justify-center gap-1.5 text-rose-400 font-semibold">
                      <AlertCircle size={15} />
                      <span>Failed to Load Queue</span>
                    </div>
                    <p className="text-[11.5px] text-[var(--text-secondary)] leading-relaxed">
                      {applicationsError}
                    </p>
                    <button
                      type="button"
                      onClick={() => void fetchReviewerApplications()}
                      className="btn btn-secondary btn-sm text-[11px] cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                ) : filteredReviewerApplications.length === 0 ? (
                  <div className="p-5 text-center text-xs space-y-2.5 text-[var(--text-secondary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl">
                    <FileText size={20} className="mx-auto text-[var(--text-tertiary)]" />
                    <p>
                      {applications.length === 0
                        ? 'No community support applications have been submitted yet.'
                        : 'No support applications match the selected status filter.'}
                    </p>
                    {selectedStatusFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => handleStatusFilterChange('all')}
                        className="btn btn-secondary btn-sm text-[11px] cursor-pointer"
                      >
                        Show All Statuses
                      </button>
                    )}
                  </div>
                ) : (
                  filteredReviewerApplications.map((app) => {
                    const linkedProject = projectsById.get(app.projectId);
                    const projectName = app.project?.name || linkedProject?.name || 'Untitled Project';
                    const statusMeta = getSupportStatusMeta(app.status);
                    const isSelected = app.id === selectedApplication?.id;
                    const isReviewed = Boolean(
                      app.reviewedBy ||
                        app.decisionDate ||
                        ['approved', 'changes_requested', 'declined'].includes(app.status)
                    );

                    return (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => handleSelectApplication(app.id)}
                        className={`w-full text-left p-3.5 rounded-xl border cursor-pointer transition-all space-y-1.5 ${
                          isSelected
                            ? 'bg-[var(--bg-surface-elevated)] border-blue-500 shadow-sm'
                            : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:border-[var(--border-hover)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--text-pure)] truncate">
                            {projectName}
                          </span>
                          <span
                            className={`text-[9.5px] font-mono px-2 py-0.5 rounded-full shrink-0 ${statusMeta.pillClass}`}
                          >
                            {statusMeta.label}
                          </span>
                        </div>

                        <div className="text-[11px] text-[var(--text-tertiary)] flex items-center justify-between font-mono gap-2">
                          <span className="truncate">
                            {linkedProject ? `@${linkedProject.owner.username}` : `Submitted ${formatDisplayDate(app.createdAt, 'Recent')}`}
                          </span>
                          {linkedProject?.maturity && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] capitalize shrink-0">
                              {linkedProject.maturity}
                            </span>
                          )}
                        </div>

                        {isReviewed && app.reviewedBy && (
                          <div className="text-[10px] text-blue-400 font-mono truncate pt-1 border-t border-[var(--border-subtle)]/50">
                            {(() => {
                              const rev = formatReviewerIdentity(app.reviewedBy);
                              return `✓ ${rev.label}: ${rev.display}`;
                            })()}
                            {app.decisionDate ? ` (${formatDisplayDate(app.decisionDate)})` : ''}
                          </div>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Column: Review Details (2 cols) */}
            <div className="md:col-span-2">
              {selectedApplication ? (
                <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 sm:p-7 space-y-6 shadow-sm">
                  <div className="flex items-start justify-between gap-3 pb-4 border-b border-[var(--border-subtle)] flex-wrap">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-lg font-bold text-[var(--text-pure)] break-words">
                          {selectedApplication.project?.name ||
                            selectedLinkedProject?.name ||
                            'Project Application'}
                        </h2>
                        {(selectedApplication.project?.repositoryUrl ||
                          selectedLinkedProject?.repoUrl) && (
                          <a
                            href={
                              selectedApplication.project?.repositoryUrl ||
                              selectedLinkedProject?.repoUrl
                            }
                            target="_blank"
                            rel="noreferrer"
                            className="text-blue-400 hover:text-blue-300"
                            aria-label="Open repository on GitHub"
                          >
                            <ExternalLink size={14} />
                          </a>
                        )}
                      </div>
                      {selectedLinkedProject?.summary && (
                        <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                          {selectedLinkedProject.summary}
                        </p>
                      )}
                      <p className="text-[11px] font-mono text-[var(--text-tertiary)] mt-1">
                        Submitted {formatDisplayDate(selectedApplication.createdAt, 'Recently')}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      {selectedLinkedProject?.owner?.branchOrMajor && (
                        <span className="text-[10.5px] font-mono px-2 py-0.5 rounded bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                          {selectedLinkedProject.owner.branchOrMajor}
                        </span>
                      )}
                      <span
                        className={`text-[10.5px] font-mono px-2.5 py-0.5 rounded-full font-semibold ${
                          getSupportStatusMeta(selectedApplication.status).pillClass
                        }`}
                      >
                        {getSupportStatusMeta(selectedApplication.status).label}
                      </span>
                    </div>
                  </div>

                  {/* Application Content */}
                  <div className="space-y-5 text-xs">
                    {/* Official Reviewer Attribution Banner */}
                    {(selectedApplication.reviewedBy ||
                      selectedApplication.decisionDate ||
                      selectedApplication.reviewerNotes ||
                      ['approved', 'changes_requested', 'declined'].includes(
                        selectedApplication.status
                      )) && (
                      <div className="p-3.5 sm:p-4 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] space-y-3 shadow-2xs">
                        <div className="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)] flex-wrap gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <ShieldCheck size={16} className="text-blue-400 shrink-0" />
                            <span className="font-bold text-xs text-[var(--text-pure)] truncate">
                              Official Reviewer Attribution
                            </span>
                          </div>
                          <span
                            className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-semibold shrink-0 ${
                              getSupportStatusMeta(selectedApplication.status).pillClass
                            }`}
                          >
                            Status: {getSupportStatusMeta(selectedApplication.status).label}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 text-xs">
                          {(() => {
                            const rev = formatReviewerIdentity(selectedApplication.reviewedBy);
                            return (
                              <div className="min-w-0">
                                <span className="text-[10.5px] font-mono text-[var(--text-tertiary)] block">
                                  {rev.label}:
                                </span>
                                <span className="font-semibold text-[var(--text-pure)] break-words">
                                  {rev.display}
                                </span>
                              </div>
                            );
                          })()}

                          <div className="min-w-0">
                            <span className="text-[10.5px] font-mono text-[var(--text-tertiary)] block">
                              Review Date:
                            </span>
                            <span className="font-medium text-[var(--text-primary)] break-words">
                              {formatDisplayDate(
                                selectedApplication.decisionDate,
                                'Decision Recorded'
                              )}
                            </span>
                          </div>

                          <div className="min-w-0">
                            <span className="text-[10.5px] font-mono text-[var(--text-tertiary)] block">
                              Review Status:
                            </span>
                            <span className="font-medium text-[var(--text-primary)]">
                              {getSupportStatusMeta(selectedApplication.status).label}
                            </span>
                          </div>
                        </div>

                        {selectedApplication.reviewerNotes && (
                          <div className="pt-2 border-t border-[var(--border-subtle)]/60 text-xs">
                            <span className="text-[10.5px] font-mono text-[var(--text-tertiary)] block mb-0.5">
                              Reviewer Notes:
                            </span>
                            <p className="text-[var(--text-secondary)] italic leading-relaxed break-words">
                              &ldquo;{selectedApplication.reviewerNotes}&rdquo;
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Problem Statement */}
                    <div className="p-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] space-y-1">
                      <span className="text-[var(--text-tertiary)] block text-[11px] font-mono">
                        Problem Statement:
                      </span>
                      <p className="text-[var(--text-pure)] leading-relaxed break-words">
                        {selectedApplication.problem}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="p-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] space-y-1">
                        <span className="text-[var(--text-tertiary)] block text-[11px] font-mono">
                          Target Audience:
                        </span>
                        <span className="text-[var(--text-pure)] font-semibold break-words block">
                          {selectedApplication.targetAudience}
                        </span>
                      </div>
                      <div className="p-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] space-y-1">
                        <span className="text-[var(--text-tertiary)] block text-[11px] font-mono">
                          Next Milestone:
                        </span>
                        <span className="text-[var(--text-pure)] font-semibold break-words block">
                          {selectedApplication.nextMilestone}
                        </span>
                      </div>
                    </div>

                    {/* Risks and Mitigations */}
                    <div className="p-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] space-y-1">
                      <span className="text-[var(--text-tertiary)] block text-[11px] font-mono">
                        Risks &amp; Mitigations:
                      </span>
                      <p className="text-[var(--text-secondary)] leading-relaxed break-words">
                        {selectedApplication.risksAndMitigations}
                      </p>
                    </div>

                    {/* Requested Resources */}
                    <div className="space-y-1.5">
                      <span className="text-[var(--text-tertiary)] block text-[11px] font-mono">
                        Requested Resources:
                      </span>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {selectedApplication.requestedSupport.map((req, i) => (
                          <span key={i} className="badge-tag text-xs py-1 px-2.5">
                            {req}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Standard Assessment Rubric */}
                    <div className="p-4 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] space-y-2.5">
                      <span className="font-bold text-[var(--text-pure)] text-xs block">
                        Standard Committee Evaluation Rubric
                      </span>
                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11.5px] text-[var(--text-secondary)]">
                        <li className="flex items-center gap-2">
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-[var(--text-tertiary)] shrink-0"
                            aria-hidden="true"
                          />
                          <span>Active campus maintainer</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-[var(--text-tertiary)] shrink-0"
                            aria-hidden="true"
                          />
                          <span>Campus engineering relevance</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-[var(--text-tertiary)] shrink-0"
                            aria-hidden="true"
                          />
                          <span>Concrete deployment path</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-[var(--text-tertiary)] shrink-0"
                            aria-hidden="true"
                          />
                          <span>Verified repository commits</span>
                        </li>
                      </ul>
                    </div>

                    {decisionSuccess && (
                      <div
                        role="status"
                        className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-xs flex items-center gap-2"
                      >
                        <CheckCircle2 size={14} className="shrink-0" />
                        <span>{decisionSuccess}</span>
                      </div>
                    )}

                    {/* Decision Workflow Controls */}
                    {isSelectedReviewable ? (
                      <div className="space-y-4 pt-3 border-t border-[var(--border-subtle)]">
                        {selectedHasConflictOfInterest && (
                          <div
                            role="alert"
                            className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-400 text-xs flex items-start gap-2"
                          >
                            <AlertCircle size={14} className="shrink-0 mt-0.5" />
                            <span>
                              Conflict of interest detected: You own or belong to this project. Server rules prohibit evaluating your own project&apos;s support application.
                            </span>
                          </div>
                        )}

                        <label className="flex items-start gap-2.5 cursor-pointer text-xs text-[var(--text-primary)]">
                          <input
                            type="checkbox"
                            checked={noConflictDeclared}
                            disabled={Boolean(submittingDecision)}
                            onChange={(e) => {
                              setDecisionError(null);
                              setNoConflictDeclared(e.target.checked);
                            }}
                            className="mt-0.5 rounded accent-blue-500"
                          />
                          <span className="leading-snug text-[var(--text-secondary)]">
                            I declare no conflict of interest (I am not the owner, maintainer, or team member of this repository).
                          </span>
                        </label>

                        <div className="space-y-1.5">
                          <label
                            htmlFor={notesId}
                            className="text-xs text-[var(--text-secondary)] font-medium flex items-center justify-between gap-2"
                          >
                            <span>Decision Rationale &amp; Reviewer Notes</span>
                            <span className="font-mono text-[10.5px] text-[var(--text-tertiary)]">
                              {notes.trim().length} chars
                            </span>
                          </label>
                          <span id={notesHintId} className="text-[11px] text-[var(--text-tertiary)] block">
                            At least {MIN_NEGATIVE_DECISION_NOTES_LENGTH} characters are required when requesting changes or declining an application.
                          </span>
                          <textarea
                            ref={notesTextareaRef}
                            id={notesId}
                            rows={3}
                            maxLength={2000}
                            disabled={Boolean(submittingDecision)}
                            value={notes}
                            onChange={(e) => {
                              setDecisionError(null);
                              setNotes(e.target.value);
                            }}
                            aria-invalid={decisionError ? 'true' : 'false'}
                            aria-describedby={
                              decisionError ? `${notesHintId} ${notesErrorId}` : notesHintId
                            }
                            className={`w-full bg-[var(--bg-canvas)] border rounded-xl p-3 text-xs text-[var(--text-pure)] outline-none focus:border-blue-500 transition-colors ${
                              decisionError ? 'border-rose-500/70' : 'border-[var(--border-default)]'
                            }`}
                            placeholder="Provide specific architecture feedback, milestone requirements, or approval notes..."
                          />
                        </div>

                        {decisionError && (
                          <div
                            id={notesErrorId}
                            role="alert"
                            className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-400 text-xs flex items-start gap-2"
                          >
                            <AlertCircle size={14} className="shrink-0 mt-0.5" />
                            <span>{decisionError}</span>
                          </div>
                        )}

                        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-2">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm text-xs cursor-pointer justify-center disabled:opacity-50"
                            disabled={!noConflictDeclared || Boolean(submittingDecision)}
                            onClick={() => void handleDecision('changes_requested')}
                          >
                            {submittingDecision === 'changes_requested' ? (
                              <RefreshCw size={13} className="animate-spin text-amber-400" />
                            ) : (
                              <AlertCircle size={13} className="text-amber-400" />
                            )}
                            <span>Request Changes</span>
                          </button>

                          <button
                            type="button"
                            className="btn btn-secondary btn-sm text-xs cursor-pointer text-rose-400 hover:text-rose-300 justify-center disabled:opacity-50"
                            disabled={!noConflictDeclared || Boolean(submittingDecision)}
                            onClick={() => void handleDecision('declined')}
                          >
                            {submittingDecision === 'declined' ? (
                              <RefreshCw size={13} className="animate-spin" />
                            ) : (
                              <XCircle size={13} />
                            )}
                            <span>Decline</span>
                          </button>

                          <button
                            type="button"
                            className="btn btn-primary btn-sm text-xs cursor-pointer shadow-md justify-center disabled:opacity-50"
                            disabled={!noConflictDeclared || Boolean(submittingDecision)}
                            onClick={() => void handleDecision('approved')}
                          >
                            {submittingDecision === 'approved' ? (
                              <RefreshCw size={13} className="animate-spin text-white" />
                            ) : (
                              <CheckCircle2 size={13} className="text-white" />
                            )}
                            <span>Approve Sponsorship</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                        Applications in{' '}
                        <strong className="text-[var(--text-pure)]">
                          {getSupportStatusMeta(selectedApplication.status).label}
                        </strong>{' '}
                        status cannot be decided again until the project owner or maintainer submits an updated application.
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-12 text-center text-xs text-[var(--text-secondary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl space-y-2">
                  <FileText size={24} className="mx-auto text-[var(--text-tertiary)]" />
                  <p>
                    {filteredReviewerApplications.length > 0
                      ? 'Select an application from the left queue to review.'
                      : 'No support application selected.'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
