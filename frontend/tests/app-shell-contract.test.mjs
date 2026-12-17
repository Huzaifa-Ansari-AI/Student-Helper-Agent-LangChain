import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(
  new URL("../components/layout/app-shell.tsx", import.meta.url),
  "utf8",
);

test("app shell provides semantic landmarks and accessible navigation controls", () => {
  assert.match(source, /<aside[\s\S]*aria-label="Primary navigation"/);
  assert.match(source, /<nav[\s\S]*aria-label="Mobile navigation"/);
  assert.match(source, /<nav[\s\S]*aria-label="Bottom navigation"/);
  assert.match(source, /<main[\s\S]*id="main-content"/);
  assert.match(source, /aria-controls="mobile-navigation"/);
  assert.match(source, /id="mobile-navigation"/);
  assert.match(source, /role="dialog"/);
  assert.match(source, /aria-modal="true"/);
  assert.match(source, /aria-label=\{drawerOpen \? "Close navigation" : "Open navigation"\}/);
  assert.match(source, /aria-label="Start a new chat"/);
});

test("app shell supports keyboard dismissal and drawer focus handling", () => {
  assert.match(source, /Escape/);
  assert.match(source, /firstDrawerLinkRef\.current\?\.focus\(\)/);
  assert.match(source, /menuButtonRef\.current\?\.focus\(\)/);
  assert.match(source, /event\.key !== "Tab"/);
  assert.match(source, /querySelectorAll<HTMLElement>/);
});

test("app shell uses responsive, non-overflowing layout primitives", () => {
  assert.match(source, /lg:hidden/);
  assert.match(source, /grid-cols-6/);
  assert.match(source, /min-w-0/);
  assert.match(source, /w-\[min\(18rem,86vw\)\]/);
  assert.match(source, /max-w-full/);
  assert.match(source, /sidebarCollapsed \? "lg:pl-16" : "lg:pl-60 xl:pl-64"/);
});
