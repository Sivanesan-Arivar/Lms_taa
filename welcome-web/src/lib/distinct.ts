// Distinct labels (subjects, albums) for filter chips.

/** The distinct non-empty values, trimmed, in first-seen order. */
export function distinct(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}
