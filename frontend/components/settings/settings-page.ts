"use client";

import { createElement, useEffect, useState, type ChangeEvent } from "react";

import { usePreferences } from "../preferences/preferences-provider.ts";
import { useTheme } from "../theme/theme-provider.ts";
import type { ThemePreference } from "../../lib/theme.ts";
import {
  MAX_STUDY_HOURS,
  MIN_STUDY_HOURS,
} from "../../lib/preferences.ts";
import { Button } from "../ui/button.ts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card.ts";
import { Dialog } from "../ui/dialog.ts";
import { Input } from "../ui/input.ts";

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

export interface SettingsViewProps {
  theme: ThemePreference;
  showToolStatus: boolean;
  defaultHours: string;
  hoursError?: string;
  statusMessage: string | null;
  confirmationOpen: boolean;
  onThemeChange: (value: ThemePreference) => void;
  onShowToolStatusChange: (value: boolean) => void;
  onDefaultHoursChange: (value: string) => void;
  onOpenConfirmation: () => void;
  onCancelConfirmation: () => void;
  onConfirmReset: () => void;
}

/** Presentational settings view; all state is passed in for unit testing. */
export function SettingsView({
  theme,
  showToolStatus,
  defaultHours,
  hoursError,
  statusMessage,
  confirmationOpen,
  onThemeChange,
  onShowToolStatusChange,
  onDefaultHoursChange,
  onOpenConfirmation,
  onCancelConfirmation,
  onConfirmReset,
}: SettingsViewProps) {
  return createElement(
    "div",
    { className: "space-y-6" },
    createElement(
      "section",
      {
        className:
          "rounded-[var(--radius-panel)] border border-border bg-surface p-6 shadow-[var(--shadow-sm)] sm:p-8",
        "aria-labelledby": "settings-heading",
      },
      createElement("p", { className: "text-xs font-medium uppercase tracking-[0.08em] text-foreground-muted" }, "Workspace"),
      createElement(
        "h1",
        { id: "settings-heading", className: "mt-3 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl" },
        "Settings",
      ),
      createElement(
        "p",
        { className: "mt-2 max-w-2xl text-sm leading-6 text-foreground-muted sm:text-base" },
        "Personalize this workspace. Preferences stay in this browser and never contain provider credentials.",
      ),
    ),

    statusMessage
      ? createElement(
          "p",
          {
            role: "status",
            "aria-live": "polite",
            className: "rounded-[var(--radius-card)] border border-success/20 bg-success/5 px-4 py-3 text-sm text-success",
          },
          statusMessage,
        )
      : null,

    createElement(
      Card,
      { "aria-labelledby": "appearance-heading" },
      createElement(
        CardHeader,
        null,
        createElement(CardTitle, { id: "appearance-heading" }, "Appearance"),
        createElement(CardDescription, null, "Choose how the workspace looks on this device."),
      ),
      createElement(
        CardContent,
        null,
        createElement(
          "div",
          { className: "flex flex-wrap gap-2", role: "group", "aria-label": "Theme preference" },
          ...THEME_OPTIONS.map((option) =>
            createElement(
              Button,
              {
                key: option.value,
                type: "button",
                variant: option.value === theme ? "primary" : "secondary",
                "aria-pressed": option.value === theme,
                onClick: () => onThemeChange(option.value),
              },
              option.label,
            ),
          ),
        ),
      ),
    ),

    createElement(
      Card,
      { "aria-labelledby": "chat-preferences-heading" },
      createElement(
        CardHeader,
        null,
        createElement(CardTitle, { id: "chat-preferences-heading" }, "Chat preferences"),
        createElement(CardDescription, null, "These apply immediately across the workspace."),
      ),
      createElement(
        CardContent,
        null,
        createElement(
          "div",
          { className: "space-y-5" },
          createElement(
            "div",
            { className: "flex items-start gap-3" },
            createElement("input", {
              id: "settings-show-tool-status",
              type: "checkbox",
              checked: showToolStatus,
              onChange: (event: ChangeEvent<HTMLInputElement>) => onShowToolStatusChange(event.target.checked),
              className: "mt-1 h-4 w-4 rounded-[var(--radius-input)] border border-border accent-[var(--primary)]",
            }),
            createElement(
              "div",
              null,
              createElement(
                "label",
                { htmlFor: "settings-show-tool-status", className: "text-sm font-medium text-foreground" },
                "Show tool status while chatting",
              ),
              createElement(
                "p",
                { className: "mt-1 text-xs leading-5 text-foreground-muted" },
                "When off, tool progress indicators stay hidden during streaming responses.",
              ),
            ),
          ),
          createElement(Input, {
            id: "settings-default-hours",
            label: "Default study hours",
            type: "number",
            min: String(MIN_STUDY_HOURS),
            max: String(MAX_STUDY_HOURS),
            step: "0.5",
            value: defaultHours,
            onChange: (event: ChangeEvent<HTMLInputElement>) => onDefaultHoursChange(event.target.value),
            hint: `Used to pre-fill the planner. Choose a value from ${MIN_STUDY_HOURS} to ${MAX_STUDY_HOURS} hours.`,
            error: hoursError,
            autoComplete: "off",
          }),
        ),
      ),
    ),

    createElement(
      Card,
      { "aria-labelledby": "data-controls-heading" },
      createElement(
        CardHeader,
        null,
        createElement(CardTitle, { id: "data-controls-heading" }, "Data & privacy"),
        createElement(CardDescription, null, "Local UI state only; conversations are managed by the backend."),
      ),
      createElement(
        CardContent,
        null,
        createElement(
          "div",
          { className: "space-y-4" },
          createElement(
            "p",
            { className: "text-sm leading-6 text-foreground-muted" },
            "You can delete a saved conversation from its entry in the Chat page. Provider keys and other secrets are never shown or stored here.",
          ),
          createElement(
            "div",
            { className: "flex flex-wrap items-center gap-3" },
            createElement(
              Button,
              { variant: "danger", onClick: onOpenConfirmation },
              "Reset local preferences",
            ),
            createElement(
              "span",
              { className: "text-xs text-foreground-muted" },
              "Clears theme, tool status, and default hours.",
            ),
          ),
        ),
      ),
    ),

    createElement(Dialog, {
      open: confirmationOpen,
      onClose: onCancelConfirmation,
      title: "Reset local preferences?",
      description: "Theme, tool status, and default study hours return to their defaults. Saved conversations are not affected.",
      footer: createElement(
        "div",
        { className: "flex flex-wrap justify-end gap-2" },
        createElement(Button, { variant: "secondary", onClick: onCancelConfirmation }, "Cancel"),
        createElement(Button, { variant: "danger", onClick: onConfirmReset }, "Reset preferences"),
      ),
    }),
  );
}

/** Client container: persists non-sensitive preferences and applies them immediately. */
export function SettingsPageClient() {
  const { preference, setPreference } = useTheme();
  const {
    showToolStatus,
    defaultStudyHours,
    setShowToolStatus,
    setDefaultStudyHours,
    resetPreferences,
  } = usePreferences();
  const [defaultHoursText, setDefaultHoursText] = useState(String(defaultStudyHours));
  const [hoursError, setHoursError] = useState<string | undefined>();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmationOpen, setConfirmationOpen] = useState(false);

  useEffect(() => {
    setDefaultHoursText(String(defaultStudyHours));
  }, [defaultStudyHours]);

  const handleThemeChange = (value: ThemePreference) => {
    setPreference(value);
    setStatusMessage("Appearance saved locally.");
  };

  const handleShowToolStatusChange = (value: boolean) => {
    setShowToolStatus(value);
    setStatusMessage("Chat preference saved locally.");
  };

  const handleDefaultHoursChange = (value: string) => {
    setDefaultHoursText(value);
    const parsed = Number(value);
    if (
      value.trim() === "" ||
      !Number.isFinite(parsed) ||
      parsed < MIN_STUDY_HOURS ||
      parsed > MAX_STUDY_HOURS
    ) {
      setHoursError(`Choose a value from ${MIN_STUDY_HOURS} to ${MAX_STUDY_HOURS} hours.`);
      return;
    }
    setHoursError(undefined);
    setDefaultStudyHours(parsed);
    setStatusMessage("Default study hours saved locally.");
  };

  const handleReset = () => {
    resetPreferences();
    setPreference("system");
    setDefaultHoursText(String(2));
    setHoursError(undefined);
    setConfirmationOpen(false);
    setStatusMessage("Local preferences reset to defaults.");
  };

  return createElement(SettingsView, {
    theme: preference,
    showToolStatus,
    defaultHours: defaultHoursText,
    hoursError,
    statusMessage,
    confirmationOpen,
    onThemeChange: handleThemeChange,
    onShowToolStatusChange: handleShowToolStatusChange,
    onDefaultHoursChange: handleDefaultHoursChange,
    onOpenConfirmation: () => setConfirmationOpen(true),
    onCancelConfirmation: () => setConfirmationOpen(false),
    onConfirmReset: handleReset,
  });
}
