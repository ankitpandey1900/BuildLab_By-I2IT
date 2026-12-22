import { defineTheme } from "@astryxdesign/core/theme";
import { themePalette } from "@astryxdesign/core/palette";
import { neutralTheme } from "@astryxdesign/theme-neutral";

export const buildlabTheme = defineTheme({
  name: "buildlab",
  extends: neutralTheme,
  palette: themePalette({
    accent: "#b56942",
    neutral: "#71717a",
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
    "--color-accent": ["#9a4620", "#c97e54"],
    "--color-on-accent": ["#ffffff", "#0b0908"],
    "--color-background-body": ["#f7f5f0", "#090a0e"],
    "--color-background-surface": ["#f1eee8", "#0f1117"],
    "--color-background-card": ["#ffffff", "#12151d"],
    "--color-background-muted": ["#eae6de", "#1a1e28"],
    "--color-text-primary": ["#161513", "#f1f2f5"],
    "--color-text-secondary": ["#57534e", "#a1a1aa"],
    "--color-border": ["rgba(22, 21, 19, 0.1)", "rgba(244, 244, 245, 0.09)"],
    "--color-border-emphasized": ["rgba(22, 21, 19, 0.22)", "rgba(244, 244, 245, 0.18)"],
  },
});
