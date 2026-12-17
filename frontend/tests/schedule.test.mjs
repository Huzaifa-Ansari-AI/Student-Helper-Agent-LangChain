import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { SchedulePageClient, ScheduleView, filterCourses } from "../components/schedule/schedule-page.ts";

const sampleCourses = [
  {
    id: "python",
    course_name: "Python",
    aliases: ["py"],
    days: ["Monday", "Wednesday"],
    time: "7-9 PM",
    location: null,
    notes: null,
  },
  {
    id: "langchain",
    course_name: "LangChain",
    aliases: ["lc"],
    days: ["Saturday"],
    time: "3-6 PM",
    location: "Room 2",
    notes: "Bring laptop.",
  },
];

function renderView(props) {
  return renderToStaticMarkup(
    createElement(ScheduleView, {
      state: "ready",
      error: null,
      courses: sampleCourses,
      query: "",
      onQueryChange: () => {},
      onRetry: () => {},
      ...props,
    }),
  );
}

test("schedule renders loading skeletons and key sections", () => {
  const html = renderView({ state: "loading", courses: [] });
  assert.match(html, /Course schedule/);
  assert.match(html, /Search courses/);
  assert.match(html, /Loading courses/);
  assert.match(html, /animate-pulse/);
});

test("schedule renders real course details from API data", () => {
  const html = renderView({ state: "ready" });
  assert.match(html, /Python/);
  assert.match(html, /Monday, Wednesday/);
  assert.match(html, /7-9 PM/);
  assert.match(html, /LangChain/);
  assert.match(html, /Saturday/);
  assert.match(html, /3-6 PM/);
  assert.match(html, /Room 2/);
  assert.match(html, /Bring laptop\./);
  assert.match(html, /Weekly overview/);
  assert.match(html, /2 courses/);
});

test("schedule search filters results by name, alias, day, or time", () => {
  const html = renderView({ query: "python" });
  assert.match(html, /Python/);
  assert.doesNotMatch(html, /LangChain/);
  assert.match(html, /1 course/);

  assert.equal(filterCourses(sampleCourses, "lc").length, 1);
  assert.equal(filterCourses(sampleCourses, "saturday").length, 1);
  assert.equal(filterCourses(sampleCourses, "3-6").length, 1);
  assert.equal(filterCourses(sampleCourses, "  PY  ").length, 1);
});

test("schedule shows an empty state for unknown query", () => {
  const html = renderView({ query: "biology" });
  assert.match(html, /No matching courses/);
  assert.match(html, /biology/);
  assert.doesNotMatch(html, /Weekly overview/);
});

test("schedule shows honest empty and error states", () => {
  const emptyHtml = renderView({ state: "ready", courses: [], query: "" });
  assert.match(emptyHtml, /No courses available/);

  const errorHtml = renderView({
    state: "error",
    error: "Something went wrong. Please try again.",
    courses: [],
  });
  assert.match(errorHtml, /Couldn(?:'|&#x27;)t load schedule/);
  assert.match(errorHtml, /role="alert"/);
  assert.match(errorHtml, /Try again/);
});

test("schedule route renders the real page and client component", () => {
  const source = readFileSync(new URL("../app/schedule/page.tsx", import.meta.url), "utf8");
  assert.match(source, /SchedulePageClient/);
  assert.doesNotMatch(source, /PagePlaceholder/);
  const clientHtml = renderToStaticMarkup(createElement(SchedulePageClient));
  assert.match(clientHtml, /Course schedule/);
});
