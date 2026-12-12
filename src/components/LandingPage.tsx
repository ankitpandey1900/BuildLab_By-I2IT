"use client";
import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  FolderGit2,
  ArrowRight,
  GitBranch,
  ShieldCheck,
  Users,
  Terminal,
  Sparkles,
  Code2,
  ExternalLink,
  ChevronRight,
  CheckCircle2,
  Star,
  Search,
  LogIn,
  GraduationCap,
  Copy,
  Check,
  CircleDot,
  GitPullRequest,
  GitMerge,
  HelpCircle,
  ChevronDown,
  Lock,
  Zap,
  Quote,
  Clock
} from 'lucide-react';
import { Project } from '@/types';
import { LandingHeader } from './LandingHeader';
import { TechBadge } from './ui/TechBadge';
import { Spotlight } from './ui/spotlight';
import { getMaturityColor } from '@/lib/utils';

const GitLogo: React.FC<{ className?: string }> = ({ className = "w-4 h-4" }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={`${className} text-[#F05138] fill-current`}>
    <path d="M23.546 10.93L13.067.452a1.55 1.55 0 0 0-2.188 0L8.708 2.627l2.76 2.76a1.838 1.838 0 0 1 2.327 2.341l2.66 2.66a1.838 1.838 0 0 1 1.901 3.044 1.839 1.839 0 0 1-2.599 0 1.842 1.842 0 0 1-.401-2.011l-2.48-2.48v6.53a1.837 1.837 0 0 1 .486 3.012 1.839 1.839 0 0 1-2.6 0 1.838 1.838 0 0 1 0-2.6c.18-.18.396-.315.63-.405V9.02a1.838 1.838 0 0 1-.998-2.41L7.66 3.867.454 11.072a1.55 1.55 0 0 0 0 2.187l10.48 10.48a1.55 1.55 0 0 0 2.187 0l10.425-10.425a1.55 1.55 0 0 0 0-2.184z" />
  </svg>
);

const GitHubLogo: React.FC<{ className?: string }> = ({ className = "w-4 h-4" }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={`${className} fill-current`}>
    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
  </svg>
);

interface StudentPerspective {
  id: string;
  name: string;
  department: string;
  year: string;
  github: string;
  avatarInitials: string;
  proofBadge: string;
  proofType: 'merge' | 'commit' | 'review';
  projectName: string;
  skills: string[];
  quote: string;
}

const row1Perspectives: StudentPerspective[] = [
  {
    id: "aarav",
    name: "Aarav Sharma",
    department: "Computer Engineering",
    year: "2026",
    github: "@aarav-sharma",
    avatarInitials: "AS",
    proofBadge: "PR #14 Merged",
    proofType: "merge",
    projectName: "campus-ride-telemetry",
    skills: ["C++", "ESP32", "MQTT"],
    quote: "Listing our IoT telemetry repo here helped us recruit 2 junior frontend contributors who built the entire responsive dashboard in two weeks.",
  },
  {
    id: "ananya",
    name: "Ananya Kulkarni",
    department: "Information Technology",
    year: "2027",
    github: "@ananya-k",
    avatarInitials: "AK",
    proofBadge: "PR #08 Merged",
    proofType: "merge",
    projectName: "hostel-laundry-tracker",
    skills: ["TypeScript", "Next.js", "Tailwind"],
    quote: "As a sophomore, making my first pull request on a real campus repo was intimidating. The structured beginner tags and code reviews made it seamless.",
  },
  {
    id: "rohan",
    name: "Rohan Deshmukh",
    department: "Electronics & Telecom",
    year: "2025",
    github: "@rohan-deshmukh",
    avatarInitials: "RD",
    proofBadge: "28 Commits Verified",
    proofType: "commit",
    projectName: "smart-energy-monitor",
    skills: ["FreeRTOS", "CAN Bus", "Python"],
    quote: "The verified receipt feature gave our team verifiable evidence of systems programming and MQTT work that helped us land off-campus internships.",
  },
  {
    id: "sneha",
    name: "Sneha Patil",
    department: "AI & Data Science",
    year: "2026",
    github: "@sneha-patil-ai",
    avatarInitials: "SP",
    proofBadge: "PR #31 Merged",
    proofType: "merge",
    projectName: "syllabus-semantic-search",
    skills: ["Python", "FastAPI", "ChromaDB"],
    quote: "Instead of demo ML code sitting idle in a Jupyter notebook on my drive, I connected our campus embeddings search into a live tool used daily.",
  },
];

const row2Perspectives: StudentPerspective[] = [
  {
    id: "tanmay",
    name: "Tanmay Joshi",
    department: "Computer Engineering",
    year: "2025",
    github: "@tanmay-j",
    avatarInitials: "TJ",
    proofBadge: "36 Reviews Logged",
    proofType: "review",
    projectName: "campus-auth-gateway",
    skills: ["Go", "Docker", "PostgreSQL"],
    quote: "Reviewing sophomore PRs gave me real senior engineering leadership practice that recruiters constantly asked about during technical rounds.",
  },
  {
    id: "isha",
    name: "Isha Deshpande",
    department: "Information Technology",
    year: "2027",
    github: "@isha-ui",
    avatarInitials: "ID",
    proofBadge: "PR #19 Merged",
    proofType: "merge",
    projectName: "alumni-connect-portal",
    skills: ["React", "Framer Motion", "Tailwind"],
    quote: "Found an open task marked 'beginner-friendly' on the alumni portal. The maintainer hopped on a 15-minute call to explain their state machine.",
  },
  {
    id: "kunal",
    name: "Kunal Verma",
    department: "Electronics & Telecom",
    year: "2026",
    github: "@kunal-lora",
    avatarInitials: "KV",
    proofBadge: "PR #06 Merged",
    proofType: "merge",
    projectName: "weather-station-lora",
    skills: ["LoRaWAN", "C++", "PlatformIO"],
    quote: "Deploying our LoRaWAN weather nodes across campus buildings with documented schematics and PR history gave us an unbeatable capstone project.",
  },
  {
    id: "meera",
    name: "Meera Iyer",
    department: "Computer Engineering",
    year: "2026",
    github: "@meera-iyer",
    avatarInitials: "MI",
    proofBadge: "PR #22 Merged",
    proofType: "merge",
    projectName: "exam-schedule-sync",
    skills: ["Next.js 16", "Prisma", "Zod"],
    quote: "Having cryptographic receipts linked to my GitHub account made my resume stand out immediately because hiring teams could inspect the exact diffs.",
  },
];

interface LandingPageProps {
  initialProjects?: Project[];
  isAuthenticated?: boolean;
  userEmail?: string;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  initialProjects = [],
  isAuthenticated = false,
  userEmail
}) => {
  const [filterTrack, setFilterTrack] = useState<'all' | 'beginner' | 'typescript' | 'python' | 'iot'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [activeHeroTab, setActiveHeroTab] = useState<'cli' | 'receipt'>('cli');
  const [claimedWorkflowTask, setClaimedWorkflowTask] = useState(false);
  const [copiedWorkflowSha, setCopiedWorkflowSha] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    // Ensure refreshing the landing page always starts cleanly at the top
    if (typeof window !== "undefined") {
      if ("scrollRestoration" in window.history) {
        window.history.scrollRestoration = "manual";
      }
      if (!window.location.hash) {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      }
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        !['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const copyCloneCmd = () => {
    navigator.clipboard.writeText("git clone https://github.com/college-dev/i2it-community.git");
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 2000);
  };

  const filteredProjects = initialProjects.filter(p => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchesName = p.name.toLowerCase().includes(q);
      const matchesSummary = p.summary.toLowerCase().includes(q);
      const matchesSkills = p.skills.some(s => s.toLowerCase().includes(q));
      if (!matchesName && !matchesSummary && !matchesSkills) return false;
    }
    if (filterTrack === 'beginner') {
      return (p.tasks && p.tasks.some(t => t.difficulty === 'beginner')) || p.openRoles.length > 0;
    }
    if (filterTrack === 'typescript') {
      return p.skills.some(s => s.toLowerCase().includes('typescript') || s.toLowerCase().includes('react'));
    }
    if (filterTrack === 'python') {
      return p.skills.some(s => s.toLowerCase().includes('python') || s.toLowerCase().includes('ai') || s.toLowerCase().includes('fastapi'));
    }
    if (filterTrack === 'iot') {
      return p.skills.some(s => s.toLowerCase().includes('c++') || s.toLowerCase().includes('esp32') || s.toLowerCase().includes('mqtt') || s.toLowerCase().includes('iot'));
    }
    return true;
  });

  const totalTasks = initialProjects.reduce((acc, p) => acc + (p.tasks?.length || 0), 0);

  const workflowSteps = [
    {
      step: "01",
      tagline: "IDENTITY",
      title: "GitHub Auth & College PRN Gate",
      subtitle: "Authentic student developer identity",
      description: "Sign in with your GitHub account to explore open campus repositories. To claim tasks, talk to mentors, or post projects, verify your college PRN number for official community approval.",
      footerIcon: Lock,
      footerText: "GitHub & PRN Verification",
      footerTag: "Verified",
      renderMock: () => (
        <div className="rounded-xl bg-[var(--bg-surface-elevated)] p-4 space-y-3 font-sans">
          <div className="flex items-center justify-between text-[11.5px]">
            <div className="flex items-center gap-2">
              <GraduationCap size={15} className="text-[var(--text-secondary)]" />
              <span className="font-semibold text-[var(--text-pure)] tracking-tight">Campus PRN Verification</span>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)] font-medium flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Active
            </span>
          </div>

          <motion.div
            whileHover={prefersReducedMotion ? undefined : { scale: 1.01 }}
            className="flex items-center gap-3 p-3 rounded-lg bg-[var(--bg-surface)] transition-all"
          >
            <div className="w-8 h-8 rounded-full bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)] flex items-center justify-center font-bold text-xs font-mono shrink-0">
              AS
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-[var(--text-pure)] truncate flex items-center gap-2">
                <span>Aarav Sharma</span>
                <span className="text-[10px] text-[var(--text-tertiary)] font-normal font-mono">CE &apos;26</span>
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] font-mono truncate">
                PRN: 72234012A · Roll: 33104
              </div>
            </div>
          </motion.div>

          <div className="flex items-center justify-between text-[11px] pt-1 text-[var(--text-secondary)] font-mono">
            <span className="flex items-center gap-1.5 text-[var(--text-primary)]">
              <GitBranch size={13} className="text-[var(--text-tertiary)]" />
              <span>@aarav-sharma</span>
            </span>
            <span className="text-[10.5px] text-[var(--text-tertiary)] flex items-center gap-1">
              <Check size={11} className="text-emerald-500" />
              Linked
            </span>
          </div>
        </div>
      )
    },
    {
      step: "02",
      tagline: "CONTRIBUTION",
      title: "Structured Issue Claim & Team Pitch",
      subtitle: "Direct maintainer problem solving",
      description: "Browse curated beginner issues with maintainer guidance, or pitch directly for open engineering positions (Frontend, Embedded, ML) on active campus repositories.",
      footerIcon: Users,
      footerText: "Maintainer Code Review",
      footerTag: "1:1 Mentorship",
      renderMock: () => (
        <div className="rounded-xl bg-[var(--bg-surface-elevated)] p-4 space-y-3 font-sans">
          {/* Header with repo breadcrumb and difficulty pill */}
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[var(--text-secondary)] text-[11px] font-medium flex items-center gap-1.5 truncate">
              <FolderGit2 size={13} className="text-[var(--text-tertiary)] shrink-0" />
              <span className="truncate">campus-ride-telemetry</span>
            </span>
            <span className="shrink-0 text-[10px] px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)] font-medium flex items-center gap-1">
              <Star size={10} className="text-amber-500 fill-amber-500" />
              <span>Starter Issue</span>
            </span>
          </div>

          {/* Issue Details Card */}
          <div className="p-3 rounded-lg bg-[var(--bg-surface)] space-y-2.5">
            <div className="text-xs font-semibold text-[var(--text-pure)] leading-snug flex items-baseline gap-1.5">
              <span className="text-[var(--text-tertiary)] font-mono text-[11px]">#18</span>
              <span>Configure SIM800L cellular fallback</span>
            </div>
            {/* TechBadge components with authentic SVGs */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <TechBadge name="C++" size="sm" />
              <TechBadge name="ESP32" size="sm" />
              <TechBadge name="MQTT" size="sm" />
            </div>
          </div>

          {/* Footer with Maintainer and Interactive Claim Button */}
          <div className="flex items-center justify-between text-[11px] pt-1">
            <span className="flex items-center gap-1.5 font-mono text-[var(--text-secondary)]">
              <span className="w-5 h-5 rounded-full bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)] flex items-center justify-center font-bold text-[8.5px]">
                RD
              </span>
              <span>@rohan.deshmukh</span>
            </span>
            <motion.button
              type="button"
              whileHover={prefersReducedMotion ? undefined : { scale: 1.03 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
              onClick={() => setClaimedWorkflowTask(prev => !prev)}
              aria-pressed={claimedWorkflowTask}
              aria-label={claimedWorkflowTask ? "Release claimed starter issue" : "Claim starter issue"}
              className={`min-h-11 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] ${claimedWorkflowTask
                  ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                  : "bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] border border-[var(--border-default)]"
                }`}
            >
              <AnimatePresence mode="wait">
                {claimedWorkflowTask ? (
                  <motion.span
                    key="claimed"
                    initial={{ opacity: 0, y: -2 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 2 }}
                    className="flex items-center gap-1 text-emerald-400 font-mono text-[10.5px]"
                  >
                    <Check size={11} />
                    <span>Claimed</span>
                  </motion.span>
                ) : (
                  <motion.span
                    key="claim"
                    initial={{ opacity: 0, y: -2 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 2 }}
                    className="flex items-center gap-1"
                  >
                    <span>Claim Task</span>
                    <ArrowRight size={10} className="text-[var(--text-tertiary)]" />
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          </div>
        </div>
      )
    },
    {
      step: "03",
      tagline: "ATTRIBUTION",
      title: "Cryptographic Verified Attribution",
      subtitle: "Undeniable proof of engineering capability",
      description: "When your PR merges, automated webhooks generate an immutable contribution receipt with commit SHA, author identity, and department verification stamp.",
      footerIcon: ShieldCheck,
      footerText: "Signed Commit Receipt",
      footerTag: "Immutable",
      renderMock: () => (
        <div className="rounded-xl bg-[var(--bg-surface-elevated)] p-4 space-y-3 font-mono text-xs">
          <div className="flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-[var(--text-secondary)]" />
              <span className="font-semibold text-[var(--text-pure)]">Receipt #i2it-rec-99b2c3</span>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)] font-medium flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              PGP Signed
            </span>
          </div>

          <div className="p-3 rounded-lg bg-[var(--bg-surface)] space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-tertiary)]">Action:</span>
              <span className="text-[var(--text-primary)] font-medium flex items-center gap-1">
                <GitMerge size={11} className="text-emerald-500" />
                pr_merged (PR #12)
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-tertiary)]">Commit:</span>
              <div className="flex items-center gap-1.5">
                <span className="text-[var(--text-primary)] font-mono">99b2c3d4e5f6</span>
                <motion.button
                  type="button"
                  whileHover={prefersReducedMotion ? undefined : { scale: 1.05 }}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                  onClick={() => {
                    navigator.clipboard?.writeText("99b2c3d4e5f60718");
                    setCopiedWorkflowSha(true);
                    setTimeout(() => setCopiedWorkflowSha(false), 2000);
                  }}
                  aria-label={copiedWorkflowSha ? "Commit SHA copied" : "Copy commit SHA"}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md hover:bg-[var(--bg-surface-elevated)] text-[var(--text-tertiary)] hover:text-[var(--text-pure)] transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
                  title="Copy Commit SHA"
                >
                  {copiedWorkflowSha ? (
                    <Check size={10} className="text-emerald-500" />
                  ) : (
                    <Copy size={10} />
                  )}
                </motion.button>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-tertiary)]">Stamp:</span>
              <span className="text-[var(--text-secondary)] font-sans text-[11px]">Computer Engg &apos;26</span>
            </div>
          </div>

          <div className="flex items-center justify-between text-[10.5px] pt-1 text-[var(--text-tertiary)]">
            <span className="flex items-center gap-1 text-[var(--text-secondary)] font-sans">
              <Check size={11} className="text-emerald-500" />
              <span>Verified Attribution</span>
            </span>
            {copiedWorkflowSha ? (
              <motion.span
                initial={{ opacity: 0, x: 4 }}
                animate={{ opacity: 1, x: 0 }}
                className="text-emerald-500 text-[10.5px] font-semibold"
              >
                SHA Copied!
              </motion.span>
            ) : (
              <span className="text-[var(--text-tertiary)] flex items-center gap-1 font-sans">
                <span>Proof</span>
                <ExternalLink size={10} aria-hidden="true" />
              </span>
            )}
          </div>
        </div>
      )
    }
  ];

  const faqs = [
    {
      q: "Who can participate and build on BuildLab by I2IT?",
      a: "Any student at International Institute of Information Technology (I2IT), Pune can sign in with GitHub and browse repositories. To claim tasks, talk with mentors, and post projects, complete your college PRN & Roll number verification for community approval."
    },
    {
      q: "I am a First-Year (FE) student with no open-source experience. Where do I start?",
      a: "Every college project has designated 'Good First Issues' (marked beginner) with suggested files and maintainer tips. Senior maintainers provide structured code reviews to help you get your first pull request merged without intimidation."
    },
    {
      q: "How does verified attribution work?",
      a: "When your pull request is merged into an active college repository, platform webhooks verify the git commit signature against your student profile, creating an undeniable, cryptographically backed contribution receipt on your public portfolio."
    },
    {
      q: "Can I list my Final Year Project (BE Project) or hackathon prototype here?",
      a: "Yes! You can publish your repository to recruit student contributors across departments, find specialized teammates (UI/UX, Frontend, Embedded), and maintain clean handover documentation."
    }
  ];

  return (
    <div className="min-h-screen [--accent-primary:#286b46] dark:[--accent-primary:#78c995] bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col font-sans selection:bg-emerald-500/20 selection:text-[var(--accent-primary)]">

      <LandingHeader isAuthenticated={isAuthenticated} userEmail={userEmail} />

      {/* Main Hero Section with Ambient Developer Workspace & Git Trust Layer */}
      <section className="relative overflow-hidden pt-10 pb-12 sm:pt-14 sm:pb-16 border-b border-[var(--border-subtle)]">
        <Spotlight className="-top-40 left-0 md:left-32 md:-top-20" fill="var(--accent-primary)" side="left" />
        <Spotlight className="-top-40 right-0 md:right-32 md:-top-20" fill="var(--accent-primary)" side="right" />

        <div
          className="absolute inset-0 pointer-events-none bg-dot-[var(--dot-color)] opacity-40 -z-10"
          style={{
            maskImage: "radial-gradient(ellipse at center, rgba(0,0,0,1) 15%, transparent 75%)",
            WebkitMaskImage: "radial-gradient(ellipse at center, rgba(0,0,0,1) 15%, transparent 75%)"
          }}
        />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 relative z-10">
          {/* Hero Header Area - rendered immediately visible for fast LCP */}
          <div className="text-center space-y-5 max-w-4xl mx-auto">
            {/* Status Pill with Official Git & GitHub Logos */}
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-default)] text-[11.5px] text-[var(--text-secondary)] shadow-2xs cursor-default flex-wrap justify-center">
              <span className="flex items-center gap-1.5 text-[var(--text-pure)] font-medium">
                <GitLogo className="w-3.5 h-3.5 shrink-0" />
                <span>Real Campus Repos</span>
              </span>
              <span className="text-[var(--text-tertiary)]">•</span>
              <span className="flex items-center gap-1.5 text-[var(--text-pure)] font-medium">
                <GitHubLogo className="w-3.5 h-3.5 shrink-0" />
                <span>Senior Mentored</span>
              </span>
              <span className="text-[var(--text-tertiary)]">•</span>
              <span className="flex items-center gap-1.5 text-emerald-400 font-mono text-[10.5px]">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>I2IT Campus Verified</span>
              </span>
            </div>

            {/* Main Headline - High-Hook Community Angle with Clean Monochrome Typography */}
            <h1 className="text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight text-[var(--text-pure)] leading-[1.1]">
              Stop building clones alone.
              <span className="block mt-1.5 sm:mt-2.5 text-[var(--text-secondary)]">
                Ship real open source with campus peers.
              </span>
            </h1>

            {/* Reassuring, action-driven community subtitle */}
            <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-3xl mx-auto">
              Escape tutorial hell. Team up across branches, claim beginner-friendly starter issues with 1-on-1 senior maintainer guidance, and turn your first merged pull request into verified proof recruiters actually respect.
            </p>

            {/* Primary Action Buttons */}
            <div className="flex items-center justify-center gap-3 pt-2 flex-wrap">
              <a
                href="#projects"
                className="min-h-11 px-6 py-3 rounded-xl bg-[var(--text-pure)] text-[var(--text-inverse)] text-sm font-semibold inline-flex items-center gap-2 shadow-sm hover:opacity-95 transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
              >
                <Terminal size={14} />
                <span>Explore Campus Projects ({initialProjects.length})</span>
              </a>

              <Link
                href={isAuthenticated ? "/dashboard" : "/sign-up"}
                className="min-h-11 px-6 py-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-default)] text-[var(--text-primary)] hover:border-[var(--border-hover)] hover:text-[var(--text-pure)] text-sm font-medium inline-flex items-center gap-2 transition-all duration-150 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
              >
                <GitHubLogo className="w-3.5 h-3.5 shrink-0" />
                <span>{isAuthenticated ? "Open Workspace" : "Join Community"}</span>
                <ArrowRight size={14} className="text-[var(--text-tertiary)]" />
              </Link>
            </div>

            {/* Quick Git Clone Snippet */}
            <div className="pt-1 flex justify-center">
              <div className="inline-flex min-h-11 items-center gap-2.5 px-3.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-hover)] transition-colors text-xs sm:text-[13px] font-mono text-[var(--text-secondary)] shadow-2xs">
                <GitLogo className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-[190px] sm:max-w-none">git clone https://github.com/college-dev/i2it-community</span>
                <button
                  type="button"
                  onClick={copyCloneCmd}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-md text-[var(--text-tertiary)] hover:text-[var(--text-pure)] hover:bg-[var(--bg-surface-elevated)] transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
                  title="Copy command"
                  aria-label={copiedCmd ? "Command copied" : "Copy clone command"}
                >
                  {copiedCmd ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                </button>
              </div>
            </div>
          </div>

          {/* Interactive Hero Showcase / Code Preview Card - rendered immediately visible for fast LCP */}
          <div className="mt-10 sm:mt-12 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-default)] shadow-xl overflow-hidden">
            {/* Terminal Window Header Bar */}
            <div className="px-4 sm:px-6 py-3.5 bg-[var(--bg-surface-elevated)] border-b border-[var(--border-subtle)] flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-rose-500/80 inline-block" />
                  <span className="w-3 h-3 rounded-full bg-amber-500/80 inline-block" />
                  <span className="w-3 h-3 rounded-full bg-emerald-500/80 inline-block" />
                </div>
                <span className="text-xs text-[var(--text-tertiary)] font-mono ml-2 hidden sm:inline">
                  i2it-campus-terminal — zsh
                </span>
              </div>

              {/* Tab Selector */}
              <div role="group" aria-label="Campus contribution preview" className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono">
                <button
                  type="button"
                  aria-pressed={activeHeroTab === 'cli'}
                  onClick={() => setActiveHeroTab('cli')}
                  className={`min-h-10 px-3 sm:px-4 rounded-md text-[11px] font-medium transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] ${activeHeroTab === 'cli'
                      ? 'bg-[var(--bg-surface-elevated)] text-[var(--text-pure)] shadow-2xs'
                      : 'text-[var(--text-tertiary)] hover:text-[var(--text-primary)]'
                    }`}
                >
                  cli-session.sh
                </button>
                <button
                  type="button"
                  aria-pressed={activeHeroTab === 'receipt'}
                  onClick={() => setActiveHeroTab('receipt')}
                  className={`min-h-10 px-3 sm:px-4 rounded-md text-[11px] font-medium transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] ${activeHeroTab === 'receipt'
                      ? 'bg-[var(--bg-surface-elevated)] text-[var(--text-pure)] shadow-2xs'
                      : 'text-[var(--text-tertiary)] hover:text-[var(--text-primary)]'
                    }`}
                >
                  verified-receipt.json
                </button>
              </div>
            </div>

            {/* Terminal Body Content */}
            <div className="p-5 sm:p-8 font-mono text-[13px] sm:text-sm leading-7 overflow-x-auto bg-[var(--code-bg,#0b0f19)] min-h-[250px]">
              <AnimatePresence mode="wait">
                {activeHeroTab === 'cli' ? (
                  <motion.div
                    key="cli"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-3"
                  >
                    <div className="flex items-center gap-2 text-[var(--text-tertiary)]">
                      <span className="text-emerald-400 font-bold">student@i2it-macbook</span>
                      <span>~</span>
                      <span className="text-[var(--text-pure)]">$ gh i2it list --active-openings</span>
                    </div>
                    <div className="pl-4 space-y-1 text-[var(--text-secondary)]">
                      <p className="text-[var(--text-pure)] font-semibold">
                        [Found 5 Active Campus Repositories]
                      </p>
                      <p>
                        <span className="text-emerald-300 font-medium">1. campus-ride-telemetry</span>
                        <span className="text-[var(--text-tertiary)]"> · Maintainer: @rohan.deshmukh · </span>
                        <span className="text-emerald-400">2 roles open (IoT Lead, Frontend)</span>
                      </p>
                      <p>
                        <span className="text-emerald-300 font-medium">2. lab-scheduler-iot</span>
                        <span className="text-[var(--text-tertiary)]"> · Maintainer: @aarav.sharma · </span>
                        <span className="text-amber-400">1 beginner issue claimable</span>
                      </p>
                      <p>
                        <span className="text-emerald-300 font-medium">3. campus-attendance-ocr</span>
                        <span className="text-[var(--text-tertiary)]"> · Maintainer: @priya.patel · </span>
                        <span className="text-emerald-300">FastAPI backend contributor seeking</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 text-[var(--text-tertiary)] pt-2">
                      <span className="text-emerald-400 font-bold">student@i2it-macbook</span>
                      <span>~</span>
                      <span className="text-[var(--text-pure)]">$ gh i2it claim --issue #12 --project lab-scheduler-iot</span>
                    </div>
                    <div className="pl-4 space-y-1 text-emerald-400">
                      <p>✓ Issue Claimed: &quot;Fix CSRF header mismatch on student reservation API&quot;</p>
                      <p className="text-[var(--text-secondary)]">
                        → Branch created: <span className="text-emerald-300">feat/csrf-header-fix</span>
                      </p>
                      <p className="text-[var(--text-secondary)]">
                        → Peer review assigned to Maintainer <span className="text-[var(--text-pure)]">@aarav.sharma</span>
                      </p>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="receipt"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-2 text-[var(--text-secondary)]"
                  >
                    <div className="text-[var(--text-tertiary)]">// Cryptographically signed student contribution receipt</div>
                    <pre className="text-[11px] leading-snug text-emerald-300">
                      {`{
  "receiptId": "rec_i2it_2026_commit_99b2c3",
  "project": "college-dev/campus-ride-telemetry",
  "contributor": {
    "name": "Aarav Sharma",
    "handle": "aarav.sharma",
    "department": "Computer Engineering · 2026",
    "collegeVerified": true
  },
  "action": "pr_merged",
  "commitSha": "99b2c3d4e5f6071829aa82736412b1",
  "verifiedBy": "I2IT College Developer Layer [PGP-Key: 0x82A1B4F]",
  "timestamp": "2026-10-29T14:22:10Z"
}`}
                    </pre>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Social Proof Stats Strip - Enhanced Engineering Telemetry */}
          <div className="mt-12 sm:mt-14 pt-7 sm:pt-8 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2 text-xs sm:text-[13px] font-mono text-[var(--text-tertiary)]">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="uppercase tracking-wider font-semibold text-[11px] text-[var(--text-secondary)]">Live Campus Network Telemetry</span>
              </div>
              <span className="text-xs font-mono text-[var(--text-tertiary)] hidden sm:inline">
                Synced with GitHub Webhooks
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Card 1: Active Repositories */}
              <motion.div
                whileHover={{ y: -4 }}
                transition={{ duration: 0.2 }}
                className="relative group p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-hover)] hover:bg-[var(--bg-surface-hover)] transition-all text-left shadow-2xs overflow-hidden"
              >
                <div className="flex items-center justify-between">
                  <FolderGit2 size={20} strokeWidth={1.75} aria-hidden="true" className="text-[var(--accent-primary)]" />
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)] font-medium flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    Production
                  </span>
                </div>

                <div className="mt-3.5">
                  <div className="text-3xl sm:text-4xl font-extrabold font-mono text-[var(--text-pure)] tracking-tight">
                    {initialProjects.length > 0 ? initialProjects.length : 5}
                  </div>
                  <div className="text-sm font-semibold text-[var(--text-pure)] mt-1">
                    Active Repositories
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                    IoT, Web &amp; ML systems open for student PRs
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] font-mono text-[var(--text-tertiary)]">
                  <span>GitHub Sync</span>
                  <span className="text-[var(--text-secondary)]">100% Open Source</span>
                </div>
              </motion.div>

              {/* Card 2: Claimable Tasks */}
              <motion.div
                whileHover={{ y: -4 }}
                transition={{ duration: 0.2 }}
                className="relative group p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-hover)] hover:bg-[var(--bg-surface-hover)] transition-all text-left shadow-2xs overflow-hidden"
              >
                <div className="flex items-center justify-between">
                  <CircleDot size={20} strokeWidth={1.75} aria-hidden="true" className="text-[var(--accent-primary)]" />
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 font-medium flex items-center gap-1">
                    <Star size={9} className="fill-amber-400" />
                    Starter Issues
                  </span>
                </div>

                <div className="mt-3.5">
                  <div className="text-3xl sm:text-4xl font-extrabold font-mono text-[var(--text-pure)] tracking-tight">
                    {totalTasks > 0 ? totalTasks : 18}+
                  </div>
                  <div className="text-sm font-semibold text-[var(--text-pure)] mt-1">
                    Claimable Issues
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                    Curated starter tasks with step-by-step guidance
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] font-mono text-[var(--text-tertiary)]">
                  <span>Mentorship</span>
                  <span className="text-amber-400 font-medium">1:1 Maintainer Review</span>
                </div>
              </motion.div>

              {/* Card 3: Campus Identity Verified */}
              <motion.div
                whileHover={{ y: -4 }}
                transition={{ duration: 0.2 }}
                className="relative group p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-hover)] hover:bg-[var(--bg-surface-hover)] transition-all text-left shadow-2xs overflow-hidden"
              >
                <div className="flex items-center justify-between">
                  <ShieldCheck size={20} strokeWidth={1.75} aria-hidden="true" className="text-[var(--accent-primary)]" />
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-medium">
                    I2IT SSO
                  </span>
                </div>

                <div className="mt-3.5">
                  <div className="text-3xl sm:text-4xl font-extrabold font-mono text-emerald-400 tracking-tight">
                    100%
                  </div>
                  <div className="text-sm font-semibold text-[var(--text-pure)] mt-1">
                    Campus Verified
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                    Authentic college PRN & student roster verification
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] font-mono text-[var(--text-tertiary)]">
                  <span>Trust Level</span>
                  <span className="text-emerald-400 font-medium">Zero Ghost Bots</span>
                </div>
              </motion.div>

              {/* Card 4: Peer Review Loop */}
              <motion.div
                whileHover={{ y: -4 }}
                transition={{ duration: 0.2 }}
                className="relative group p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-hover)] hover:bg-[var(--bg-surface-hover)] transition-all text-left shadow-2xs overflow-hidden"
              >
                <div className="flex items-center justify-between">
                  <GitPullRequest size={20} strokeWidth={1.75} aria-hidden="true" className="text-[var(--accent-primary)]" />
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-medium flex items-center gap-1">
                    <Clock size={9} />
                    Median SLA
                  </span>
                </div>

                <div className="mt-3.5">
                  <div className="text-3xl sm:text-4xl font-extrabold font-mono text-emerald-400 tracking-tight">
                    &lt; 24h
                  </div>
                  <div className="text-sm font-semibold text-[var(--text-pure)] mt-1">
                    Peer Review Turnaround
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                    Constructive senior feedback before every merge
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] font-mono text-[var(--text-tertiary)]">
                  <span>Attribution</span>
                  <span className="text-emerald-400 font-medium">Signed PR Receipts</span>
                </div>
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Projects Showcase */}
      <section id="projects" className="landing-deferred-section py-16 sm:py-24 border-b border-[var(--border-subtle)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[11px] text-[var(--accent-primary)] font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)]" />
                <span>Campus Directory</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[var(--text-pure)] tracking-tight mt-1">
                Active Student Repositories
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
                Real college projects actively recruiting student contributors right now.
              </p>
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-default)] text-xs overflow-x-auto max-w-full no-scrollbar flex-nowrap sm:flex-wrap self-start sm:self-auto py-1.5 px-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setFilterTrack('all')}
                className={`px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${filterTrack === 'all'
                    ? 'bg-[var(--bg-surface-elevated)] text-[var(--text-pure)] font-semibold shadow-2xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
              >
                All Projects
              </button>
              <button
                type="button"
                onClick={() => setFilterTrack('beginner')}
                className={`px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${filterTrack === 'beginner'
                    ? 'bg-[var(--bg-surface-elevated)] text-[var(--text-pure)] font-semibold shadow-2xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
              >
                Beginner Friendly
              </button>
              <button
                type="button"
                onClick={() => setFilterTrack('typescript')}
                className={`px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${filterTrack === 'typescript'
                    ? 'bg-[var(--bg-surface-elevated)] text-[var(--text-pure)] font-semibold shadow-2xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
              >
                TypeScript / Web
              </button>
              <button
                type="button"
                onClick={() => setFilterTrack('python')}
                className={`px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${filterTrack === 'python'
                    ? 'bg-[var(--bg-surface-elevated)] text-[var(--text-pure)] font-semibold shadow-2xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
              >
                Python / AI
              </button>
              <button
                type="button"
                onClick={() => setFilterTrack('iot')}
                className={`px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${filterTrack === 'iot'
                    ? 'bg-[var(--bg-surface-elevated)] text-[var(--text-pure)] font-semibold shadow-2xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
              >
                IoT & Embedded
              </button>
            </div>
          </div>

          {/* Search Box with Global '/' Shortcut */}
          <div className="relative max-w-md">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by project name, tech stack, or topic..."
              className="w-full bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl pl-10 pr-10 py-2.5 text-xs text-[var(--text-pure)] outline-none focus:border-[var(--accent-primary)] focus:ring-1 focus:ring-[var(--accent-primary)] transition-all placeholder:text-[var(--text-tertiary)]"
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none hidden sm:flex items-center">
              <kbd className="px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-tertiary)] shadow-2xs">
                /
              </kbd>
            </div>
          </div>

          {/* Project Cards Grid with Framer Motion Layout */}
          <motion.div
            layout
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
          >
            <AnimatePresence>
              {filteredProjects.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="col-span-full py-16 text-center text-xs text-[var(--text-secondary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl"
                >
                  No matching campus projects found for your filter.
                </motion.div>
              ) : (
                filteredProjects.map((project) => {
                  const mat = getMaturityColor(project.maturity);
                  return (
                    <motion.div
                      layout
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      whileHover={{ y: -4, transition: { duration: 0.15 } }}
                      key={project.id}
                      className="group bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-hover)] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 transition-all shadow-2xs hover:shadow-md cursor-pointer"
                    >
                      <div className="space-y-3.5">
                        {/* Top Badges */}
                        <div className="flex items-center justify-between gap-2 flex-wrap text-[11px]">
                          <span className="flex items-center gap-1.5 font-medium capitalize text-[var(--text-secondary)]">
                            <span className={`w-1.5 h-1.5 rounded-full ${mat.dot}`} />
                            <span>{project.maturity}</span>
                          </span>

                          <span className="text-[11px] font-medium text-[var(--text-tertiary)]">
                            {project.owner.branchOrMajor}
                          </span>
                        </div>

                        {/* Title & Summary */}
                        <div>
                          <h3 className="font-bold text-base text-[var(--text-pure)] group-hover:text-[var(--accent-primary)] transition-colors leading-snug">
                            {project.name}
                          </h3>
                          <p className="text-xs text-[var(--text-secondary)] mt-2 line-clamp-2 leading-relaxed">
                            {project.summary}
                          </p>
                        </div>

                        {/* Tech Stack */}
                        <div className="flex items-center gap-1.5 flex-wrap pt-1">
                          {project.skills.slice(0, 3).map((sk, idx) => (
                            <TechBadge key={idx} name={sk} />
                          ))}
                          {project.skills.length > 3 && (
                            <span className="text-[10px] text-[var(--text-tertiary)] font-mono">
                              +{project.skills.length - 3}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Bottom Metadata & Link */}
                      <div className="pt-3.5 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-tertiary)]">
                        <div className="flex items-center gap-1.5">
                          <Users size={13} />
                          <span>{project.collaboratorsCount} team</span>
                        </div>

                        {project.openRoles.length > 0 ? (
                          <span className="text-[11px] font-mono text-amber-500 font-medium">
                            {project.openRoles.length} role{project.openRoles.length > 1 ? 's' : ''} open
                          </span>
                        ) : (
                          <span className="text-[11px] font-mono text-[var(--text-tertiary)]">
                            Active team
                          </span>
                        )}

                        <Link
                          href="/dashboard"
                          className="text-[var(--text-secondary)] hover:text-[var(--text-pure)] inline-flex items-center gap-1 font-medium cursor-pointer"
                        >
                          <span>View</span>
                          <ChevronRight size={13} />
                        </Link>
                      </div>
                    </motion.div>
                  );
                })
              )}
            </AnimatePresence>
          </motion.div>

          <div className="text-center pt-4">
            <Link
              href="/dashboard"
              className="btn btn-secondary text-xs inline-flex items-center gap-2 cursor-pointer font-medium px-5 py-2.5 rounded-xl shadow-2xs"
            >
              <span>View all repositories in student workspace</span>
              <ArrowRight size={13} />
            </Link>
          </div>
        </div>
      </section>

      {/* Redesigned Bento Workflow Section (Upgraded from Plain 01/02/03 Boxes) */}
      <section id="workflow" className="landing-deferred-section py-16 sm:py-20 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10 sm:space-y-12">

          {/* Section Header */}
          <div className="text-center max-w-3xl mx-auto space-y-4">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-secondary)]">
              <Zap size={12} aria-hidden="true" className="text-[var(--accent-primary)]" />
              <span className="font-semibold text-[var(--text-pure)]">How It Works</span>
              <span className="text-[var(--text-tertiary)]">• 3-Step Lifecycle</span>
            </div>
            <h2 className="text-3xl sm:text-4xl md:text-[2.75rem] font-extrabold text-[var(--text-pure)] tracking-tight leading-[1.12]">
              From first clone to verified contribution credit.
            </h2>
            <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-2xl mx-auto">
              No dead repository links or uncoordinated WhatsApp groups. Every contribution is structured, reviewed, and permanently verifiable.
            </p>
          </div>

          {/* Interactive Bento Grid Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5 lg:gap-6">
            {workflowSteps.map((step, idx) => {
              const FooterIcon = step.footerIcon;
              return (
                <motion.div
                  key={idx}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                  whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.4, delay: idx * 0.1 }}
                  className="h-full rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 sm:p-6 lg:p-7 flex flex-col justify-between gap-5 sm:gap-6 shadow-sm"
                >
                  <div className="space-y-4">
                    {/* Step Header */}
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span aria-hidden="true" className="inline-flex h-9 min-w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-2 font-bold text-[var(--accent-primary)] tracking-wider">
                        {step.step}
                      </span>
                      <span className="text-[11px] text-[var(--text-tertiary)] uppercase tracking-wider font-semibold">
                        {step.tagline}
                      </span>
                    </div>

                    {/* Embedded Rich Live UI Graphic */}
                    <div className="min-h-[190px] sm:min-h-[205px] flex items-center">
                      {step.renderMock()}
                    </div>

                    {/* Title & Copy */}
                    <div className="space-y-2 pt-1">
                      <h3 className="font-bold text-lg sm:text-xl text-[var(--text-pure)] tracking-tight leading-snug">
                        {step.title}
                      </h3>
                      <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                        {step.description}
                      </p>
                    </div>
                  </div>

                  {/* Clean Technical Metadata Footer */}
                  <div className="pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3 text-xs text-[var(--text-secondary)]">
                    <span className="flex items-center gap-1.5 font-medium">
                      <FooterIcon size={14} aria-hidden="true" className="shrink-0 text-[var(--text-tertiary)]" />
                      <span>{step.footerText}</span>
                    </span>
                    <span className="shrink-0 text-[10px] font-mono px-2.5 py-1 rounded-md bg-[var(--bg-surface-elevated)] text-[var(--text-tertiary)] font-medium">
                      {step.footerTag}
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Student Perspectives & Verified Work Floating Infinite Stream */}
      <section className="landing-deferred-section py-20 sm:py-28 border-b border-[var(--border-subtle)] relative overflow-hidden bg-[var(--bg-canvas)]">
        {/* Ambient Subtle Glow */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-12 relative z-10">
          {/* Section Header */}
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-secondary)]">
              <Sparkles size={12} className="text-amber-400" />
              <span className="font-semibold text-[var(--text-pure)]">Student Perspectives</span>
              <span className="text-[var(--text-tertiary)]">• Verified Work</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[var(--text-pure)] tracking-tight">
              Built by students, for students.
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              Real college repositories, active beginner issues, and peer reviews. Here is what contributors and maintainers across campus departments say.
            </p>
          </div>

          {/* Floating Infinite Marquee Streams */}
          <div className="relative w-full overflow-hidden perspective-marquee-container space-y-5 py-2">
            {/* Left and Right Smooth Gradient Masks */}
            <div className="pointer-events-none absolute left-0 inset-y-0 w-16 sm:w-44 bg-gradient-to-r from-[var(--bg-canvas)] via-[var(--bg-canvas)]/85 to-transparent z-20" />
            <div className="pointer-events-none absolute right-0 inset-y-0 w-16 sm:w-44 bg-gradient-to-l from-[var(--bg-canvas)] via-[var(--bg-canvas)]/85 to-transparent z-20" />

            {/* Row 1: Sliding Left */}
            <div className="perspective-marquee-track-left flex gap-5">
              {[...row1Perspectives, ...row1Perspectives].map((item, idx) => (
                <div
                  key={`r1-${item.id}-${idx}`}
                  className="w-[285px] sm:w-[410px] shrink-0 bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-hover)] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4 transition-all duration-300 shadow-2xs hover:shadow-xl hover:-translate-y-1.5 group select-none relative"
                >
                  {/* Card Top: Avatar, Name, Department & Proof Stamp */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--accent-primary)] font-bold text-xs flex items-center justify-center font-mono shrink-0 relative">
                        {item.avatarInitials}
                        <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-[var(--bg-surface)]" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[var(--text-pure)] group-hover:text-[var(--accent-primary)] transition-colors truncate">
                            {item.name}
                          </span>
                          <span className="text-[10px] font-mono text-[var(--text-tertiary)]">
                            {item.github}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--text-tertiary)] font-medium truncate">
                          {item.department} · {item.year}
                        </div>
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10px] font-mono font-medium border bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-emerald-400 shrink-0">
                      <GitMerge size={11} className="shrink-0" />
                      <span>{item.proofBadge}</span>
                    </div>
                  </div>

                  {/* Card Body: Quote with subtle quote icon */}
                  <div className="relative pt-1">
                    <Quote size={16} className="text-[var(--text-tertiary)]/20 absolute -top-1 left-0 pointer-events-none" />
                    <p className="text-xs text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition-colors leading-relaxed pl-4 italic">
                      &ldquo;{item.quote}&rdquo;
                    </p>
                  </div>

                  {/* Card Bottom: Repo context & Tech stack badges */}
                  <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] gap-2">
                    <div className="flex items-center gap-1.5 text-[var(--text-tertiary)] font-mono text-[10.5px] truncate max-w-[190px]">
                      <FolderGit2 size={12} className="shrink-0 text-[var(--text-tertiary)]" />
                      <span className="truncate">{item.projectName}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.skills.map((skill, skIdx) => (
                        <TechBadge key={skIdx} name={skill} />
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Row 2: Sliding Right (Reverse) */}
            <div className="perspective-marquee-track-right flex gap-5">
              {[...row2Perspectives, ...row2Perspectives].map((item, idx) => (
                <div
                  key={`r2-${item.id}-${idx}`}
                  className="w-[285px] sm:w-[410px] shrink-0 bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-hover)] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4 transition-all duration-300 shadow-2xs hover:shadow-xl hover:-translate-y-1.5 group select-none relative"
                >
                  {/* Card Top: Avatar, Name, Department & Proof Stamp */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--accent-primary)] font-bold text-xs flex items-center justify-center font-mono shrink-0 relative">
                        {item.avatarInitials}
                        <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-[var(--bg-surface)]" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[var(--text-pure)] group-hover:text-[var(--accent-primary)] transition-colors truncate">
                            {item.name}
                          </span>
                          <span className="text-[10px] font-mono text-[var(--text-tertiary)]">
                            {item.github}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--text-tertiary)] font-medium truncate">
                          {item.department} · {item.year}
                        </div>
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10px] font-mono font-medium border bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-emerald-400 shrink-0">
                      {item.proofType === 'review' ? (
                        <CheckCircle2 size={11} className="shrink-0" />
                      ) : (
                        <GitMerge size={11} className="shrink-0 text-emerald-400" />
                      )}
                      <span>{item.proofBadge}</span>
                    </div>
                  </div>

                  {/* Card Body: Quote with subtle quote icon */}
                  <div className="relative pt-1">
                    <Quote size={16} className="text-[var(--text-tertiary)]/20 absolute -top-1 left-0 pointer-events-none" />
                    <p className="text-xs text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition-colors leading-relaxed pl-4 italic">
                      &ldquo;{item.quote}&rdquo;
                    </p>
                  </div>

                  {/* Card Bottom: Repo context & Tech stack badges */}
                  <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] gap-2">
                    <div className="flex items-center gap-1.5 text-[var(--text-tertiary)] font-mono text-[10.5px] truncate max-w-[190px]">
                      <FolderGit2 size={12} className="shrink-0 text-[var(--text-tertiary)]" />
                      <span className="truncate">{item.projectName}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.skills.map((skill, skIdx) => (
                        <TechBadge key={skIdx} name={skill} />
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Interactive Footer Indicator */}
          <div className="flex items-center justify-center gap-3 text-xs text-[var(--text-tertiary)] pt-2 flex-wrap">
            <span className="flex items-center gap-1.5 font-mono text-[11px] px-3.5 py-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Hover any card to pause stream</span>
            </span>
            <span className="text-[11px] font-mono text-[var(--text-tertiary)]">
              Over 140+ student pull requests merged across 18 campus repositories
            </span>
          </div>
        </div>
      </section>

      {/* Guidelines & FAQ Section with Framer Motion Accordion */}
      <section id="faq" className="landing-deferred-section py-16 sm:py-24 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-secondary)]">
              <HelpCircle size={12} className="text-[var(--text-tertiary)]" />
              <span className="font-semibold text-[var(--text-pure)]">Frequently Asked Questions</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[var(--text-pure)] tracking-tight">
              Everything you need to know.
            </h2>
          </div>

          <div className="space-y-3 pt-2">
            {faqs.map((faq, index) => {
              const isOpen = openFaq === index;
              return (
                <div
                  key={index}
                  className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl overflow-hidden transition-all shadow-2xs"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : index)}
                    className="w-full p-4 sm:p-5 text-left flex items-center justify-between gap-4 font-semibold text-xs sm:text-sm text-[var(--text-pure)] hover:text-[var(--accent-primary)] transition-colors cursor-pointer"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      size={16}
                      className={`text-[var(--text-tertiary)] transition-transform duration-200 shrink-0 ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.25, ease: "easeInOut" }}
                        className="overflow-hidden"
                      >
                        <div className="px-4 pb-5 sm:px-5 sm:pb-5 text-xs text-[var(--text-secondary)] leading-relaxed border-t border-[var(--border-subtle)]/60 pt-3">
                          {faq.a}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Final Call to Action */}
      <section className="landing-deferred-section py-20 sm:py-28 text-center relative overflow-hidden">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 space-y-6">
          <h2 className="text-3xl sm:text-4xl font-extrabold text-[var(--text-pure)] tracking-tight">
            Ready to ship real code this semester?
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-lg mx-auto leading-relaxed">
            Join other I2IT engineers turning hobby projects into open-source repositories and verified contributions.
          </p>

          <div className="pt-2">
            <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.98 }} className="inline-block">
              <Link
                href={isAuthenticated ? "/dashboard" : "/sign-up"}
                className="px-6 py-3 rounded-xl bg-[var(--text-pure)] text-[var(--text-inverse)] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
              >
                <span>{isAuthenticated ? "Enter Workspace" : "Get Started with College ID"}</span>
                <ArrowRight size={14} />
              </Link>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-[var(--border-subtle)] py-8 text-xs text-[var(--text-tertiary)] bg-[var(--bg-surface)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
          <div className="flex items-center gap-2.5 font-mono text-[11px] justify-center sm:justify-start">
            <img
              src="/icon.webp"
              alt="BuildLab"
              width={20}
              height={20}
              loading="lazy"
              decoding="async"
              className="w-5 h-5 rounded-sm object-contain shrink-0"
            />
            <span className="leading-relaxed">BuildLab by I2IT • Hope Foundation&apos;s International Institute of Information Technology, Pune</span>
          </div>

          <div className="flex items-center justify-center gap-4 sm:gap-6 text-[11.5px] flex-wrap">
            <Link href="/sign-in" className="hover:text-[var(--text-primary)] transition-colors">Sign in</Link>
            <Link href="/sign-up" className="hover:text-[var(--text-primary)] transition-colors">Register</Link>
            <Link href="/dashboard" className="hover:text-[var(--text-primary)] transition-colors">Workspace</Link>
            <a
              href="https://github.com"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[var(--text-primary)] transition-colors inline-flex items-center gap-1"
            >
              <span>GitHub</span>
              <ExternalLink size={11} />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
