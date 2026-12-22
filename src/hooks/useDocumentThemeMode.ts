"use client";

import { useEffect, useState } from "react";
import type { ThemeSlug } from "@/astryx-themes";

export type AstryxColorMode = "dark" | "light";
export type BuildLabThemeVariant = "dark" | "light" | "eye-protect";

export interface DocumentThemeState {
  mode: AstryxColorMode;
  variant: BuildLabThemeVariant;
  themeSlug: ThemeSlug;
}

const DEFAULT_STATE: DocumentThemeState = {
  mode: "dark",
  variant: "dark",
  themeSlug: "buildlab",
};

function readDocumentTheme(): DocumentThemeState {
  const raw = document.documentElement.getAttribute("data-theme") || "dark";
  if (raw === "light") {
    return { mode: "light", variant: "light", themeSlug: "buildlab" };
  }
  if (raw === "eye protect" || raw === "amber" || raw === "eye-protect") {
    return { mode: "dark", variant: "eye-protect", themeSlug: "buildlab-eye-protect" };
  }
  return DEFAULT_STATE;
}

/**
 * Tracks `<html data-theme>` set by ThemeToggle cleanly without hydration mismatches.
 */
export function useDocumentTheme(): DocumentThemeState {
  const [state, setState] = useState<DocumentThemeState>(DEFAULT_STATE);

  useEffect(() => {
    setState(readDocumentTheme());

    const observer = new MutationObserver(() => {
      setState(readDocumentTheme());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    return () => observer.disconnect();
  }, []);

  return state;
}

export function useDocumentThemeMode(): AstryxColorMode {
  return useDocumentTheme().mode;
}
