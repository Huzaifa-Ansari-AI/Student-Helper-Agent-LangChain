import { THEME_STORAGE_KEY } from "./theme.ts";

/** Local-only, non-sensitive UI preference keys. */
export const SHOW_TOOL_STATUS_STORAGE_KEY = "student-helper-show-tool-status";
export const DEFAULT_STUDY_HOURS_STORAGE_KEY = "student-helper-default-study-hours";

export const DEFAULT_SHOW_TOOL_STATUS = true;
export const DEFAULT_STUDY_HOURS = 2;
export const MIN_STUDY_HOURS = 0.5;
export const MAX_STUDY_HOURS = 24;

export const LOCAL_PREFERENCE_KEYS = [
  THEME_STORAGE_KEY,
  SHOW_TOOL_STATUS_STORAGE_KEY,
  DEFAULT_STUDY_HOURS_STORAGE_KEY,
] as const;

/** Tool status is shown unless the user explicitly opts out. */
export function parseShowToolStatus(value: string | null): boolean {
  return value !== "false";
}

/** Study hours must be a bounded, positive, finite number; invalid values fall back to the default. */
export function parseStudyHours(value: string | null): number {
  if (value === null) return DEFAULT_STUDY_HOURS;
  const parsed = Number(value);
  if (
    !Number.isFinite(parsed) ||
    parsed < MIN_STUDY_HOURS ||
    parsed > MAX_STUDY_HOURS
  ) {
    return DEFAULT_STUDY_HOURS;
  }
  return parsed;
}

/** Remove every locally stored, non-sensitive UI preference. */
export function clearLocalPreferences(): void {
  if (typeof window === "undefined") return;
  for (const key of LOCAL_PREFERENCE_KEYS) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Storage may be unavailable (private mode); in-memory defaults still apply.
    }
  }
}
