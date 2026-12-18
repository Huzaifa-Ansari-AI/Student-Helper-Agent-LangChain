import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { SettingsView } from "../components/settings/settings-page.ts";
import {
  clearLocalPreferences,
  DEFAULT_SHOW_TOOL_STATUS,
  DEFAULT_STUDY_HOURS,
  DEFAULT_STUDY_HOURS_STORAGE_KEY,
  LOCAL_PREFERENCE_KEYS,
  parseShowToolStatus,
  parseStudyHours,
  SHOW_TOOL_STATUS_STORAGE_KEY,
} from "../lib/preferences.ts";

function renderSettings(overrides = {}) {
  return renderToStaticMarkup(
    createElement(SettingsView, {
      theme: "system",
      showToolStatus: true,
      defaultHours: "2",
      hoursError: undefined,
      statusMessage: null,
      confirmationOpen: false,
      onThemeChange: () => {},
      onShowToolStatusChange: () => {},
      onDefaultHoursChange: () => {},
      onOpenConfirmation: () => {},
      onCancelConfirmation: () => {},
      onConfirmReset: () => {},
      ...overrides,
    }),
  );
}

test("preference keys are local-only and non-secret", () => {
  assert.equal(SHOW_TOOL_STATUS_STORAGE_KEY, "student-helper-show-tool-status");
  assert.equal(DEFAULT_STUDY_HOURS_STORAGE_KEY, "student-helper-default-study-hours");
  for (const key of LOCAL_PREFERENCE_KEYS) {
    assert.doesNotMatch(key, /api|key|token|secret|password/i);
  }
  assert.equal(DEFAULT_SHOW_TOOL_STATUS, true);
  assert.equal(DEFAULT_STUDY_HOURS, 2);
});

test("preference parsing accepts only bounded, non-sensitive values", () => {
  assert.equal(parseShowToolStatus(null), true);
  assert.equal(parseShowToolStatus("true"), true);
  assert.equal(parseShowToolStatus("false"), false);
  assert.equal(parseShowToolStatus("alert(1)"), true);

  assert.equal(parseStudyHours(null), 2);
  assert.equal(parseStudyHours("3.5"), 3.5);
  assert.equal(parseStudyHours("0"), 2);
  assert.equal(parseStudyHours("25"), 2);
  assert.equal(parseStudyHours("NaN"), 2);
  assert.equal(parseStudyHours("2;alert(1)"), 2);
});

test("clearLocalPreferences removes every stored UI preference", () => {
  const store = new Map();
  const original = globalThis.window;
  globalThis.window = {
    localStorage: {
      setItem: (key, value) => store.set(key, value),
      getItem: (key) => store.get(key) ?? null,
      removeItem: (key) => store.delete(key),
    },
  };
  try {
    for (const key of LOCAL_PREFERENCE_KEYS) store.set(key, "value");
    clearLocalPreferences();
    assert.equal(store.size, 0);
  } finally {
    globalThis.window = original;
  }
});

test("settings renders theme, chat preference, hours input, and no key fields", () => {
  const html = renderSettings();
  assert.match(html, /Settings/);
  assert.match(html, /Appearance/);
  assert.match(html, /aria-label="Theme preference"/);
  assert.match(html, /aria-pressed="true"/);
  assert.match(html, />Light</);
  assert.match(html, />Dark</);
  assert.match(html, />System</);
  assert.match(html, /for="settings-show-tool-status"/);
  assert.match(html, /Show tool status while chatting/);
  assert.match(html, /for="settings-default-hours"/);
  assert.match(html, /value="2"/);
  assert.match(html, /Reset local preferences/);
  assert.doesNotMatch(html, /api[_-]?key/i);
  assert.doesNotMatch(html, /type="password"/);
  assert.doesNotMatch(html, /placeholder="[^"]*(key|token|secret)/i);
});

test("settings applies inline hours errors and accessible status feedback", () => {
  const invalid = renderSettings({
    showToolStatus: false,
    defaultHours: "30",
    hoursError: "Choose a value from 0.5 to 24 hours.",
    statusMessage: "Default study hours saved locally.",
  });
  assert.match(invalid, /Choose a value from 0\.5 to 24 hours\./);
  assert.match(invalid, /id="settings-default-hours-error" role="alert"/);
  assert.match(invalid, /aria-invalid="true"/);
  assert.match(invalid, /Default study hours saved locally\./);
  assert.match(invalid, /role="status"/);
});

test("settings destructive action requires confirmation", () => {
  const closed = renderSettings();
  assert.doesNotMatch(closed, /Reset this conversation|Delete conversation\?/);
  assert.doesNotMatch(closed, /role="dialog"/);

  const open = renderSettings({ confirmationOpen: true });
  assert.match(open, /role="dialog"/);
  assert.match(open, /aria-modal="true"/);
  assert.match(open, /Reset local preferences\?/);
  assert.match(open, /Cancel/);
  assert.match(open, /Reset preferences/);
});

test("chat hides tool progress when the preference is off and confirms session deletion", () => {
  const source = readFileSync(
    new URL("../components/chat/chat-workspace.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /sending && statusLabel && showToolStatus/);
  assert.match(source, /apiClient\.deleteSession\(sessionId\)/);
  assert.match(source, /Delete this conversation\?/);
  assert.match(source, /setPendingDeleteSessionId\(session\.id\)/);
});
