import assert from "node:assert/strict";
import test from "node:test";

import {
  isThemePreference,
  resolveTheme,
  THEME_STORAGE_KEY,
} from "../lib/theme.ts";

test("theme storage key is local-only and non-secret", () => {
  assert.equal(THEME_STORAGE_KEY, "student-helper-theme");
  assert.doesNotMatch(THEME_STORAGE_KEY, /api|key|token|secret/i);
});

test("theme preference validation accepts only documented values", () => {
  assert.equal(isThemePreference("light"), true);
  assert.equal(isThemePreference("dark"), true);
  assert.equal(isThemePreference("system"), true);
  assert.equal(isThemePreference(""), false);
  assert.equal(isThemePreference(null), false);
  assert.equal(isThemePreference("light;alert(1)"), false);
});

test("theme resolution follows explicit preference, then system setting", () => {
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("dark", false), "dark");
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
});
