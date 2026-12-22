import { defineTheme } from "@astryxdesign/core/theme";
import { themePalette } from "@astryxdesign/core/palette";
import { neutralTheme } from "@astryxdesign/theme-neutral";

export const buildlabEyeProtectTheme = defineTheme({
  name: "buildlab-eye-protect",
  extends: neutralTheme,
  palette: themePalette({
    accent: "#b5894c",
    neutral: "#78716c",
    vibrancy: 22,
    recipe: "astryx-oklch-v2",
  }),
  typography: {
    scale: { base: 15, ratio: 1.2 },
    body: {
      family: "var(--font-inter)",
      fallbacks: "-apple-system, BlinkMacSystemFont, sans-serif",
    },
    heading: {
      family: "var(--font-space-grotesk)",
      fallbacks: "var(--font-inter), sans-serif",
      weight: "medium",
      weights: { 1: "semibold", 2: "medium" },
    },
    code: {
      family: "var(--font-jetbrains-mono)",
      fallbacks: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    },
  },
  radius: { base: 4, multiplier: 1 },
  motion: { tempo: 0.9, character: "crisp" },
  tokens: {
    "--color-accent": ["#926528", "#c49552"],
    "--color-on-accent": ["#ffffff", "#14120e"],
    "--color-background-body": ["#f6f6f2", "#14120e"],
    "--color-background-surface": ["#efede4", "#181410"],
    "--color-background-card": ["#ffffff", "#1c1813"],
    "--color-background-muted": ["#ecece6", "#262019"],
    "--color-text-primary": ["#1c1917", "#f5ece0"],
    "--color-text-secondary": ["#57534e", "#baa993"],
    "--color-border": ["rgba(28, 25, 23, 0.1)", "rgba(245, 236, 224, 0.1)"],
    "--color-border-emphasized": ["rgba(28, 25, 23, 0.22)", "rgba(245, 236, 224, 0.22)"],
  },
});
