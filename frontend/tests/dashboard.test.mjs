import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { DashboardPageClient, DashboardView } from "../components/dashboard/dashboard-page.ts";

const sampleSession = {
  id: "session-1",
  title: "Python basics",
  created_at: "2026-12-16T10:00:00Z",
  updated_at: "2026-12-17T10:00:00Z",
  last_message_preview: "What is RAG?",
};

const sampleCourse = {
  id: "python",
  course_name: "Python",
  aliases: ["py"],
  days: ["Monday", "Wednesday"],
  time: "7-9 PM",
  location: null,
  notes: null,
};

function renderView(props) {
  return renderToStaticMarkup(
    createElement(DashboardView, { error: null, onRetry: () => {}, ...props }),
  );
}

test("dashboard renders loading skeletons and key sections", () => {
  const html = renderView({
    state: "loading",
    data: { sessions: [], courses: [] },
  });
  assert.match(html, /Welcome back/);
  assert.match(html, /Quick actions/);
  assert.match(html, /Ask a question/);
  assert.match(html, /Create study plan/);
  assert.match(html, /Check schedule/);
  assert.match(html, /Explore glossary/);
  assert.match(html, /Upcoming classes/);
  assert.match(html, /Recent conversations/);
  assert.match(html, /Study snapshot/);
  assert.match(html, /animate-pulse/);
  assert.match(html, /aria-label="Loading"/);
});

test("dashboard renders real API data instead of placeholder counts", () => {
  const html = renderView({
    state: "ready",
    data: { sessions: [sampleSession], courses: [sampleCourse] },
  });
  assert.match(html, /Python basics/);
  assert.match(html, /What is RAG\?/);
  assert.match(html, /Python/);
  assert.match(html, /Monday, Wednesday/);
  assert.match(html, /7-9 PM/);
  assert.match(html, /Saved chat session/);
  assert.match(html, /Course with schedule data/);
  assert.match(html, /Saved plans/);
});

test("dashboard renders honest empty states when APIs return no data", () => {
  const html = renderView({
    state: "ready",
    data: { sessions: [], courses: [] },
  });
  assert.match(html, /No classes available/);
  assert.match(html, /No conversations yet/);
  assert.match(html, /Saved chat sessions/);
  assert.match(html, /Courses with schedule data/);
});

test("dashboard renders a safe error state with retry", () => {
  const html = renderView({
    state: "error",
    error: "Something went wrong. Please try again.",
    data: { sessions: [], courses: [] },
  });
  assert.match(html, /Couldn(?:'|&#x27;)t load dashboard/);
  assert.match(html, /role="alert"/);
  assert.match(html, /Try again/);
});

test("dashboard quick actions route to real pages", () => {
  const html = renderView({
    state: "ready",
    data: { sessions: [], courses: [] },
  });
  for (const href of ["/chat", "/planner", "/schedule", "/glossary"]) {
    assert.match(html, new RegExp(`href="${href}"`));
  }
});

test("dashboard uses responsive grid classes", () => {
  const html = renderView({
    state: "loading",
    data: { sessions: [], courses: [] },
  });
  assert.match(html, /grid gap-4 sm:grid-cols-2 xl:grid-cols-4/);
  assert.match(html, /grid gap-6 xl:grid-cols-\[minmax\(0,1\.2fr\)_minmax\(0,0\.8fr\)\]/);
  const clientHtml = renderToStaticMarkup(createElement(DashboardPageClient));
  assert.match(clientHtml, /Welcome back/);
});

test("home and dashboard routes render the dashboard page", () => {
  const homeSource = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
  const dashboardSource = readFileSync(new URL("../app/dashboard/page.tsx", import.meta.url), "utf8");
  for (const source of [homeSource, dashboardSource]) {
    assert.match(source, /DashboardPageClient/);
    assert.doesNotMatch(source, /PagePlaceholder/);
  }
});
