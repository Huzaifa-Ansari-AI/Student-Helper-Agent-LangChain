"use client";

import { useEffect, useState } from "react";

import { useTheme } from "./theme-provider";

function SunIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
      className="h-4 w-4"
    >
      <circle cx="12" cy="12" r="3.5" />
      <path
        d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
      className="h-4 w-4"
    >
      <path
        d="M20 14.6A8.5 8.5 0 0 1 9.4 4a8.5 8.5 0 1 0 10.6 10.6Z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const buttonClasses =
  "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-input)] border border-border bg-surface text-foreground-muted shadow-[var(--shadow-sm)] transition-[background-color,color,border-color] duration-[var(--motion-fast)] ease-[var(--ease-out)] hover:bg-surface-muted hover:text-foreground";

export function ThemeToggle() {
  const { resolvedTheme, setPreference } = useTheme();
  const [mounted, setMounted] = useState(false);
  const isDark = resolvedTheme === "dark";

  useEffect(() => {
    setMounted(true);
  }, []);

  const label = !mounted
    ? "Toggle theme"
    : isDark
      ? "Switch to light theme"
      : "Switch to dark theme";

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => setPreference(isDark ? "light" : "dark")}
      className={buttonClasses}
    >
      {mounted && isDark ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}
