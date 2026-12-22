import React from 'react';
import { Plus, Compass, GitBranch, ShieldCheck } from 'lucide-react';
import { Spotlight } from './ui/spotlight';

interface HeroSectionProps {
  onExplore: () => void;
  onNewProject: () => void;
  projectsCount: number;
  communitySupportedCount: number;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  onExplore,
  onNewProject,
  projectsCount,
  communitySupportedCount
}) => {
  return (
    <section className="relative overflow-hidden pt-5 pb-6 border-b border-[var(--border-subtle)] mb-6">
      <Spotlight className="-top-36 right-0 md:right-20 md:-top-24" fill="#94a3b8" side="right" />

      {/* Background Dots Pattern with radial vignette */}
      <div 
        className="absolute inset-0 pointer-events-none bg-dot-[var(--dot-color)] opacity-50"
        style={{
          maskImage: "radial-gradient(ellipse at center, rgba(0,0,0,1) 15%, transparent 75%)",
          WebkitMaskImage: "radial-gradient(ellipse at center, rgba(0,0,0,1) 15%, transparent 75%)"
        }}
      />

      <div className="relative z-10 max-w-3xl">
        <h1 className="font-display text-[clamp(1.75rem,1.25rem+1.6vw,2.75rem)] font-semibold tracking-tight text-[var(--text-pure)] mb-2.5 leading-[1.1]">
          Ship open source on campus.
        </h1>

        <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed mb-6 max-w-xl">
          Discover student repositories, join active project teams, and build a verified engineering contribution portfolio anchored to GitHub.
        </p>

        {/* Lean Action Buttons */}
        <div className="flex items-center gap-3 mb-5 flex-wrap">
          <button type="button" className="btn btn-primary text-xs sm:text-sm" onClick={onNewProject}>
            <Plus size={14} />
            <span>Publish project</span>
          </button>

          <button type="button" className="btn btn-secondary text-xs sm:text-sm" onClick={onExplore}>
            <Compass size={14} />
            <span>Explore directory</span>
          </button>
        </div>

        {/* Minimal Stats Strip */}
        <div className="flex items-center gap-3 sm:gap-4 text-xs text-[var(--text-tertiary)] font-mono flex-wrap">
          <span className="flex items-center gap-1.5 text-[var(--text-primary)]">
            <GitBranch size={12} className="text-[var(--accent-primary)]" />
            <span>{projectsCount} projects</span>
          </span>
          <span>•</span>
          <span className="text-[var(--text-primary)]">
            {communitySupportedCount} community-backed
          </span>
          <span>•</span>
          <span className="flex items-center gap-1 text-[var(--text-secondary)]">
            <ShieldCheck size={12} className="text-[var(--accent-primary)]" />
            <span>Verified student credit</span>
          </span>
        </div>
      </div>
    </section>
  );
};
