import assert from "node:assert/strict";
import test from "node:test";

import { NAV_ITEMS } from "../lib/navigation.ts";

test("navigation exposes the six required product pages", () => {
  assert.deepEqual(
    NAV_ITEMS.map(({ href, label }) => ({ href, label })),
    [
      { href: "/dashboard", label: "Dashboard" },
      { href: "/chat", label: "Chat" },
      { href: "/planner", label: "Study Planner" },
      { href: "/schedule", label: "Schedule" },
      { href: "/glossary", label: "Glossary" },
      { href: "/settings", label: "Settings" },
    ],
  );
});

test("navigation entries have unique routes and compact mobile labels", () => {
  assert.equal(new Set(NAV_ITEMS.map((item) => item.href)).size, NAV_ITEMS.length);
  for (const item of NAV_ITEMS) {
    assert.match(item.href, /^\/[a-z]+$/);
    assert.ok(item.shortLabel.length > 0);
    assert.ok(item.shortLabel.length <= 8);
  }
});
