"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink, Users, Award, GraduationCap, Code, GalleryHorizontalEnd, LayoutGrid } from "lucide-react";
import { motion } from "framer-motion";
import { getTeamHead, getTeamMentors, getTeamList } from "@/data/teamsData";
import { ThemeToggle } from "@/components/ThemeToggle";
import { HeadProfile } from "./HeadProfile";
import { MentorCarousel } from "./MentorCarousel";
import { TeamMemberCard } from "./TeamMemberCard";

interface TeamsPageProps {
  isAuthenticated?: boolean;
  userEmail?: string;
}

export const TeamsPage: React.FC<TeamsPageProps> = () => {
  const head = getTeamHead();
  const mentors = getTeamMentors();
  const team = getTeamList();

  const totalCount = (head ? 1 : 0) + mentors.length + team.length;
  const headCount = head ? 1 : 0;

  const [activeSection, setActiveSection] = useState<"all" | "head" | "mentors" | "team">("all");
  const [viewMode, setViewMode] = useState<"carousel" | "grid">("carousel");
  const [hasMounted, setHasMounted] = useState(false);
  const headRef = useRef<HTMLDivElement>(null);
  const mentorsRef = useRef<HTMLDivElement>(null);
  const teamRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  const handleJump = (target: "all" | "head" | "mentors" | "team") => {
    setActiveSection(target);
    if (target === "all") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const refMap: Record<"head" | "mentors" | "team", HTMLDivElement | null> = {
      head: headRef.current,
      mentors: mentorsRef.current,
      team: teamRef.current,
    };

    const el = refMap[target];
    if (!el) return;

    const yOffset = -90;
    const y = el.getBoundingClientRect().top + (window.scrollY || window.pageYOffset) + yOffset;
    window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
  };

  useEffect(() => {
    let ticking = false;

    const updateActiveSection = () => {
      const scrollY = window.scrollY || window.pageYOffset;
      if (scrollY < 200) {
        setActiveSection("all");
        ticking = false;
        return;
      }

      const viewportCenter = window.innerHeight / 2;

      const sections: { id: "head" | "mentors" | "team"; el: HTMLElement | null }[] = [
        { id: "head", el: headRef.current },
        { id: "mentors", el: mentorsRef.current },
        { id: "team", el: teamRef.current },
      ];

      let closestSection: "head" | "mentors" | "team" = "head";
      let minDistance = Infinity;

      for (const section of sections) {
        if (!section.el) continue;
        const rect = section.el.getBoundingClientRect();
        const sectionCenter = rect.top + rect.height / 2;
        const distance = Math.abs(sectionCenter - viewportCenter);

        if (distance < minDistance) {
          minDistance = distance;
          closestSection = section.id;
        }
      }

      setActiveSection(closestSection);
      ticking = false;
    };

    const onScrollOrResize = () => {
      if (!ticking) {
        window.requestAnimationFrame(updateActiveSection);
        ticking = true;
      }
    };

    updateActiveSection();
    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });

    return () => {
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, []);

  return (
    <div className="relative min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col font-sans selection:bg-stone-500/20 selection:text-[var(--text-pure)] overflow-x-hidden">
      {/* Ambient Dot Grid with Radial Vignette */}
      <div
        className="pointer-events-none absolute inset-0 bg-dot-[var(--dot-color)] opacity-40 -z-10"
        style={{
          maskImage: "radial-gradient(ellipse at center, rgba(0,0,0,1) 15%, transparent 75%)",
          WebkitMaskImage: "radial-gradient(ellipse at center, rgba(0,0,0,1) 15%, transparent 75%)",
        }}
      />

      {/* Subtle Neutral Studio Mesh */}
      <div className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[350px] bg-gradient-to-r from-zinc-500/5 via-stone-500/5 to-transparent rounded-full blur-3xl -z-10" />

      {/* Top action row: minimal back navigation + theme toggle (Navbar completely removed) */}
      <div className="relative z-20 mx-auto w-full max-w-7xl px-4 pt-5 sm:px-6 lg:px-8 flex items-center justify-between">
        <Link
          href="/"
          className="group inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3.5 py-1.5 font-mono text-xs text-[var(--text-secondary)] shadow-sm backdrop-blur-md transition-all hover:border-[var(--border-hover)] hover:bg-[var(--bg-surface-elevated)] hover:text-[var(--text-pure)]"
        >
          <ArrowLeft size={13} className="transition-transform group-hover:-translate-x-0.5" />
          <span>Back to BuildLab</span>
        </Link>
        <ThemeToggle />
      </div>

      <main className="relative z-10 flex-1">
        {/* Hero Section */}
        <section className="relative mx-auto max-w-7xl px-4 pb-2 pt-4 sm:px-6 lg:px-8 sm:pt-7">
          {/* Subtle Ambient Radial Light directly behind Hero */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-[600px] sm:w-[760px] h-[340px] bg-gradient-to-b from-zinc-400/10 via-stone-400/5 to-transparent rounded-full blur-3xl -z-10 opacity-60 dark:opacity-75"
          />

          <div className="mx-auto mb-6 max-w-3xl text-center sm:mb-8">
            {/* Quiet architectural status pill (no decorative ping loop) */}
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="mb-4 inline-flex items-center gap-2.5 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface-elevated)]/90 px-4 py-1.5 text-xs font-mono shadow-sm backdrop-blur-md select-none transition-all hover:border-[var(--border-hover)]"
            >
              <span className="h-2 w-2 rounded-full bg-[var(--accent-primary)] shrink-0" aria-hidden="true" />
              <span className="font-semibold text-[var(--text-pure)]">BuildLab</span>
              <span className="text-[var(--text-tertiary)] select-none">•</span>
              <span className="text-[var(--text-secondary)]">Team &amp; Mentors</span>
            </motion.div>

            {/* Main Headline - Balanced fluid typography across 100% and 125% displays */}
            <motion.h1
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.05 }}
              className="font-display text-[clamp(2rem,1.4rem+2.2vw,3.35rem)] font-semibold tracking-tight text-[var(--text-pure)] leading-[1.12] max-w-2xl mx-auto"
            >
              Meet the team
              <span className="block mt-1 sm:mt-1.5">
                behind{" "}
                <span className="text-[var(--accent-primary)]">
                  BuildLab
                </span>
              </span>
            </motion.h1>

            {/* Subtitle - Simple, authentic, zero jargon */}
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.1 }}
              className="mx-auto mt-3.5 max-w-lg text-sm sm:text-base leading-relaxed text-[var(--text-secondary)]"
            >
              Students and teachers working together to build open-source projects for our campus.
            </motion.p>
          </div>
        </section>

        {/* Sticky Section Anchor Navigation Pills & Display Toggle */}
        <div className="sticky top-3 sm:top-4 z-30 mx-auto w-full max-w-[calc(100vw-1rem)] sm:max-w-fit px-2 sm:px-4 mb-6 flex flex-wrap items-center justify-center gap-2">
          <nav
            aria-label="Team section navigation"
            className="flex max-w-full overflow-x-auto no-scrollbar items-center gap-1 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)]/90 p-1 sm:p-1.5 font-mono text-[11px] sm:text-xs shadow-lg shadow-black/10 backdrop-blur-md"
          >
            <button
              type="button"
              onClick={() => handleJump("all")}
              aria-label="View all team members"
              className={`relative flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                activeSection === "all"
                  ? "text-[var(--text-pure)] font-bold"
                  : "text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
              }`}
            >
              <Users size={12} className="text-[var(--accent-primary)] shrink-0" />
              <span>All</span>
              <span className="text-[10px] text-[var(--text-tertiary)] font-normal">({totalCount})</span>
              {activeSection === "all" && (
                <motion.span
                  layoutId={hasMounted ? "active-team-pill" : undefined}
                  className="absolute inset-0 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] shadow-xs -z-10"
                  transition={{ type: "spring", stiffness: 380, damping: 30 }}
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleJump("head")}
              aria-label="Jump to Leadership section"
              className={`relative flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                activeSection === "head"
                  ? "text-[var(--text-pure)] font-bold"
                  : "text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
              }`}
            >
              <Award size={12} className="text-[var(--accent-primary)] shrink-0" />
              <span>Head</span>
              <span className="text-[10px] text-[var(--text-tertiary)] font-normal hidden sm:inline">({headCount})</span>
              {activeSection === "head" && (
                <motion.span
                  layoutId={hasMounted ? "active-team-pill" : undefined}
                  className="absolute inset-0 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] shadow-xs -z-10"
                  transition={{ type: "spring", stiffness: 380, damping: 30 }}
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleJump("mentors")}
              aria-label="Jump to Mentors section"
              className={`relative flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                activeSection === "mentors"
                  ? "text-[var(--text-pure)] font-bold"
                  : "text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
              }`}
            >
              <GraduationCap size={12} className="text-amber-400 shrink-0" />
              <span>Mentors</span>
              <span className="text-[10px] text-[var(--text-tertiary)] font-normal">({mentors.length})</span>
              {activeSection === "mentors" && (
                <motion.span
                  layoutId={hasMounted ? "active-team-pill" : undefined}
                  className="absolute inset-0 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] shadow-xs -z-10"
                  transition={{ type: "spring", stiffness: 380, damping: 30 }}
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleJump("team")}
              aria-label="Jump to Core Team section"
              className={`relative flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                activeSection === "team"
                  ? "text-[var(--text-pure)] font-bold"
                  : "text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
              }`}
            >
              <Code size={12} className="text-[var(--accent-primary)] shrink-0" />
              <span>Team</span>
              <span className="text-[10px] text-[var(--text-tertiary)] font-normal">({team.length})</span>
              {activeSection === "team" && (
                <motion.span
                  layoutId={hasMounted ? "active-team-pill" : undefined}
                  className="absolute inset-0 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] shadow-xs -z-10"
                  transition={{ type: "spring", stiffness: 380, damping: 30 }}
                />
              )}
            </button>
          </nav>

          <div
            role="group"
            aria-label="Team display mode"
            className="flex items-center gap-1 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)]/90 p-1 sm:p-1.5 font-mono text-[11px] sm:text-xs shadow-lg shadow-black/10 backdrop-blur-md shrink-0"
          >
            <button
              type="button"
              aria-pressed={viewMode === "carousel"}
              onClick={() => setViewMode("carousel")}
              title="Focused carousel deck"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === "carousel"
                  ? "bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-pure)] font-semibold shadow-2xs"
                  : "text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
              }`}
            >
              <GalleryHorizontalEnd size={12} />
              <span>Carousel</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "grid"}
              onClick={() => setViewMode("grid")}
              title="Scannable all-cards grid"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === "grid"
                  ? "bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-pure)] font-semibold shadow-2xs"
                  : "text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
              }`}
            >
              <LayoutGrid size={12} />
              <span>Grid</span>
            </button>
          </div>
        </div>

        {/* Head Section */}
        <section
          className="relative mx-auto w-full max-w-7xl px-4 pb-8 sm:px-6 lg:px-8"
          aria-labelledby="head-heading"
        >
          <div className="mx-auto max-w-5xl mb-4">
            <h2
              id="head-heading"
              className="font-display flex items-center gap-2.5 text-lg font-semibold tracking-tight text-[var(--text-pure)] sm:text-xl"
            >
              <span className="text-[var(--text-tertiary)] select-none text-xl font-light">—</span>
              <span>Head</span>
            </h2>
          </div>
          <div ref={headRef}>
            {head ? (
              <HeadProfile member={head} hasGlow={activeSection === "head" || activeSection === "all"} />
            ) : (
              <p className="text-center text-sm text-[var(--text-secondary)]">
                The team head profile will appear here.
              </p>
            )}
          </div>
        </section>

        {/* Mentors Section */}
        <section
          className="relative mx-auto w-full max-w-7xl px-4 pb-10 pt-6 sm:px-6 lg:px-8 sm:pb-12"
          aria-labelledby="mentors-heading"
        >
          <div className="mx-auto max-w-5xl mb-4">
            <h2
              id="mentors-heading"
              className="font-display flex items-center gap-2.5 text-lg font-semibold tracking-tight text-[var(--text-pure)] sm:text-xl"
            >
              <span className="text-[var(--text-tertiary)] select-none text-xl font-light">—</span>
              <span>Mentors</span>
            </h2>
          </div>
          <div ref={mentorsRef}>
            {viewMode === "carousel" ? (
              <MentorCarousel
                members={mentors}
                id="mentors"
                hasGlow={activeSection === "mentors"}
              />
            ) : (
              <div className="mx-auto max-w-5xl grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
                {mentors.map((member) => (
                  <TeamMemberCard
                    key={member.id}
                    member={member}
                    prominent
                    hasGlow={activeSection === "mentors"}
                  />
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Team Section */}
        <section
          className="relative mx-auto w-full max-w-7xl px-4 pb-14 pt-4 sm:px-6 lg:px-8 sm:pb-20"
          aria-labelledby="team-heading"
        >
          <div className="mx-auto max-w-5xl mb-4">
            <h2
              id="team-heading"
              className="font-display flex items-center gap-2.5 text-lg font-semibold tracking-tight text-[var(--text-pure)] sm:text-xl"
            >
              <span className="text-[var(--text-tertiary)] select-none text-xl font-light">—</span>
              <span>Team</span>
            </h2>
          </div>
          <div ref={teamRef}>
            {viewMode === "carousel" ? (
              <MentorCarousel
                members={team}
                id="team"
                hasGlow={activeSection === "team"}
              />
            ) : (
              <div className="mx-auto max-w-5xl grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
                {team.map((member) => (
                  <TeamMemberCard
                    key={member.id}
                    member={member}
                    prominent
                    hasGlow={activeSection === "team"}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="mt-auto border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-8 text-xs text-[var(--text-tertiary)]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-center sm:flex-row sm:px-6 lg:px-8 sm:text-left">
          <div className="flex items-center justify-center gap-2.5 font-mono text-[11px] sm:justify-start">
            <img
              src="/icon.webp"
              alt="BuildLab"
              className="h-5 w-5 shrink-0 rounded-sm object-contain"
            />
            <span className="leading-relaxed">
              BuildLab by I2IT • Hope Foundation&apos;s International Institute of Information Technology, Pune
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 text-[11.5px] sm:gap-6">
            <Link href="/sign-in" className="transition-colors hover:text-[var(--text-primary)]">
              Sign in
            </Link>
            <Link href="/sign-up" className="transition-colors hover:text-[var(--text-primary)]">
              Register
            </Link>
            <Link href="/dashboard" className="transition-colors hover:text-[var(--text-primary)]">
              Workspace
            </Link>
            <a
              href="https://github.com"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 transition-colors hover:text-[var(--text-primary)]"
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
