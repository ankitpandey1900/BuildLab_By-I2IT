"use client";
import React, { useState, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { 
  Project, 
  StudentProfile, 
  CollaborationRequest,
  ProjectReadme,
  NotificationItem,
  ProjectIssue
} from './types';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { ProjectList } from './components/ProjectList';
import { Check, Archive, RotateCcw, ChevronDown, ChevronRight } from 'lucide-react';
import { authClient } from './lib/auth-client';
import { canVerifyStudents } from './lib/permissions';

import type { SavedSupportApplicationResponse } from './components/support/SupportApplicationModal';
import type { SupportApplicationApiRecord } from './components/SupportReviewerWorkspace';

const ProjectDetail = dynamic(() => import('./components/ProjectDetail').then(m => m.ProjectDetail));
const CollaborationModal = dynamic(() => import('./components/CollaborationModal').then(m => m.CollaborationModal));
const CreateProjectModal = dynamic(() => import('./components/CreateProjectModal').then(m => m.CreateProjectModal));
const CollaborationInbox = dynamic(() => import('./components/CollaborationInbox').then(m => m.CollaborationInbox));
const SupportReviewerWorkspace = dynamic(() => import('./components/SupportReviewerWorkspace').then(m => m.SupportReviewerWorkspace));
const SupportApplicationModal = dynamic(() => import('./components/support/SupportApplicationModal').then(m => m.SupportApplicationModal));
const ProfileView = dynamic(() => import('./components/ProfileView').then(m => m.ProfileView));
const StudentVerificationModal = dynamic(() => import('./components/StudentVerificationModal').then(m => m.StudentVerificationModal));
const AdminConsole = dynamic(() => import('./components/AdminConsole').then(m => m.AdminConsole));
const MentorChatModal = dynamic(() => import('./components/MentorChatModal').then(m => m.MentorChatModal));

const fallbackUser: StudentProfile = {
  id: '',
  name: 'Community Member',
  username: 'member',
  email: '',
  collegeVerified: false,
  collegeOrgId: '',
  githubConnected: false,
  avatarUrl: 'https://ui-avatars.com/api/?name=User&background=222&color=fff',
  bio: '',
  skills: [],
  interests: [],
  weeklyAvailabilityHours: 0,
  joinedDate: 'Recent',
  verifiedContributions: []
};

interface AppProps { 
  initialUser?: StudentProfile; 
  initialProjects?: Project[]; 
  initialArchivedProjects?: Project[];
  initialHasMoreProjects?: boolean;
  initialRequests?: CollaborationRequest[];
  initialNotifications?: NotificationItem[];
  initialProjectSlug?: string;
}

export const App: React.FC<AppProps> = ({ 
  initialUser, 
  initialProjects: persistedProjects, 
  initialArchivedProjects,
  initialHasMoreProjects = false,
  initialRequests: persistedRequests,
  initialNotifications: persistedNotifications,
  initialProjectSlug,
}) => {
  const [projects, setProjects] = useState<Project[]>(persistedProjects ?? []);
  const [archivedProjects, setArchivedProjects] = useState<Project[]>(initialArchivedProjects ?? []);
  const [showArchivedProjects, setShowArchivedProjects] = useState(false);
  const [hasMoreProjects, setHasMoreProjects] = useState<boolean>(initialHasMoreProjects);
  const [isLoadingMoreProjects, setIsLoadingMoreProjects] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<StudentProfile>(initialUser ?? fallbackUser);
  const [collabRequests, setCollabRequests] = useState<CollaborationRequest[]>(persistedRequests ?? []);
  const [notifications, setNotifications] = useState<NotificationItem[]>(persistedNotifications ?? []);
  
  // Navigation
  const [currentTab, setCurrentTab] = useState<'home' | 'catalog' | 'collab' | 'support' | 'profile' | 'admin'>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProject, setSelectedProject] = useState<Project | null>(() => {
    if (!initialProjectSlug) return null;
    return (persistedProjects ?? []).find((p) => p.slug === initialProjectSlug) ?? null;
  });

  // Keep selected project in sync with any project mutations (sponsorship application, handover, archive/restore)
  const activeSelectedProject = useMemo(() => {
    if (!selectedProject) return null;
    return (
      projects.find(p => p.id === selectedProject.id) ||
      archivedProjects.find(p => p.id === selectedProject.id) ||
      selectedProject
    );
  }, [projects, archivedProjects, selectedProject]);

  // Modals
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [collabModalProject, setCollabModalProject] = useState<Project | null>(null);
  const [collabModalRole, setCollabModalRole] = useState<string | undefined>();
  const [collabModalProblem, setCollabModalProblem] = useState<string | undefined>();
  const [isVerificationModalOpen, setIsVerificationModalOpen] = useState(false);
  const [verificationActionReason, setVerificationActionReason] = useState<string>('');
  const [mentorChatProject, setMentorChatProject] = useState<Project | null>(null);
  const [supportModalProject, setSupportModalProject] = useState<Project | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isUserVerified = currentUser.verificationStatus === 'VERIFIED' || currentUser.collegeVerified;
  const isGuest = currentUser.isGuest || !currentUser.id;
  const canAccessAdmin = !isGuest && canVerifyStudents(currentUser.role ?? "student");

  const checkVerificationOrPrompt = (actionReason: string): boolean => {
    if (isGuest) {
      if (typeof window !== 'undefined') {
        window.location.href = '/sign-in';
      }
      return false;
    }
    if (!isUserVerified) {
      setVerificationActionReason(actionReason);
      setIsVerificationModalOpen(true);
      return false;
    }
    return true;
  };

  const handleOpenCollabModal = (project: Project, role?: string, problemTitle?: string) => {
    if (!checkVerificationOrPrompt('verify your college PRN to claim tasks and pitch solutions')) return;
    setCollabModalProject(project);
    setCollabModalRole(role);
    setCollabModalProblem(problemTitle);
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  // Create Project handler
  const handleCreateProject = async (
    newProjectData: Omit<
      Project,
      'id' | 'createdAt' | 'lastActivity' | 'verifiedCommitsCount' | 'collaboratorsCount'
    >
  ): Promise<boolean> => {
    if (!checkVerificationOrPrompt('verify your college PRN to publish a new repository')) {
      return false;
    }

    const validApiStatuses = ['idea', 'prototype', 'active', 'maintenance'] as const;
    const apiStatus = validApiStatuses.includes(
      newProjectData.maturity as (typeof validApiStatuses)[number]
    )
      ? newProjectData.maturity
      : 'active';

    const payload = {
      name: newProjectData.name,
      summary: newProjectData.summary,
      problemStatement: newProjectData.problemStatement,
      status: apiStatus,
      visibility: newProjectData.visibility || 'college',
      repositoryUrl: newProjectData.repoUrl || '',
      skills: newProjectData.skills,
      teamNeeds: newProjectData.openRoles.map(r => r.role),
      license: newProjectData.license,
      readme: newProjectData.readme ? JSON.stringify(newProjectData.readme) : undefined,
    };

    let response: Response;
    try {
      response = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch {
      const networkError = 'Network error publishing project. Please check your connection and try again.';
      showToast(networkError);
      throw new Error(networkError);
    }

    const saved = await response.json().catch(() => null);
    if (!response.ok || !saved?.id) {
      const errorMessage = saved?.message ?? 'Unable to publish this project.';
      showToast(errorMessage);
      throw new Error(errorMessage);
    }

    const parseStringList = (raw: unknown, fallback: string[]): string[] => {
      if (Array.isArray(raw)) {
        return raw.filter((item): item is string => typeof item === 'string');
      }
      if (typeof raw === 'string') {
        try {
          const parsed = JSON.parse(raw);
          return Array.isArray(parsed)
            ? parsed.filter((item): item is string => typeof item === 'string')
            : fallback;
        } catch {
          return fallback;
        }
      }
      return fallback;
    };

    const parseSavedReadme = (raw: unknown): ProjectReadme | undefined => {
      if (!raw || typeof raw !== 'string') return undefined;
      if (raw.startsWith('{')) {
        try {
          return JSON.parse(raw) as ProjectReadme;
        } catch {
          return { rawMarkdown: raw };
        }
      }
      return { rawMarkdown: raw };
    };

    const savedSkills = parseStringList(saved.skills, newProjectData.skills);
    const savedTeamNeeds = parseStringList(
      saved.teamNeeds,
      newProjectData.openRoles.map(r => r.role)
    );
    const hydratedOpenRoles = savedTeamNeeds.map((roleName) => {
      const matched = newProjectData.openRoles.find(
        r => r.role.toLowerCase() === roleName.toLowerCase()
      );
      return (
        matched ?? {
          role: roleName,
          count: 1,
          description: `Looking for a ${roleName}.`,
        }
      );
    });

    const serverOwner = saved.owner as
      | {
          id?: string;
          name?: string;
          image?: string | null;
          branchYear?: string | null;
          department?: string | null;
          emailVerified?: boolean;
        }
      | undefined;

    const serverMembers = Array.isArray(saved.members)
      ? (saved.members as Array<{
          id: string;
          userId: string;
          role: string;
          user?: { id: string; name: string; image?: string | null };
        }>)
      : [];

    const hydratedMembers = serverMembers.map(m => ({
      id: m.id,
      userId: m.userId,
      role: m.role,
      user: m.user
        ? {
            id: m.user.id,
            name: m.user.name,
            avatarUrl: m.user.image ?? undefined,
          }
        : undefined,
    }));

    const newProject: Project = {
      ...newProjectData,
      id: saved.id,
      slug: saved.slug,
      name: saved.name ?? newProjectData.name,
      summary: saved.summary ?? newProjectData.summary,
      problemStatement: saved.problemStatement ?? newProjectData.problemStatement,
      track: 'independent',
      maturity: (saved.maturity ?? saved.status ?? newProjectData.maturity) as Project['maturity'],
      visibility: (saved.visibility ?? newProjectData.visibility ?? 'college') as Project['visibility'],
      repoUrl: saved.repositoryUrl ?? undefined,
      license: saved.license ?? undefined,
      skills: savedSkills,
      currentStack: savedSkills,
      openRoles: hydratedOpenRoles,
      readme: parseSavedReadme(saved.readme) ?? newProjectData.readme,
      owner: serverOwner?.id
        ? {
            id: serverOwner.id,
            name: serverOwner.name || currentUser.name,
            username: currentUser.username,
            collegeVerified: Boolean(serverOwner.emailVerified ?? currentUser.collegeVerified),
            avatarUrl: serverOwner.image || currentUser.avatarUrl,
            branchOrMajor: serverOwner.department || '',
          }
        : newProjectData.owner,
      members: hydratedMembers.length > 0 ? hydratedMembers : newProjectData.members,
      starsCount: 0,
      verifiedCommitsCount: saved._count?.verifiedContributions ?? 0,
      collaboratorsCount: hydratedMembers.length > 0 ? hydratedMembers.length : 1,
      createdAt: saved.createdAt
        ? String(saved.createdAt).slice(0, 10)
        : new Date().toISOString().split('T')[0],
      lastActivity: saved.updatedAt
        ? new Date(saved.updatedAt).toLocaleDateString()
        : 'Just now',
    };

    setProjects(prev => [newProject, ...prev]);
    showToast(`Published "${newProject.name}" to directory.`);
    setSelectedProject(newProject);
    return true;
  };

  // Submit Collab Pitch / Role Application
  const handleSubmitCollab = async (role: string, message: string, targetIssueTitle?: string, weeklyHours?: number) => {
    if (!collabModalProject) return;

    const response = await fetch(`/api/projects/${collabModalProject.id}/roles/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role, message, targetIssueTitle, weeklyHours })
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      showToast(body?.message ?? 'Unable to send collaboration request.');
      return;
    }
    const saved = await response.json();

    const newReq: CollaborationRequest = {
      id: saved.id ?? saved.application?.id ?? `req-${Date.now()}`,
      projectId: collabModalProject.id,
      projectName: collabModalProject.name,
      applicant: {
        id: currentUser.id,
        name: currentUser.name,
        username: currentUser.username,
        avatarUrl: currentUser.avatarUrl,
        skills: currentUser.skills,
        collegeVerified: currentUser.collegeVerified
      },
      role,
      targetIssueTitle,
      message,
      status: 'pending',
      submittedAt: 'Just now'
    };

    setCollabRequests(prev => [newReq, ...prev]);
    setCollabModalProject(null);
    setCollabModalRole(undefined);
    setCollabModalProblem(undefined);
    showToast(targetIssueTitle ? `Pitched solution for "${targetIssueTitle}".` : `Application submitted for "${role}"!`);
  };

  // Update Collab Status
  const handleUpdateCollabStatus = async (requestId: string, newStatus: 'accepted' | 'declined' | 'changes_requested') => {
    const targetRequest = collabRequests.find(r => r.id === requestId);
    const response = await fetch(`/api/collaboration-requests/${requestId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: newStatus }) });
    if (!response.ok) { const body = await response.json().catch(() => null); showToast(body?.message ?? 'Unable to update this request.'); return; }
    setCollabRequests(prev => prev.map(r => {
      if (r.id === requestId) {
        return { ...r, status: newStatus };
      }
      return r;
    }));

    if (newStatus === 'accepted' && targetRequest) {
      setProjects(prev => prev.map(p => {
        if (p.id !== targetRequest.projectId) return p;

        const existingMembers = p.members || [];
        const existingIndex = existingMembers.findIndex(
          m => m.userId === targetRequest.applicant.id
        );

        let updatedMembers: NonNullable<Project['members']>;
        let addedNewMember = false;

        if (existingIndex >= 0) {
          updatedMembers = existingMembers.map((m, idx) =>
            idx === existingIndex
              ? {
                  ...m,
                  role: targetRequest.role,
                  user: m.user ?? {
                    id: targetRequest.applicant.id,
                    name: targetRequest.applicant.name,
                    avatarUrl: targetRequest.applicant.avatarUrl,
                  },
                }
              : m
          );
        } else if (targetRequest.applicant.id !== p.owner.id) {
          addedNewMember = true;
          updatedMembers = [
            ...existingMembers,
            {
              id: `member-${targetRequest.id}`,
              userId: targetRequest.applicant.id,
              role: targetRequest.role,
              user: {
                id: targetRequest.applicant.id,
                name: targetRequest.applicant.name,
                avatarUrl: targetRequest.applicant.avatarUrl,
              },
            },
          ];
        } else {
          return p;
        }

        return {
          ...p,
          members: updatedMembers,
          collaboratorsCount: addedNewMember
            ? p.collaboratorsCount + 1
            : p.collaboratorsCount,
        };
      }));
      showToast('Collaborator accepted to team.');
    } else if (newStatus === 'accepted') {
      showToast('Collaborator accepted to team.');
    } else if (newStatus === 'declined') {
      showToast('Request declined.');
    } else {
      showToast('Requested more information from applicant.');
    }
  };

  // Support Review Decision
  const handleReviewDecision = async (
    applicationId: string,
    projectId: string,
    decision: 'approved' | 'changes_requested' | 'declined',
    notes?: string
  ): Promise<SupportApplicationApiRecord> => {
    const res = await fetch(`/api/support-applications/${applicationId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decision,
        ...(notes && notes.trim().length > 0 ? { notes: notes.trim() } : {}),
      }),
    });

    const body = (await res.json().catch(() => null)) as
      | (SupportApplicationApiRecord & { message?: string })
      | null;

    if (!res.ok || !body) {
      const errorMessage = body?.message || 'Unable to record decision.';
      showToast(errorMessage);
      throw new Error(errorMessage);
    }

    const formattedDecisionDate = body.decisionDate
      ? new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(
          new Date(body.decisionDate)
        )
      : undefined;

    setProjects(prev => prev.map(p => {
      if (p.id === projectId) {
        const existingApp = p.supportApplication;
        return {
          ...p,
          track: decision === 'approved' ? 'community_supported' : p.track,
          maturity: decision === 'approved' ? 'active' : p.maturity,
          supportApplication: {
            id: body.id,
            status: body.status,
            problem: body.problem ?? existingApp?.problem ?? '',
            targetAudience: body.targetAudience ?? existingApp?.targetAudience ?? '',
            requestedSupport: Array.isArray(body.requestedSupport)
              ? body.requestedSupport
              : existingApp?.requestedSupport ?? [],
            risksAndMitigations:
              body.risksAndMitigations ?? existingApp?.risksAndMitigations ?? '',
            nextMilestone: body.nextMilestone ?? existingApp?.nextMilestone ?? '',
            submittedAt: existingApp?.submittedAt ?? 'Recent',
            reviewerNotes: body.reviewerNotes ?? undefined,
            reviewedBy: body.reviewedBy ?? undefined,
            decisionDate: formattedDecisionDate,
          },
        };
      }
      return p;
    }));

    showToast(`Decision recorded: ${decision.replace('_', ' ')}.`);
    return body;
  };

  // Open Community Support Application Modal
  const handleApplySupport = (project: Project) => {
    if (!checkVerificationOrPrompt('verify your college PRN to apply for community support')) return;
    setSupportModalProject(project);
  };

  const handleSupportApplicationSubmitted = (
    projectId: string,
    saved: SavedSupportApplicationResponse,
    isResubmission: boolean
  ) => {
    const submittedDate = saved.updatedAt || saved.createdAt;
    const formattedSubmittedAt = submittedDate
      ? new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(
          new Date(submittedDate)
        )
      : 'Today';

    let projectName = '';
    setProjects(prev => prev.map(p => {
      if (p.id === projectId) {
        projectName = p.name;
        return {
          ...p,
          supportApplication: {
            id: saved.id,
            status: saved.status,
            problem: saved.problem,
            targetAudience: saved.targetAudience,
            requestedSupport: saved.requestedSupport,
            risksAndMitigations: saved.risksAndMitigations,
            nextMilestone: saved.nextMilestone,
            submittedAt: formattedSubmittedAt,
            reviewerNotes: saved.reviewerNotes ?? undefined,
            reviewedBy: saved.reviewedBy ?? undefined,
            decisionDate: saved.decisionDate ?? undefined,
          },
        };
      }
      return p;
    }));

    setSupportModalProject(null);
    showToast(
      isResubmission
        ? `Updated support application for "${projectName || 'project'}".`
        : `Support application submitted for "${projectName || 'project'}".`
    );
  };

  // Stalled Handover Request
  const handleRequestHandover = async (project: Project) => {
    try {
      const res = await fetch(`/api/projects/${project.id}/handover`, { method: 'POST' });
      if (!res.ok) {
        showToast('Unable to flag project for handover.');
        return;
      }
      setProjects(prev => prev.map(p => {
        if (p.id === project.id) {
          return { ...p, handoverFlagged: true };
        }
        return p;
      }));
      showToast(`Project flagged for handover. Maintainer notified via registered campus email.`);
    } catch {
      showToast('Network error requesting handover.');
    }
  };

  // Complete Project Handover / Transfer Ownership
  const handleAcceptHandover = async (projectId: string, newOwnerId: string) => {
    try {
      const res = await fetch(`/api/projects/${projectId}/handover/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newOwnerId }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        showToast(data?.message || 'Unable to complete project handover.');
        return;
      }
      setProjects(prev => prev.map(p => {
        if (p.id === projectId) {
          const oldOwnerId = p.owner.id;
          const newOwnerMember = p.members?.find(m => m.userId === newOwnerId);
          const newOwnerUser = newOwnerMember?.user;
          const updatedOwner = newOwnerUser ? {
            ...p.owner,
            id: newOwnerId,
            name: newOwnerUser.name || p.owner.name,
            avatarUrl: newOwnerUser.avatarUrl || p.owner.avatarUrl,
          } : {
            ...p.owner,
            id: newOwnerId,
          };
          const updatedMembers = (p.members || []).map(m => {
            if (m.userId === oldOwnerId) return { ...m, role: 'mentor' };
            if (m.userId === newOwnerId) return { ...m, role: 'lead' };
            return m;
          });
          return {
            ...p,
            owner: updatedOwner,
            handoverFlagged: false,
            members: updatedMembers,
          };
        }
        return p;
      }));
      showToast(data?.message || 'Project ownership transferred successfully.');
    } catch {
      showToast('Network error transferring project ownership.');
    }
  };

  // Update Project README Documentation
  const handleUpdateReadme = async (project: Project, updatedReadme: ProjectReadme) => {
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ readme: JSON.stringify(updatedReadme) }),
      });
      if (!res.ok) {
        showToast('Unable to save README updates to server.');
        return;
      }
      setProjects(prev => prev.map(p => {
        if (p.id === project.id) {
          return { ...p, readme: updatedReadme };
        }
        return p;
      }));
      showToast(`README documentation updated for "${project.name}".`);
    } catch {
      showToast('Network error updating README.');
    }
  };

  // Toggle GitHub connection
  const handleToggleGithub = () => {
    if (!currentUser.githubConnected) { authClient.signIn.social({ provider: 'github', callbackURL: '/dashboard' }); return; }
    void fetch('/api/github', { method: 'DELETE' }).then(response => {
      if (!response.ok) throw new Error();
      setCurrentUser(user => ({ ...user, githubConnected: false, githubUsername: undefined }));
      showToast('GitHub account disconnected.');
    }).catch(() => showToast('Unable to disconnect GitHub.'));
  };

  // Update profile details
  const handleUpdateUser = async (updated: Partial<StudentProfile>) => {
    const response = await fetch('/api/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: updated.name, bio: updated.bio, branchYear: updated.collegeOrgId, skills: updated.skills, interests: updated.interests, availability: updated.weeklyAvailabilityHours }) });
    if (!response.ok) { showToast('Unable to save profile changes.'); return; }
    setCurrentUser(prev => ({ ...prev, ...updated }));
    showToast('Profile updated successfully.');
  };

  const handleMarkNotificationsRead = async () => {
    try {
      await fetch('/api/notifications', { method: 'PATCH' });
      setNotifications(prev => prev.map(n => ({ ...n, readAt: new Date().toISOString() })));
    } catch {
      // Ignore
    }
  };

  const handleUpdateProject = async (projectId: string, updateData: Partial<Project>) => {
    const response = await fetch(`/api/projects/${projectId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: updateData.name,
        summary: updateData.summary,
        problemStatement: updateData.problemStatement,
        maturity: updateData.maturity,
        visibility: updateData.visibility,
        repositoryUrl:
          updateData.repoUrl !== undefined
            ? updateData.repoUrl.trim() || null
            : undefined,
        license: updateData.license,
        skills: updateData.skills,
        teamNeeds: updateData.openRoles?.map(r => r.role),
      }),
    });
    if (!response.ok) {
      const err = await response.json().catch(() => null);
      showToast(err?.message || 'Failed to update project.');
      return;
    }
    const updated = await response.json();
    setProjects(prev => prev.map(p => {
      if (p.id === projectId) {
        return {
          ...p,
          ...updateData,
          name: updated.name ?? p.name,
          summary: updated.summary ?? p.summary,
          problemStatement: updated.problemStatement ?? p.problemStatement,
          maturity: (updated.maturity ?? p.maturity) as Project['maturity'],
          visibility: (updated.visibility ?? p.visibility) as Project['visibility'],
          repoUrl:
            'repositoryUrl' in updated
              ? (updated.repositoryUrl ?? undefined)
              : p.repoUrl,
          license: updated.license ?? p.license,
          lastActivity: 'Just now',
        };
      }
      return p;
    }));
    showToast('Project updated successfully.');
  };

  const handleArchiveProject = async (projectId: string) => {
    const response = await fetch(`/api/projects/${projectId}`, { method: 'DELETE' });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const errorMessage = body?.message || 'Unable to archive project.';
      showToast(errorMessage);
      throw new Error(errorMessage);
    }

    const sourceProject =
      projects.find(p => p.id === projectId) ||
      (selectedProject?.id === projectId ? selectedProject : null);

    setProjects(prev => prev.filter(p => p.id !== projectId));

    if (sourceProject) {
      const archivedEntry: Project = {
        ...sourceProject,
        maturity: 'archived',
        lastActivity: 'Just now',
      };
      setArchivedProjects(prev => [
        archivedEntry,
        ...prev.filter(p => p.id !== projectId),
      ]);
      setSelectedProject(archivedEntry);
    }

    showToast('Project archived.');
  };

  const handleRestoreProject = async (projectId: string) => {
    const response = await fetch(`/api/projects/${projectId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ restore: true }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const errorMessage = body?.message || 'Unable to restore project.';
      showToast(errorMessage);
      throw new Error(errorMessage);
    }

    const sourceProject =
      archivedProjects.find(p => p.id === projectId) ||
      (selectedProject?.id === projectId ? selectedProject : null);

    setArchivedProjects(prev => prev.filter(p => p.id !== projectId));

    const restoredMaturity = (
      body?.maturity && body.maturity !== 'archived'
        ? body.maturity
        : body?.status && body.status !== 'archived'
        ? body.status
        : 'active'
    ) as Project['maturity'];

    if (sourceProject) {
      const restoredEntry: Project = {
        ...sourceProject,
        maturity: restoredMaturity,
        lastActivity: 'Just now',
      };
      setProjects(prev => [
        restoredEntry,
        ...prev.filter(p => p.id !== projectId),
      ]);
      setSelectedProject(restoredEntry);
    }

    showToast('Project restored to directory.');
  };

  const handleCreateTask = async (projectId: string, task: { title: string; description: string; difficulty: 'beginner' | 'intermediate' | 'advanced'; role?: string; suggestedFiles?: string[]; mentorId?: string }) => {
    const response = await fetch(`/api/projects/${projectId}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(task),
    });
    if (!response.ok) {
      showToast('Unable to create task.');
      return;
    }
    const created = await response.json();
    const newTask: ProjectIssue = {
      id: created.id,
      title: created.title,
      description: created.description,
      difficulty: created.difficulty,
      status: created.status,
      linkedRole: created.role ?? undefined,
      suggestedFiles: task.suggestedFiles ?? [],
      tags: [],
      mentorId: created.mentorId ?? undefined,
      mentor: created.mentor
        ? {
            id: created.mentor.id,
            name: created.mentor.name,
            avatarUrl: created.mentor.image ?? undefined,
          }
        : undefined,
    };
    setProjects(prev => prev.map(p => {
      if (p.id === projectId) {
        const updatedTasks = [newTask, ...(p.tasks || [])];
        const updatedRoles = p.openRoles.map(r => {
          if (!newTask.linkedRole || r.role.toLowerCase() === newTask.linkedRole.toLowerCase()) {
            return { ...r, problems: [newTask, ...(r.problems || [])] };
          }
          return r;
        });
        return { ...p, tasks: updatedTasks, openRoles: updatedRoles };
      }
      return p;
    }));
    showToast(`Task "${newTask.title}" added to project.`);
  };

  const handleUpdateTaskStatus = async (projectId: string, taskId: string, newStatus: 'open' | 'in_progress' | 'resolved') => {
    const response = await fetch(`/api/projects/${projectId}/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus }),
    });
    if (!response.ok) {
      showToast('Unable to update task status.');
      return;
    }
    setProjects(prev => prev.map(p => {
      if (p.id === projectId) {
        const updatedTasks = (p.tasks || []).map(t => t.id === taskId ? { ...t, status: newStatus } : t);
        const updatedRoles = p.openRoles.map(r => ({
          ...r,
          problems: (r.problems || []).map(prob => prob.id === taskId ? { ...prob, status: newStatus } : prob),
        }));
        return { ...p, tasks: updatedTasks, openRoles: updatedRoles };
      }
      return p;
    }));
    showToast(`Task marked as ${newStatus.replace('_', ' ')}.`);
  };

  const handleUpdateTaskMentor = async (projectId: string, taskId: string, mentorId: string) => {
    const response = await fetch(`/api/projects/${projectId}/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mentorId }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      showToast(data?.message || 'Unable to update task mentor.');
      return;
    }
    setProjects(prev => prev.map(p => {
      if (p.id === projectId) {
        const mentorObj = data?.mentor
          ? { id: data.mentor.id, name: data.mentor.name, avatarUrl: data.mentor.image ?? undefined }
          : undefined;
        const updateTask = (t: ProjectIssue): ProjectIssue =>
          t.id === taskId
            ? {
                ...t,
                mentorId: data?.mentorId ?? mentorId,
                mentor: mentorObj ?? t.mentor,
              }
            : t;
        return {
          ...p,
          tasks: (p.tasks || []).map(updateTask),
          openRoles: p.openRoles.map(r => ({
            ...r,
            problems: (r.problems || []).map(updateTask),
          })),
        };
      }
      return p;
    }));
    showToast(`Task mentor updated${data?.mentor?.name ? ` to ${data.mentor.name}` : ''}.`);
  };

  const handleAssignTask = async (projectId: string, taskId: string, assigneeId: string) => {
    try {
      const response = await fetch(`/api/projects/${projectId}/tasks/${taskId}/assign`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assigneeId }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        showToast(data?.message || 'Unable to assign task.');
        return;
      }
      setProjects(prev => prev.map(p => {
        if (p.id === projectId) {
          const resolvedAssigneeId =
            typeof data?.assigneeId === 'string' && data.assigneeId
              ? data.assigneeId
              : assigneeId;
          const assigneeMember = p.members?.find(m => m.userId === resolvedAssigneeId);
          const assigneeUser =
            assigneeMember?.user ||
            (p.owner.id === resolvedAssigneeId
              ? { id: p.owner.id, name: p.owner.name, avatarUrl: p.owner.avatarUrl }
              : undefined);
          const updateTask = (t: ProjectIssue): ProjectIssue =>
            t.id === taskId
              ? {
                  ...t,
                  status: (data?.status as ProjectIssue['status']) || 'in_progress',
                  assigneeId: resolvedAssigneeId,
                  assignee: assigneeUser
                    ? {
                        id: resolvedAssigneeId,
                        name: assigneeUser.name || 'Member',
                        avatarUrl: assigneeUser.avatarUrl,
                      }
                    : undefined,
                }
              : t;
          const updatedTasks = (p.tasks || []).map(updateTask);
          const updatedRoles = p.openRoles.map(r => ({
            ...r,
            problems: (r.problems || []).map(updateTask),
          }));
          return { ...p, tasks: updatedTasks, openRoles: updatedRoles };
        }
        return p;
      }));
      showToast('Task assigned successfully.');
    } catch {
      showToast('Network error assigning task.');
    }
  };

  const handleLoadMoreProjects = async (): Promise<boolean> => {
    if (isLoadingMoreProjects || !hasMoreProjects) return false;
    setIsLoadingMoreProjects(true);
    try {
      const response = await fetch(
        `/api/projects?format=dashboard&take=18&skip=${projects.length}`,
        { cache: 'no-store' }
      );
      if (!response.ok) {
        showToast('Unable to load more projects.');
        return false;
      }
      const data = await response.json();
      const incoming = Array.isArray(data?.projects) ? (data.projects as Project[]) : [];
      setProjects((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        const next = incoming.filter((p) => !seen.has(p.id));
        return [...prev, ...next];
      });
      setHasMoreProjects(Boolean(data?.hasMore));
      return incoming.length > 0;
    } catch {
      showToast('Network error loading more projects.');
      return false;
    } finally {
      setIsLoadingMoreProjects(false);
    }
  };

  const handleSignOut = async () => {
    await authClient.signOut();
    window.location.assign('/sign-in');
  };

  return (
    <div className="app-container">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="toast-clean">
          <Check size={14} color="var(--accent-primary)" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Header */}
      <Header
        currentTab={currentTab}
        setCurrentTab={(tab) => {
          setCurrentTab(tab);
          setSelectedProject(null);
        }}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        currentUser={currentUser}
        pendingRequestsCount={collabRequests.filter(r => r.status === 'pending').length}
        notifications={notifications}
        onMarkNotificationsRead={handleMarkNotificationsRead}
        onOpenCreateProject={() => {
          if (checkVerificationOrPrompt('verify your college PRN to publish a new repository')) {
            setIsCreateOpen(true);
          }
        }}
        onSignOut={handleSignOut}
      />

      {/* Main Content Area */}
      <main className="main-content">
        {/* Tab: Projects — HeroSection + project list/detail */}
        {(currentTab === 'catalog' || currentTab === 'home') && (
          activeSelectedProject ? (
            <ProjectDetail
              project={activeSelectedProject}
              currentUser={currentUser}
              userRequests={collabRequests}
              onBack={() => setSelectedProject(null)}
              onRequestCollab={handleOpenCollabModal}
              onApplySupport={handleApplySupport}
              onRequestHandover={handleRequestHandover}
              onAcceptHandover={handleAcceptHandover}
              onUpdateReadme={handleUpdateReadme}
              onUpdateProject={handleUpdateProject}
              onArchiveProject={handleArchiveProject}
              onRestoreProject={handleRestoreProject}
              onCreateTask={handleCreateTask}
              onUpdateTaskStatus={handleUpdateTaskStatus}
              onUpdateTaskMentor={handleUpdateTaskMentor}
              onAssignTask={handleAssignTask}
              onOpenMentorChat={(p) => setMentorChatProject(p)}
            />
          ) : (
            <>
              <HeroSection
                onExplore={() => {
                  const el = document.querySelector('.filter-toolbar');
                  el?.scrollIntoView({ behavior: 'smooth' });
                }}
                onNewProject={() => {
                  if (checkVerificationOrPrompt('verify your college PRN to publish a new repository')) {
                    setIsCreateOpen(true);
                  }
                }}
                projectsCount={projects.length}
                communitySupportedCount={projects.filter(p => p.track === 'community_supported').length}
              />

              <ProjectList
                projects={projects}
                searchQuery={searchQuery}
                onSelectProject={(p) => setSelectedProject(p)}
                hasMoreOnServer={hasMoreProjects}
                isLoadingMore={isLoadingMoreProjects}
                onLoadMoreFromServer={handleLoadMoreProjects}
              />

              {archivedProjects.length > 0 && (
                <section className="max-w-7xl mx-auto mt-8 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 shadow-sm space-y-4">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-zinc-500/10 border border-zinc-500/25 text-zinc-400 flex items-center justify-center shrink-0">
                        <Archive size={15} />
                      </div>
                      <div>
                        <h2 className="text-sm font-bold text-[var(--text-pure)]">
                          Archived Projects ({archivedProjects.length})
                        </h2>
                        <p className="text-xs text-[var(--text-secondary)]">
                          Hidden from the campus directory. Owners and admins can inspect or restore them.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowArchivedProjects(prev => !prev)}
                      className="btn btn-secondary btn-sm text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>{showArchivedProjects ? 'Hide Archived' : 'View Archived'}</span>
                      <ChevronDown
                        size={13}
                        className={`transition-transform ${showArchivedProjects ? 'rotate-180' : ''}`}
                      />
                    </button>
                  </div>

                  {showArchivedProjects && (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-[var(--border-subtle)]">
                      {archivedProjects.map(archived => (
                        <div
                          key={archived.id}
                          className="p-4 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="text-sm font-semibold text-[var(--text-pure)] truncate">
                                {archived.name}
                              </h3>
                              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-zinc-500/10 border border-zinc-500/25 text-zinc-400 shrink-0">
                                Archived
                              </span>
                            </div>
                            <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                              {archived.summary}
                            </p>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]/70">
                            <span className="text-[11px] font-mono text-[var(--text-tertiary)] truncate">
                              @{archived.owner.username}
                            </span>
                            <button
                              type="button"
                              onClick={() => setSelectedProject(archived)}
                              className="btn btn-secondary btn-sm text-xs flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw size={12} />
                              <span>Inspect / Restore</span>
                              <ChevronRight size={12} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </>
          )
        )}

        {/* Tab: Collaboration Desk */}
        {currentTab === 'collab' && (
          <CollaborationInbox
            requests={collabRequests}
            currentUserId={currentUser.id}
            onUpdateStatus={handleUpdateCollabStatus}
          />
        )}

        {/* Tab: Community Support Review Desk */}
        {currentTab === 'support' && (
          <SupportReviewerWorkspace
            projects={projects}
            currentUsername={currentUser.username || currentUser.name}
            currentUserId={currentUser.id}
            currentUserRole={currentUser.role ?? 'student'}
            onApplySupport={handleApplySupport}
            onReviewDecision={handleReviewDecision}
            onSelectProject={(p) => {
              setSelectedProject(p);
              setCurrentTab('catalog');
            }}
            onOpenCreateProject={() => {
              if (checkVerificationOrPrompt('verify your college PRN to publish a new repository')) {
                setIsCreateOpen(true);
              }
            }}
          />
        )}

        {/* Tab: Admin workspace */}
        {currentTab === 'admin' && canAccessAdmin && (
          <AdminConsole
            currentUserId={currentUser.id}
            currentUserRole={currentUser.role ?? "student"}
            onStatusUpdated={() => {
              showToast('Student verification record updated.');
            }}
          />
        )}
        {currentTab === 'admin' && !canAccessAdmin && (
          <section
            role="alert"
            className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-6 text-sm text-[var(--text-secondary)]"
          >
            <h2 className="font-semibold text-[var(--text-pure)]">Admin access required</h2>
            <p className="mt-1">Your account does not have permission to open this workspace.</p>
          </section>
        )}

        {/* Tab: Student Profile */}
        {currentTab === 'profile' && (
          <ProfileView
            user={currentUser}
            projects={projects}
            onSelectProject={(p) => {
              setSelectedProject(p);
              setCurrentTab('catalog');
            }}
            onToggleGithub={handleToggleGithub}
            onUpdateUser={handleUpdateUser}
            onOpenVerificationModal={() => {
              setVerificationActionReason('');
              setIsVerificationModalOpen(true);
            }}
          />
        )}
      </main>

      {/* Responsive Workspace Footer */}
      <footer className="mt-auto border-t border-[var(--border-subtle)] py-6 text-xs text-[var(--text-tertiary)] bg-[var(--bg-surface)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 font-mono text-[11px]">
            <img 
              src="/icon.webp" 
              alt="BuildLab" 
              width={20}
              height={20}
              loading="lazy"
              decoding="async"
              className="w-5 h-5 rounded-sm object-contain" 
            />
            <span className="text-[var(--text-secondary)] font-medium">BuildLab</span>
            <span className="text-[10px] text-[var(--text-tertiary)] border border-[var(--border-subtle)] px-1 rounded-sm">by I2IT</span>
            <span>•</span>
            <span>College Engineering Network</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 text-[11.5px] text-[var(--text-secondary)] sm:gap-5">
            <button 
              onClick={() => setCurrentTab('catalog')} 
              className="inline-flex min-h-11 items-center px-2 hover:text-[var(--text-pure)] transition-colors cursor-pointer"
            >
              Projects
            </button>
            <button 
              onClick={() => setCurrentTab('collab')} 
              className="inline-flex min-h-11 items-center px-2 hover:text-[var(--text-pure)] transition-colors cursor-pointer"
            >
              Collaborate
            </button>
            <button 
              onClick={() => setCurrentTab('profile')} 
              className="inline-flex min-h-11 items-center px-2 hover:text-[var(--text-pure)] transition-colors cursor-pointer"
            >
              Developer Profile
            </button>
          </div>
        </div>
      </footer>

      {/* Collaboration Pitch Modal */}
      {collabModalProject && (
        <CollaborationModal
          project={collabModalProject}
          currentUser={currentUser}
          initialRole={collabModalRole}
          initialProblemTitle={collabModalProblem}
          onClose={() => {
            setCollabModalProject(null);
            setCollabModalRole(undefined);
            setCollabModalProblem(undefined);
          }}
          onSubmit={handleSubmitCollab}
        />
      )}

      {/* Create Project Modal */}
      {isCreateOpen && (
        <CreateProjectModal
          onClose={() => setIsCreateOpen(false)}
          onCreate={handleCreateProject}
          currentUser={currentUser}
        />
      )}

      {/* Student Campus PRN Verification Modal */}
      {isVerificationModalOpen && (
        <StudentVerificationModal
          isOpen={isVerificationModalOpen}
          onClose={() => setIsVerificationModalOpen(false)}
          currentUser={currentUser}
          actionBlockedReason={verificationActionReason}
          onVerificationSubmitted={(updatedData) => {
            setCurrentUser((prev) => ({ ...prev, ...updatedData }));
            showToast('Campus PRN submitted. Awaiting admin review.');
          }}
        />
      )}

      {/* 1:1 Mentor Consultation Chat Modal */}
      {mentorChatProject && (
        <MentorChatModal
          isOpen={Boolean(mentorChatProject)}
          onClose={() => setMentorChatProject(null)}
          project={mentorChatProject}
          currentUser={currentUser}
          onShowVerificationModal={(reason) => {
            setVerificationActionReason(reason);
            setIsVerificationModalOpen(true);
          }}
        />
      )}

      {/* Community Support Application Modal */}
      {supportModalProject && (
        <SupportApplicationModal
          isOpen={Boolean(supportModalProject)}
          project={supportModalProject}
          onClose={() => setSupportModalProject(null)}
          onSubmitted={handleSupportApplicationSubmitted}
        />
      )}
    </div>
  );
};
  
