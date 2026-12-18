"use client";

import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  clearLocalPreferences,
  DEFAULT_SHOW_TOOL_STATUS,
  DEFAULT_STUDY_HOURS,
  DEFAULT_STUDY_HOURS_STORAGE_KEY,
  parseShowToolStatus,
  parseStudyHours,
  SHOW_TOOL_STATUS_STORAGE_KEY,
} from "../../lib/preferences.ts";

interface PreferencesContextValue {
  showToolStatus: boolean;
  defaultStudyHours: number;
  setShowToolStatus: (value: boolean) => void;
  setDefaultStudyHours: (value: number) => void;
  resetPreferences: () => void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

function readShowToolStatus(): boolean {
  try {
    return parseShowToolStatus(
      window.localStorage.getItem(SHOW_TOOL_STATUS_STORAGE_KEY),
    );
  } catch {
    return DEFAULT_SHOW_TOOL_STATUS;
  }
}

function readDefaultStudyHours(): number {
  try {
    return parseStudyHours(
      window.localStorage.getItem(DEFAULT_STUDY_HOURS_STORAGE_KEY),
    );
  } catch {
    return DEFAULT_STUDY_HOURS;
  }
}

function store(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Preferences still apply for this session if storage is unavailable.
  }
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [showToolStatus, setShowToolStatusState] = useState(DEFAULT_SHOW_TOOL_STATUS);
  const [defaultStudyHours, setDefaultStudyHoursState] = useState(DEFAULT_STUDY_HOURS);

  useEffect(() => {
    setShowToolStatusState(readShowToolStatus());
    setDefaultStudyHoursState(readDefaultStudyHours());
  }, []);

  const setShowToolStatus = useCallback((value: boolean) => {
    setShowToolStatusState(value);
    store(SHOW_TOOL_STATUS_STORAGE_KEY, String(value));
  }, []);

  const setDefaultStudyHours = useCallback((value: number) => {
    setDefaultStudyHoursState(value);
    store(DEFAULT_STUDY_HOURS_STORAGE_KEY, String(value));
  }, []);

  const resetPreferences = useCallback(() => {
    clearLocalPreferences();
    setShowToolStatusState(DEFAULT_SHOW_TOOL_STATUS);
    setDefaultStudyHoursState(DEFAULT_STUDY_HOURS);
  }, []);

  const value = useMemo(
    () => ({
      showToolStatus,
      defaultStudyHours,
      setShowToolStatus,
      setDefaultStudyHours,
      resetPreferences,
    }),
    [
      showToolStatus,
      defaultStudyHours,
      setShowToolStatus,
      setDefaultStudyHours,
      resetPreferences,
    ],
  );

  return createElement(PreferencesContext.Provider, { value }, children);
}

export function usePreferences(): PreferencesContextValue {
  const context = useContext(PreferencesContext);
  if (!context) {
    throw new Error("usePreferences must be used within PreferencesProvider");
  }
  return context;
}
