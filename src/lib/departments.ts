/**
 * Canonical I2IT department taxonomy and normalization helpers.
 */

export const CANONICAL_DEPARTMENTS = [
  "Computer Engineering",
  "Information Technology",
  "Electronics & Telecommunication",
] as const;

export type CanonicalDepartment = (typeof CANONICAL_DEPARTMENTS)[number];

const DEPARTMENT_ALIASES: Array<{ pattern: RegExp; canonical: CanonicalDepartment }> = [
  {
    pattern: /^(?:ce|comp|cs|cse|computer(?:\s+(?:science|engg|engineering))?|dept\.?\s+of\s+computer(?:\s+engineering)?|department\s+of\s+computer(?:\s+engineering)?)$/i,
    canonical: "Computer Engineering",
  },
  {
    pattern: /^(?:it|info\s*tech|information\s+technology|dept\.?\s+of\s+information\s+technology|department\s+of\s+information\s+technology)$/i,
    canonical: "Information Technology",
  },
  {
    pattern: /^(?:e&tc|entc|etc|ece|electronics(?:\s*(?:&|and)\s*telecommunications?)?|dept\.?\s+of\s+e&?tc|department\s+of\s+electronics(?:\s*(?:&|and)\s*telecommunications?)?)$/i,
    canonical: "Electronics & Telecommunication",
  },
];

/**
 * Normalizes a raw department string or abbreviation into a canonical I2IT department name.
 * Returns null for empty/whitespace-only inputs, or the trimmed original value if no alias matches.
 */
export function normalizeDepartment(value?: string | null): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed) {
    return null;
  }

  for (const { pattern, canonical } of DEPARTMENT_ALIASES) {
    if (pattern.test(trimmed)) {
      return canonical;
    }
  }

  // Fallback substring matching for longer labels such as "Computer Engineering · 2026"
  const lower = trimmed.toLowerCase();
  if (lower.includes("computer engineering") || /\bce\b/.test(lower)) {
    return "Computer Engineering";
  }
  if (lower.includes("information technology") || /\bit\b/.test(lower)) {
    return "Information Technology";
  }
  if (
    lower.includes("electronics") &&
    lower.includes("telecommunication")
  ) {
    return "Electronics & Telecommunication";
  }
  if (/\be&tc\b|\bentc\b/.test(lower)) {
    return "Electronics & Telecommunication";
  }

  return trimmed;
}
