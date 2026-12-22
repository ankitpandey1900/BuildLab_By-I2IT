"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Menu, X } from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";

interface LandingHeaderProps {
  isAuthenticated?: boolean;
  userEmail?: string;
}

const navLinkClass =
  "hover:text-[var(--text-pure)] transition-colors cursor-pointer whitespace-nowrap";

export const LandingHeader: React.FC<LandingHeaderProps> = ({
  isAuthenticated = false,
  userEmail,
}) => {
  const pathname = usePathname();
  const onHome = pathname === "/";
  const teamsActive = pathname === "/teams";
  const sectionHref = (hash: string) => (onHome ? hash : `/${hash}`);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  return (
    <header className="sticky top-0 z-50 bg-[var(--header-bg)] backdrop-blur-md border-b border-[var(--border-subtle)] transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2 sm:gap-3 cursor-pointer group min-w-0">
          <motion.img
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            src="/icon.webp"
            alt="BuildLab"
            width={36}
            height={36}
            decoding="async"
            className="w-8 h-8 sm:w-[36px] sm:h-[36px] rounded-lg object-contain shrink-0 shadow-sm"
          />
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-sm sm:text-base font-bold text-[var(--text-pure)] tracking-tight truncate">BuildLab</span>
              <span className="hidden min-[380px]:inline-block text-[10px] font-mono text-[var(--text-tertiary)] border border-[var(--border-subtle)] px-1.5 py-0.5 rounded-md bg-[var(--bg-surface-elevated)] whitespace-nowrap">by I2IT</span>
            </div>
            <span className="text-[10px] text-[var(--text-tertiary)] -mt-0.5 font-mono hidden lg:inline">Open-Source Campus Engineering</span>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-4 lg:gap-6 text-xs text-[var(--text-secondary)]">
          <a href={sectionHref("#projects")} className={navLinkClass}>Explore Projects</a>
          <a href={sectionHref("#workflow")} className={navLinkClass}>Engineering Workflow</a>
          <a href={sectionHref("#faq")} className={navLinkClass}>Guidelines & FAQ</a>
          <Link
            href="/teams"
            aria-current={teamsActive ? "page" : undefined}
            className={`${navLinkClass} ${teamsActive ? "text-[var(--text-pure)]" : ""}`}
          >
            Teams
          </Link>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle />

          {isAuthenticated ? (
            <Link
              href="/dashboard"
              className="btn btn-primary btn-sm text-xs flex items-center gap-1.5 cursor-pointer font-medium"
              title={userEmail ? `Signed in as ${userEmail}` : "Open Workspace"}
            >
              <span>Workspace</span>
              <ArrowRight size={13} />
            </Link>
          ) : (
            <>
              <Link
                href="/sign-in"
                className="hidden sm:inline-flex items-center px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-pure)] transition-colors cursor-pointer whitespace-nowrap"
              >
                Sign in
              </Link>
              <Link
                href="/sign-up"
                className="btn btn-primary btn-sm text-xs flex items-center gap-1.5 cursor-pointer font-medium whitespace-nowrap"
              >
                <span className="sm:hidden">Join</span>
                <span className="hidden sm:inline">Join Community</span>
                <ArrowUpRight size={13} />
              </Link>
            </>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-header-menu"
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-pure)] hover:border-[var(--border-hover)] transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav
          id="mobile-header-menu"
          aria-label="Mobile navigation"
          className="md:hidden border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 space-y-1"
        >
          <a
            href={sectionHref("#projects")}
            onClick={() => setMobileMenuOpen(false)}
            className="flex min-h-11 items-center rounded-lg px-3 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-surface-elevated)] hover:text-[var(--text-pure)] transition-colors"
          >
            Explore Projects
          </a>
          <a
            href={sectionHref("#workflow")}
            onClick={() => setMobileMenuOpen(false)}
            className="flex min-h-11 items-center rounded-lg px-3 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-surface-elevated)] hover:text-[var(--text-pure)] transition-colors"
          >
            Engineering Workflow
          </a>
          <a
            href={sectionHref("#faq")}
            onClick={() => setMobileMenuOpen(false)}
            className="flex min-h-11 items-center rounded-lg px-3 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-surface-elevated)] hover:text-[var(--text-pure)] transition-colors"
          >
            Guidelines &amp; FAQ
          </a>
          <Link
            href="/teams"
            onClick={() => setMobileMenuOpen(false)}
            aria-current={teamsActive ? "page" : undefined}
            className={`flex min-h-11 items-center rounded-lg px-3 text-sm transition-colors ${
              teamsActive
                ? "bg-[var(--bg-surface-elevated)] text-[var(--text-pure)] font-medium"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface-elevated)] hover:text-[var(--text-pure)]"
            }`}
          >
            Teams
          </Link>
          {!isAuthenticated && (
            <div className="sm:hidden grid grid-cols-2 gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <Link
                href="/sign-in"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-11 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-pure)] transition-colors"
              >
                Sign in
              </Link>
              <Link
                href="/sign-up"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-11 items-center justify-center rounded-lg bg-[var(--accent-primary)] px-3 text-sm font-medium text-[var(--text-inverse)] transition-opacity hover:opacity-90"
              >
                Join Community
              </Link>
            </div>
          )}
        </nav>
      )}
    </header>
  );
};
