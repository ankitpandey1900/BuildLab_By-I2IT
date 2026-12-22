"use client";

import React, { useEffect, useState, useRef } from "react";
import { Moon, Sun, Glasses, Check, ChevronDown } from "lucide-react";

export type ThemeMode = "dark" | "light" | "eye protect";

export const ThemeToggle: React.FC = () => {
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const applyThemeToDOM = (newTheme: ThemeMode) => {
    if (typeof window === "undefined") return;
    document.documentElement.setAttribute("data-theme", newTheme);
    document.documentElement.classList.remove("dark", "light", "amber", "eye-protect", "eye", "protect");
    newTheme.split(/\s+/).forEach((cls) => document.documentElement.classList.add(cls));
    if (newTheme === "eye protect" || (newTheme as string) === "amber" || newTheme === "dark") {
      document.documentElement.classList.add("dark");
      document.documentElement.classList.add("amber");
    }
    try {
      localStorage.setItem("campus_dev_theme", newTheme);
    } catch {
      // Ignore storage errors in private mode
    }
  };

  useEffect(() => {
    try {
      const saved = localStorage.getItem("campus_dev_theme") as string | null;
      if (saved === "light" || saved === "eye protect" || saved === "amber") {
        const resolved: ThemeMode = saved === "amber" ? "eye protect" : (saved as ThemeMode);
        setTheme(resolved);
        applyThemeToDOM(resolved);
      } else {
        applyThemeToDOM("dark");
      }
    } catch {
      applyThemeToDOM("dark");
    }
  }, []);

  // Close dropdown on click outside or Escape
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const switchTheme = (newTheme: ThemeMode) => {
    if (newTheme === theme) {
      setIsOpen(false);
      return;
    }
    setTheme(newTheme);
    applyThemeToDOM(newTheme);
    setIsOpen(false);
  };

  const themeOptions: { id: ThemeMode; name: string; Icon: React.ComponentType<{ size?: number; className?: string }> }[] = [
    {
      id: "dark",
      name: "Dark",
      Icon: Moon,
    },
    {
      id: "light",
      name: "Light",
      Icon: Sun,
    },
    {
      id: "eye protect",
      name: "eye protect",
      Icon: Glasses,
    },
  ];

  const currentOption = themeOptions.find((t) => t.id === theme) || themeOptions[0];
  const ActiveIcon = currentOption.Icon;

  return (
    <div className="relative inline-block text-left" ref={containerRef}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="true"
        aria-expanded={isOpen}
        aria-label={`Theme: ${currentOption.name}`}
        title={`Current theme: ${currentOption.name}. Click to switch`}
        className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-[var(--text-secondary)] shadow-2xs transition-colors cursor-pointer hover:bg-[var(--bg-surface-elevated)] hover:border-[var(--border-default)] hover:text-[var(--text-pure)] group sm:min-h-0 sm:min-w-0 sm:justify-start"
      >
        <div className="flex items-center justify-center w-5 h-5 rounded-md bg-[var(--bg-surface-elevated)]">
          <ActiveIcon size={13} className="text-[var(--accent-primary)]" />
        </div>
        <ChevronDown
          size={12} 
          className={`hidden text-[var(--text-tertiary)] transition-transform duration-200 sm:block ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {/* Floating Small & Simple Theme Dropdown */}
      {isOpen && (
        <div 
          className="absolute right-0 mt-1.5 w-40 rounded-xl border border-[var(--border-default)] shadow-[0_12px_32px_rgba(0,0,0,0.45)] p-1 z-[100]"
          style={{ backgroundColor: "var(--bg-surface)" }}
        >
          <div className="space-y-0.5">
            {themeOptions.map((opt) => {
              const isSelected = opt.id === theme;
              const OptionIcon = opt.Icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => switchTheme(opt.id)}
                  className={`min-h-11 sm:min-h-0 w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    isSelected
                      ? "border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-pure)] font-medium"
                      : "border border-transparent text-[var(--text-secondary)] hover:text-[var(--text-pure)] hover:bg-[var(--bg-surface-hover)]"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <OptionIcon
                      size={14}
                      className={`shrink-0 ${
                        isSelected
                          ? "text-[var(--accent-primary)]"
                          : "text-[var(--text-tertiary)]"
                      }`}
                    />
                    <span>{opt.name}</span>
                  </span>
                  {isSelected && (
                    <Check size={13} className="text-[var(--accent-primary)] shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
