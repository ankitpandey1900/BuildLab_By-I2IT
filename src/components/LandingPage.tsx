"use client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  ExternalLink,
  FolderGit2,
  Lock,
  Search,
  ShieldCheck,
  Terminal,
  Users,
} from "lucide-react";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Collapsible, CollapsibleGroup } from "@astryxdesign/core/Collapsible";
import { Divider } from "@astryxdesign/core/Divider";
import { Grid } from "@astryxdesign/core/Grid";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { StatusDot } from "@astryxdesign/core/StatusDot";
import { Heading, Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Theme } from "@astryxdesign/core/theme";
import { themes } from "@/astryx-themes";
import { useDocumentTheme } from "@/hooks/useDocumentThemeMode";
import type { CampusActivitySnapshot, CampusHeatmapCell } from "@/lib/campus-activity";
import { Project } from "@/types";
import { LandingHeader } from "./LandingHeader";
import { CampusShipBoard } from "./landing/CampusShipBoard";
import { CampusTelemetryStrip } from "./landing/CampusTelemetryStrip";
import { CampusWorkbenchPreview } from "./landing/CampusWorkbenchPreview";
import {
  IssueTicketArtifact,
  ReceiptSlipArtifact,
  StudentIdArtifact,
} from "./landing/WorkflowArtifacts";
import { TechBadge } from "./ui/TechBadge";
import { Spotlight } from "./ui/spotlight";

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
  proofBadge: string;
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
    proofBadge: "PR #14 merged",
    projectName: "campus-ride-telemetry",
    skills: ["C++", "ESP32", "MQTT"],
    quote:
      "Listing our IoT telemetry repo here helped us recruit 2 junior frontend contributors who built the responsive dashboard in two weeks.",
  },
  {
    id: "ananya",
    name: "Ananya Kulkarni",
    department: "Information Technology",
    year: "2027",
    github: "@ananya-k",
    proofBadge: "PR #08 merged",
    projectName: "hostel-laundry-tracker",
    skills: ["TypeScript", "Next.js", "Tailwind"],
    quote:
      "Making my first pull request on a campus repo felt approachable because beginner issues included suggested files and reviewer notes.",
  },
  {
    id: "rohan",
    name: "Rohan Deshmukh",
    department: "Electronics & Telecom",
    year: "2025",
    github: "@rohan-deshmukh",
    proofBadge: "28 commits verified",
    projectName: "smart-energy-monitor",
    skills: ["FreeRTOS", "CAN Bus", "Python"],
    quote:
      "The commit attribution log gave our team documented evidence of systems programming and MQTT work during internship interviews.",
  },
  {
    id: "sneha",
    name: "Sneha Patil",
    department: "AI & Data Science",
    year: "2026",
    github: "@sneha-patil-ai",
    proofBadge: "PR #31 merged",
    projectName: "syllabus-semantic-search",
    skills: ["Python", "FastAPI", "ChromaDB"],
    quote:
      "Instead of keeping ML experiments in notebooks on my laptop, I connected our campus search index into a tool students use daily.",
  },
];

const row2Perspectives: StudentPerspective[] = [
  {
    id: "tanmay",
    name: "Tanmay Joshi",
    department: "Computer Engineering",
    year: "2025",
    github: "@tanmay-j",
    proofBadge: "36 reviews logged",
    projectName: "campus-auth-gateway",
    skills: ["Go", "Docker", "PostgreSQL"],
    quote:
      "Reviewing sophomore pull requests gave me practical code review experience that technical interviewers asked about directly.",
  },
  {
    id: "isha",
    name: "Isha Deshpande",
    department: "Information Technology",
    year: "2027",
    github: "@isha-ui",
    proofBadge: "PR #19 merged",
    projectName: "alumni-connect-portal",
    skills: ["React", "Framer Motion", "Tailwind"],
    quote:
      "Picked up a starter task on the alumni portal and walked through state transitions with the project maintainer before opening my PR.",
  },
  {
    id: "kunal",
    name: "Kunal Verma",
    department: "Electronics & Telecom",
    year: "2026",
    github: "@kunal-lora",
    proofBadge: "PR #06 merged",
    projectName: "weather-station-lora",
    skills: ["LoRaWAN", "C++", "PlatformIO"],
    quote:
      "Deploying our LoRaWAN weather nodes across campus buildings with documented schematics and PR history gave us a solid capstone record.",
  },
  {
    id: "meera",
    name: "Meera Iyer",
    department: "Computer Engineering",
    year: "2026",
    github: "@meera-iyer",
    proofBadge: "PR #22 merged",
    projectName: "exam-schedule-sync",
    skills: ["Next.js 16", "Prisma", "Zod"],
    quote:
      "Linking merged receipts directly to my GitHub profile let reviewers inspect the exact commits and code reviews behind every project.",
  },
];

const faqs = [
  {
    q: "Who can participate and build on BuildLab by I2IT?",
    a: "Any student at International Institute of Information Technology (I2IT), Pune can sign in with GitHub and browse repositories. To claim tasks, talk with mentors, or publish projects, verify your college PRN and roll number.",
  },
  {
    q: "I am a First-Year (FE) student with no open-source experience. Where do I start?",
    a: "Each college repository highlights starter issues marked beginner alongside suggested files and maintainer notes so you can submit your first pull request with direct feedback.",
  },
  {
    q: "How does verified attribution work?",
    a: "When your pull request merges into an active campus repository, platform webhooks record the commit SHA against your verified student profile as an auditable contribution receipt.",
  },
  {
    q: "Can I list my Final Year Project (BE Project) or hackathon prototype here?",
    a: "Yes. You can publish your repository to recruit contributors across branches, fill open engineering roles, and maintain handover notes.",
  },
];

const FALLBACK_HEATMAP_WEEKS: CampusHeatmapCell[][] = Array.from({ length: 14 }, (_, weekIndex) =>
  Array.from({ length: 4 }, (_, bucketIndex) => ({
    weekIndex,
    bucketIndex,
    label: "Recent activity",
    count: 0,
    level: 0 as const,
  }))
);

interface LandingPageProps {
  initialProjects?: Project[];
  initialActivity?: CampusActivitySnapshot;
  isAuthenticated?: boolean;
  userEmail?: string;
}

const ENTRANCE_EASE = [0.22, 1, 0.36, 1] as const;

export const LandingPage: React.FC<LandingPageProps> = ({
  initialProjects = [],
  initialActivity,
  isAuthenticated = false,
  userEmail,
}) => {
  const [filterTrack, setFilterTrack] = useState<"all" | "beginner" | "typescript" | "python" | "iot">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [perspectiveDept, setPerspectiveDept] = useState<"all" | "ce" | "it" | "entc">("all");
  const [activeHeroTab, setActiveHeroTab] = useState<"cli" | "receipt">("cli");
  const [liveProjects, setLiveProjects] = useState<Project[]>(
    initialActivity?.projects ?? initialProjects
  );
  const [activity, setActivity] = useState<CampusActivitySnapshot | undefined>(initialActivity);
  const [selectedRepoIndex, setSelectedRepoIndex] = useState(0);
  const [isSyncingLive, setIsSyncingLive] = useState(false);
  const [claimedWorkflowTask, setClaimedWorkflowTask] = useState(false);
  const [copiedWorkflowSha, setCopiedWorkflowSha] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const pollAbortRef = useRef<AbortController | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const { mode: themeMode, variant: themeVariant, themeSlug } = useDocumentTheme();
  const isEyeProtect = themeVariant === "eye-protect";

  const refreshCampusActivity = useCallback(async (forceRefresh = false) => {
    pollAbortRef.current?.abort();
    const controller = new AbortController();
    pollAbortRef.current = controller;

    setIsSyncingLive(true);
    try {
      const endpoint = forceRefresh
        ? "/api/campus-activity?refresh=1"
        : "/api/campus-activity";
      const response = await fetch(endpoint, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) return;
      const next = (await response.json()) as CampusActivitySnapshot;
      if (Array.isArray(next.projects)) {
        setLiveProjects(next.projects);
        setSelectedRepoIndex((prev) =>
          next.projects.length > 0 ? Math.min(prev, next.projects.length - 1) : 0
        );
      }
      setActivity(next);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      // Keep last known SSR snapshot if network polling is interrupted
    } finally {
      if (pollAbortRef.current === controller) {
        setIsSyncingLive(false);
      }
    }
  }, []);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshCampusActivity();
      }
    }, 25000);

    return () => {
      window.clearInterval(intervalId);
      pollAbortRef.current?.abort();
    };
  }, [refreshCampusActivity]);

  const handleSelectCallout = (tab: "cli" | "receipt") => {
    setActiveHeroTab(tab);
    if (typeof document !== "undefined") {
      document.getElementById("workbench")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  const handlePreviewProject = (projectId: string) => {
    const idx = liveProjects.findIndex((p) => p.id === projectId);
    if (idx >= 0) {
      setSelectedRepoIndex(idx);
    }
    if (typeof document !== "undefined") {
      document.getElementById("shipboard")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  useEffect(() => {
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
        e.key === "/" &&
        !["INPUT", "TEXTAREA"].includes((e.target as HTMLElement)?.tagName)
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "Escape" && document.activeElement === searchInputRef.current) {
        if (searchQuery) {
          setSearchQuery("");
        } else {
          searchInputRef.current?.blur();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [searchQuery]);

  const filteredProjects = liveProjects.filter((p) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchesName = p.name.toLowerCase().includes(q);
      const matchesSummary = p.summary.toLowerCase().includes(q);
      const matchesSkills = p.skills.some((s) => s.toLowerCase().includes(q));
      if (!matchesName && !matchesSummary && !matchesSkills) return false;
    }
    if (filterTrack === "beginner") {
      return (p.tasks && p.tasks.some((t) => t.difficulty === "beginner")) || p.openRoles.length > 0;
    }
    if (filterTrack === "typescript") {
      return p.skills.some((s) => s.toLowerCase().includes("typescript") || s.toLowerCase().includes("react"));
    }
    if (filterTrack === "python") {
      return p.skills.some((s) => s.toLowerCase().includes("python") || s.toLowerCase().includes("ai") || s.toLowerCase().includes("fastapi"));
    }
    if (filterTrack === "iot") {
      return p.skills.some((s) => s.toLowerCase().includes("c++") || s.toLowerCase().includes("esp32") || s.toLowerCase().includes("mqtt") || s.toLowerCase().includes("iot"));
    }
    return true;
  });

  const repoCount = activity?.stats.repoCount ?? liveProjects.length;
  const taskCount =
    activity?.stats.taskCount ??
    liveProjects.reduce((acc, p) => acc + (p.tasks?.length || 0), 0);
  const openRoleCount =
    activity?.stats.openRoleCount ??
    liveProjects.reduce((acc, p) => acc + (p.openRoles?.length || 0), 0);
  const contributorCount =
    activity?.stats.contributorCount ??
    liveProjects.reduce((acc, p) => acc + Math.max(1, p.collaboratorsCount || 1), 0);

  const selectedProject =
    liveProjects[Math.min(selectedRepoIndex, Math.max(0, liveProjects.length - 1))] ?? null;
  const recentEvents = activity?.recentEvents ?? [];
  const selectedReceipt =
    recentEvents.find((ev) => selectedProject && ev.projectId === selectedProject.id) ||
    recentEvents.find(
      (ev) =>
        selectedProject && ev.repo.toLowerCase().includes(selectedProject.slug.toLowerCase())
    ) ||
    recentEvents[0] ||
    null;

  const workflowSteps = [
    {
      stepNumber: "1",
      stage: "Identity",
      title: "GitHub auth and college PRN gate",
      description:
        "Sign in with GitHub to browse open repositories. Verify your I2IT PRN to claim tasks, message mentors, and publish projects.",
      footerIcon: Lock,
      footerText: "PRN and roll verification",
      renderArtifact: () => <StudentIdArtifact />,
    },
    {
      stepNumber: "2",
      stage: "Contribution",
      title: "Structured issue claim and pitch",
      description:
        "Pick starter tasks with file hints from maintainers, or apply for open roles across web, embedded, and ML teams.",
      footerIcon: Users,
      footerText: "Maintainer code review",
      renderArtifact: () => (
        <IssueTicketArtifact
          claimed={claimedWorkflowTask}
          onToggle={() => setClaimedWorkflowTask((prev) => !prev)}
        />
      ),
    },
    {
      stepNumber: "3",
      stage: "Attribution",
      title: "Signed commit receipt",
      description:
        "When your PR merges, GitHub webhooks log a verifiable receipt linking the commit SHA, reviewer, and department stamp.",
      footerIcon: ShieldCheck,
      footerText: "Signed merge record",
      renderArtifact: () => (
        <ReceiptSlipArtifact
          copiedSha={copiedWorkflowSha}
          onCopySha={() => {
            navigator.clipboard?.writeText("99b2c3d4e5f60718");
            setCopiedWorkflowSha(true);
            setTimeout(() => setCopiedWorkflowSha(false), 2000);
          }}
        />
      ),
    },
  ];

  const allPerspectives = [...row1Perspectives, ...row2Perspectives];
  const visiblePerspectives =
    perspectiveDept === "all"
      ? allPerspectives.slice(0, 6)
      : perspectiveDept === "ce"
      ? allPerspectives.filter((p) => p.department === "Computer Engineering")
      : perspectiveDept === "it"
      ? allPerspectives.filter((p) => p.department === "Information Technology")
      : allPerspectives.filter(
          (p) =>
            p.department === "Electronics & Telecom" ||
            p.department === "AI & Data Science"
        );

  const renderPerspectiveCard = (item: StudentPerspective, key: string) => (
    <Card
      key={key}
      padding={5}
      className="w-full h-full transition-colors duration-150 hover:border-[var(--border-hover)]"
    >
      <VStack gap={4} height="100%" vAlign="between">
        <HStack hAlign="between" vAlign="start" gap={3}>
          <HStack gap={3} vAlign="center" className="min-w-0">
            <Avatar name={item.name} size="sm" tooltip={false} />
            <VStack gap={0.5} className="min-w-0">
              <HStack gap={2} vAlign="center" wrap="wrap">
                <Text size="sm" weight="medium">{item.name}</Text>
                <Text type="code" size="xsm" color="secondary">{item.github}</Text>
              </HStack>
              <Text type="supporting" color="secondary">
                {item.department} · {item.year}
              </Text>
            </VStack>
          </HStack>

          <Text type="code" size="xsm" color="accent" className="shrink-0">
            {item.proofBadge}
          </Text>
        </HStack>

        <Text type="body" color="secondary">
          {item.quote}
        </Text>

        <VStack gap={3}>
          <Divider variant="subtle" />
          <HStack hAlign="between" vAlign="center" gap={2}>
            <HStack gap={1.5} vAlign="center" className="min-w-0">
              <FolderGit2 size={16} strokeWidth={1.5} className="text-[var(--text-tertiary)] shrink-0" aria-hidden="true" />
              <Text type="code" size="xsm" color="secondary" maxLines={1}>
                {item.projectName}
              </Text>
            </HStack>
            <HStack gap={1} className="shrink-0">
              {item.skills.map((skill, skIdx) => (
                <TechBadge key={skIdx} name={skill} />
              ))}
            </HStack>
          </HStack>
        </VStack>
      </VStack>
    </Card>
  );

  return (
    <Theme theme={themes[themeSlug]} mode={themeMode}>
      <div
        className={`min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col font-sans ${
          isEyeProtect
            ? "[--accent-primary:#c49552] selection:bg-amber-500/15 selection:text-[var(--text-pure)]"
            : "[--accent-primary:#9a4620] dark:[--accent-primary:#c97e54] selection:bg-stone-500/20 selection:text-[var(--text-pure)]"
        }`}
      >
        <LandingHeader isAuthenticated={isAuthenticated} userEmail={userEmail} />

        {/* Asymmetric Editorial Hero + Interactive Git Ship Board + Split Workbench */}
        <section className="relative overflow-hidden pt-[clamp(1.75rem,3.5vh,3.25rem)] pb-[clamp(2.5rem,5vh,4.25rem)] border-b border-[var(--border-subtle)]">
          <Spotlight className="-top-36 right-0 md:right-12 md:-top-24" fill="#94a3b8" side="right" />

          <div
            className="absolute inset-0 pointer-events-none bg-dot-[var(--dot-color)] opacity-35 -z-10"
            style={{
              maskImage: "radial-gradient(ellipse at center, rgba(0,0,0,1) 15%, transparent 75%)",
              WebkitMaskImage: "radial-gradient(ellipse at center, rgba(0,0,0,1) 15%, transparent 75%)",
            }}
          />

          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
            {/* Asymmetric Split: Headline & Actions Left · Interactive Ship Board Right */}
            <div className="grid grid-cols-1 lg:grid-cols-[1.08fr_0.92fr] gap-7 lg:gap-10 items-center">
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: ENTRANCE_EASE }}
                className="min-w-0"
              >
                <VStack gap={4} hAlign="start">
                  <HStack gap={2} vAlign="center" wrap="wrap">
                    <StatusDot variant={isEyeProtect ? "warning" : "success"} label="I2IT campus repositories" />
                    <Text type="code" size="xsm" color="secondary">
                      I2IT campus repositories · Senior peer review
                    </Text>
                  </HStack>

                  <Heading
                    level={1}
                    justify="start"
                    weight="medium"
                    className="font-display text-[clamp(2.1rem,1.4rem+2.35vw,3.45rem)] tracking-[-0.03em] leading-[1.06] text-[var(--text-pure)]"
                  >
                    Stop building clones alone
                    <span className="block mt-1.5 text-[var(--text-secondary)]">
                      Ship real open source with peers
                    </span>
                  </Heading>

                  <Text type="large" color="secondary" justify="start" className="max-w-[54ch]">
                    Team up across I2IT departments, claim starter issues with senior maintainer feedback, and build signed commit history recruiters can verify.
                  </Text>

                  <HStack gap={3} wrap="wrap" paddingBlockStart={1}>
                    <Button
                      variant="primary"
                      size="lg"
                      href="#projects"
                      label={`Explore projects (${repoCount})`}
                      icon={<Terminal size={16} strokeWidth={1.5} aria-hidden="true" />}
                    />
                    <Button
                      as={Link}
                      variant="secondary"
                      size="lg"
                      href={isAuthenticated ? "/dashboard" : "/sign-up"}
                      label={isAuthenticated ? "Open workspace" : "Join community"}
                      icon={<GitHubLogo className="w-4 h-4" />}
                    />
                  </HStack>
                </VStack>
              </motion.div>

              <motion.div
                id="shipboard"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.08, ease: ENTRANCE_EASE }}
                className="flex justify-center min-w-0 scroll-mt-24"
              >
                <CampusShipBoard
                  variant={themeVariant}
                  activeTab={activeHeroTab}
                  onSelectCallout={handleSelectCallout}
                  projects={liveProjects}
                  selectedRepoIndex={selectedRepoIndex}
                  onSelectRepoIndex={setSelectedRepoIndex}
                  heatmapWeeks={activity?.heatmapWeeks ?? FALLBACK_HEATMAP_WEEKS}
                  recentEvents={recentEvents}
                  verifiedCount={activity?.stats.verifiedCount ?? 0}
                  totalEventsCount={activity?.stats.totalEventsCount ?? 0}
                  isSyncing={isSyncingLive}
                  syncedAt={activity?.syncedAt}
                  onRefresh={() => void refreshCampusActivity(true)}
                />
              </motion.div>
            </div>

            {/* Section 1: Split Campus Terminal & PR Inspector */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.12, ease: ENTRANCE_EASE }}
              className="mt-7 sm:mt-9 lg:mt-10"
            >
              <CampusWorkbenchPreview
                activeTab={activeHeroTab}
                onTabChange={setActiveHeroTab}
                variant={themeVariant}
                project={selectedProject}
                receipt={selectedReceipt}
              />
            </motion.div>

            {/* Section 2: Asymmetric Telemetry Strip with Tactile Card & Bar Spectrum */}
            <CampusTelemetryStrip
              repoCount={repoCount}
              taskCount={taskCount}
              openRoleCount={openRoleCount}
              contributorCount={contributorCount}
              verifiedCount={activity?.stats.verifiedCount ?? 0}
              totalEventsCount={activity?.stats.totalEventsCount ?? 0}
              weeklyBars={activity?.weeklyBars ?? []}
              variant={themeVariant}
            />
          </div>
        </section>

        {/* Featured Projects Showcase */}
        <section id="projects" className="py-12 sm:py-16 lg:py-[4.5rem] border-b border-[var(--border-subtle)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <VStack gap={8}>
              <HStack hAlign="between" vAlign="end" wrap="wrap" gap={4}>
                <VStack gap={2}>
                  <Text type="label" color="accent">Campus directory</Text>
                  <Heading level={2} weight="medium" className="font-display">
                    Active student repositories
                  </Heading>
                  <Text type="body" color="secondary">
                    Real college projects actively recruiting student contributors.
                  </Text>
                </VStack>

                <div className="max-w-full overflow-x-auto no-scrollbar">
                  <SegmentedControl
                    value={filterTrack}
                    onChange={(val) => setFilterTrack(val as typeof filterTrack)}
                    label="Filter repositories by track"
                    size="sm"
                  >
                    <SegmentedControlItem value="all" label="All" />
                    <SegmentedControlItem value="beginner" label="Starter" />
                    <SegmentedControlItem value="typescript" label="TypeScript" />
                    <SegmentedControlItem value="python" label="Python / AI" />
                    <SegmentedControlItem value="iot" label="IoT" />
                  </SegmentedControl>
                </div>
              </HStack>

              <div className="relative w-full max-w-md">
                <TextInput
                  ref={searchInputRef}
                  type="search"
                  label="Search projects"
                  isLabelHidden
                  value={searchQuery}
                  onChange={(value) => setSearchQuery(value)}
                  placeholder="Search projects or skills"
                  hasClear
                  startIcon={<Search size={16} strokeWidth={1.5} aria-hidden="true" />}
                  width="100%"
                />
                {!searchQuery && (
                  <kbd
                    aria-hidden="true"
                    className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 hidden sm:inline-flex h-5 min-w-[20px] items-center justify-center rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] px-1.5 font-mono text-[11px] font-medium text-[var(--text-tertiary)]"
                  >
                    /
                  </kbd>
                )}
              </div>

              <p role="status" aria-live="polite" className="sr-only">
                {`${filteredProjects.length} repository${filteredProjects.length === 1 ? "" : "ies"} shown`}
              </p>

              {filteredProjects.length === 0 ? (
                <Card padding={8}>
                  <VStack gap={3} hAlign="center">
                    <Text type="body" color="secondary" justify="center">
                      No campus projects match that filter.
                    </Text>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      label="Reset filters"
                      onClick={() => {
                        setFilterTrack("all");
                        setSearchQuery("");
                      }}
                    />
                  </VStack>
                </Card>
              ) : (
                <Grid columns={{ minWidth: 290, max: 3 }} gap={4}>
                  {filteredProjects.map((project) => {
                    const statusVariant =
                      project.maturity === "active"
                        ? "success"
                        : project.maturity === "idea" || project.maturity === "paused"
                        ? "warning"
                        : project.maturity === "maintenance"
                        ? "accent"
                        : "neutral";
                    return (
                      <Card
                        key={project.id}
                        padding={5}
                        className="transition-colors duration-150 hover:border-[var(--border-hover)]"
                      >
                        <VStack gap={4} height="100%" vAlign="between">
                          <VStack gap={3}>
                            <HStack hAlign="between" vAlign="center" gap={2}>
                              <HStack gap={1.5} vAlign="center">
                                <StatusDot variant={statusVariant} label={project.maturity} />
                                <Text type="supporting" color="secondary" className="capitalize">
                                  {project.maturity}
                                </Text>
                              </HStack>
                              <Text type="supporting" color="disabled">
                                {project.owner.branchOrMajor}
                              </Text>
                            </HStack>

                            <VStack gap={1.5}>
                              <Heading level={3} weight="medium" maxLines={1}>
                                {project.name}
                              </Heading>
                              <Text type="body" color="secondary" maxLines={2}>
                                {project.summary}
                              </Text>
                            </VStack>

                            <HStack gap={1.5} wrap="wrap">
                              {project.skills.slice(0, 3).map((sk, idx) => (
                                <TechBadge
                                  key={idx}
                                  name={sk}
                                  onClick={() => {
                                    setFilterTrack("all");
                                    setSearchQuery(sk);
                                  }}
                                />
                              ))}
                              {project.skills.length > 3 && (
                                <Text type="code" size="xsm" color="disabled">
                                  +{project.skills.length - 3}
                                </Text>
                              )}
                            </HStack>
                          </VStack>

                          <VStack gap={3}>
                            <Divider variant="subtle" />
                            <HStack hAlign="between" vAlign="center" gap={2} wrap="wrap">
                              <HStack gap={1.5} vAlign="center">
                                <Users size={16} strokeWidth={1.5} className="text-[var(--text-tertiary)] shrink-0" aria-hidden="true" />
                                <Text type="supporting" color="secondary" hasTabularNumbers>
                                  {project.collaboratorsCount} team
                                </Text>
                              </HStack>

                              <Text type="code" size="xsm" color="secondary">
                                {project.openRoles.length > 0 ? (
                                  <span className="text-amber-700 dark:text-amber-400">
                                    {`${project.openRoles.length} role${project.openRoles.length > 1 ? "s" : ""} open`}
                                  </span>
                                ) : (
                                  "Active team"
                                )}
                              </Text>

                              <div className="flex items-center gap-1 shrink-0 ml-auto">
                                <Button
                                  type="button"
                                  onClick={() => handlePreviewProject(project.id)}
                                  variant="ghost"
                                  size="sm"
                                  label="Preview"
                                />
                                <Button
                                  as={Link}
                                  href={`/dashboard?project=${encodeURIComponent(project.slug)}`}
                                  variant="ghost"
                                  size="sm"
                                  label="View"
                                />
                              </div>
                            </HStack>
                          </VStack>
                        </VStack>
                      </Card>
                    );
                  })}
                </Grid>
              )}

              <HStack hAlign="center" paddingBlockStart={2}>
                <Button
                  as={Link}
                  href="/dashboard"
                  variant="secondary"
                  size="md"
                  label="View all repositories in workspace"
                  icon={<ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />}
                />
              </HStack>
            </VStack>
          </div>
        </section>

        {/* Section 3: 3-Step Workflow with Tactile Artifacts */}
        <section id="workflow" className="py-12 sm:py-16 lg:py-[4.5rem] border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <VStack gap={10}>
              <VStack gap={3} hAlign="center" className="max-w-2xl mx-auto">
                <Text type="label" color="accent">Workflow</Text>
                <Heading level={2} justify="center" weight="medium" className="font-display">
                  From first clone to verified contribution credit
                </Heading>
                <Text type="large" color="secondary" justify="center">
                  Every contribution stays tied to a college repository, a named reviewer, and a merged pull request.
                </Text>
              </VStack>

              <Grid columns={{ minWidth: 290, max: 3 }} gap={4}>
                {workflowSteps.map((step) => {
                  const FooterIcon = step.footerIcon;
                  return (
                    <Card key={step.stepNumber} padding={5}>
                      <VStack gap={4} height="100%" vAlign="between">
                        <VStack gap={4}>
                          <HStack hAlign="between" vAlign="center">
                            <Text type="code" size="xsm" color="accent">
                              Step {step.stepNumber}
                            </Text>
                            <Text type="supporting" color="secondary">
                              {step.stage}
                            </Text>
                          </HStack>

                          {step.renderArtifact()}

                          <VStack gap={1.5}>
                            <Heading level={3} weight="medium">
                              {step.title}
                            </Heading>
                            <Text type="body" color="secondary">
                              {step.description}
                            </Text>
                          </VStack>
                        </VStack>

                        <VStack gap={3}>
                          <Divider variant="subtle" />
                          <HStack gap={2} vAlign="center">
                            <FooterIcon size={16} strokeWidth={1.5} className="text-[var(--text-tertiary)] shrink-0" aria-hidden="true" />
                            <Text type="supporting" color="secondary">
                              {step.footerText}
                            </Text>
                          </HStack>
                        </VStack>
                      </VStack>
                    </Card>
                  );
                })}
              </Grid>
            </VStack>
          </div>
        </section>

        {/* Student Perspectives & Verified Work */}
        <section className="py-12 sm:py-16 lg:py-[4.5rem] border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <VStack gap={8}>
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <VStack gap={2} hAlign="start" className="max-w-xl">
                  <Text type="label" color="accent">Student perspectives</Text>
                  <Heading level={2} justify="start" weight="medium" className="font-display">
                    Built by students, for students
                  </Heading>
                  <Text type="body" color="secondary" justify="start">
                    Notes from contributors and maintainers shipping campus repositories across departments.
                  </Text>
                </VStack>

                <div className="overflow-x-auto no-scrollbar max-w-full pb-1 sm:pb-0">
                  <SegmentedControl
                    value={perspectiveDept}
                    onChange={(val) => setPerspectiveDept(val as typeof perspectiveDept)}
                    label="Filter student perspectives by department"
                    size="sm"
                  >
                    <SegmentedControlItem value="all" label="Highlights" />
                    <SegmentedControlItem value="ce" label="Computer Engg" />
                    <SegmentedControlItem value="it" label="IT" />
                    <SegmentedControlItem value="entc" label="EnTC & AI" />
                  </SegmentedControl>
                </div>
              </div>

              <Grid columns={{ minWidth: 290, max: 3 }} gap={4}>
                {visiblePerspectives.map((item) => renderPerspectiveCard(item, item.id))}
              </Grid>
            </VStack>
          </div>
        </section>

        {/* Guidelines & FAQ Section */}
        <section id="faq" className="py-12 sm:py-16 lg:py-[4.5rem] border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <VStack gap={8}>
              <VStack gap={2} hAlign="center">
                <Text type="label" color="accent">Guidelines</Text>
                <Heading level={2} justify="center" weight="medium" className="font-display">
                  Frequently asked questions
                </Heading>
              </VStack>

              <Card padding={4}>
                <CollapsibleGroup type="single" hasDividers defaultValue="faq-0">
                  {faqs.map((faq, index) => (
                    <Collapsible key={index} value={`faq-${index}`} trigger={faq.q}>
                      <Text type="body" color="secondary">
                        {faq.a}
                      </Text>
                    </Collapsible>
                  ))}
                </CollapsibleGroup>
              </Card>
            </VStack>
          </div>
        </section>

        {/* Final Call to Action */}
        <section className="py-14 sm:py-20 text-center relative overflow-hidden">
          <div className="max-w-2xl mx-auto px-4 sm:px-6">
            <VStack gap={5} hAlign="center">
              <Heading level={2} justify="center" weight="medium" className="font-display">
                Ready to ship this semester?
              </Heading>
              <Text type="body" color="secondary" justify="center" className="max-w-lg">
                Join other I2IT engineers turning course projects into open-source repositories and verified contributions.
              </Text>
              <Button
                as={Link}
                href={isAuthenticated ? "/dashboard" : "/sign-up"}
                variant="primary"
                size="lg"
                label={isAuthenticated ? "Enter workspace" : "Get started with college ID"}
                icon={<ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />}
              />
            </VStack>
          </div>
        </section>

        {/* Footer */}
        <footer className="mt-auto border-t border-[var(--border-subtle)] py-8 text-xs text-[var(--text-tertiary)] bg-[var(--bg-surface)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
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
              <span className="leading-relaxed">
                BuildLab by I2IT · Hope Foundation&apos;s International Institute of Information Technology, Pune
              </span>
            </div>

            <div className="flex items-center justify-center gap-4 sm:gap-6 text-[11.5px] flex-wrap">
              <Link href="/sign-in" className="hover:text-[var(--text-primary)] transition-colors">
                Sign in
              </Link>
              <Link href="/sign-up" className="hover:text-[var(--text-primary)] transition-colors">
                Register
              </Link>
              <Link href="/dashboard" className="hover:text-[var(--text-primary)] transition-colors">
                Workspace
              </Link>
              <a
                href="https://github.com"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[var(--text-primary)] transition-colors inline-flex items-center gap-1"
              >
                <span>GitHub</span>
                <ExternalLink size={12} strokeWidth={1.5} />
              </a>
            </div>
          </div>
        </footer>
      </div>
    </Theme>
  );
};
