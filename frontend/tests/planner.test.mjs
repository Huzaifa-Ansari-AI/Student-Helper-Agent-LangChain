import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { PreferencesProvider } from "../components/preferences/preferences-provider.ts";
import {
  PlannerPageClient,
  PlannerView,
  parseTopics,
  planToText,
  validatePlannerInput,
} from "../components/planner/planner-page.ts";

const samplePlan = {
  topics: ["Python", "LangChain"],
  hours_per_topic: 2,
  total_hours: 4,
  tip: "Study one topic at a time, then review it before moving on.",
  breakdown: [
    { topic: "Python", hours: 2 },
    { topic: "LangChain", hours: 2 },
  ],
  generated_at: null,
};

function renderView(props) {
  return renderToStaticMarkup(
    createElement(PlannerView, {
      state: "ready",
      error: null,
      plan: samplePlan,
      topicsText: "Python\nLangChain",
      hoursValue: "2",
      hourMode: "per-topic",
      errors: {},
      copied: false,
      onTopicsChange: () => {},
      onHoursChange: () => {},
      onHourModeChange: () => {},
      onGenerate: () => {},
      onRegenerate: () => {},
      onCopy: () => {},
      ...props,
    }),
  );
}

test("planner renders loading and honest idle states", () => {
  const loading = renderView({ state: "loading", plan: null });
  assert.match(loading, /Study planner/);
  assert.match(loading, /Generating study plan/);
  assert.match(loading, /animate-pulse/);

  const idle = renderView({ state: "idle", plan: null });
  assert.match(idle, /No plan yet/);
  assert.match(idle, /Generate plan/);
});

test("planner renders real validated plan details", () => {
  const html = renderView();
  assert.match(html, /Your study plan/);
  assert.match(html, /1\. Python/);
  assert.match(html, /2\. LangChain/);
  assert.match(html, /2 hours/g);
  assert.match(html, /4 hours total/);
  assert.match(html, /Study one topic at a time, then review it before moving on\./);
  assert.match(html, /Plan ready/);
  assert.match(html, /Copy plan/);
  assert.match(html, /Regenerate plan/);
  assert.match(html, /Saving plans is not available yet/);
});

test("planner parses topic input and validates hours before calling the backend", () => {
  assert.deepEqual(parseTopics("Python\nLangChain, RAG"), ["Python", "LangChain", "RAG"]);
  assert.deepEqual(parseTopics("  \n , "), []);

  assert.match(validatePlannerInput("", "", "per-topic").topics, /Add at least one topic/);
  assert.match(
    validatePlannerInput("Python", "-1", "per-topic").hours,
    /Hours per topic must be greater than 0 and at most 24/,
  );
  assert.match(
    validatePlannerInput("Python", "600", "total").hours,
    /Total hours must be greater than 0 and at most 480/,
  );
  assert.match(validatePlannerInput("x".repeat(51).split("").join("\n"), "", "per-topic").topics, /at most 50 topics/);
  assert.match(validatePlannerInput("x".repeat(201), "", "per-topic").topics, /200 characters or fewer/);
  assert.deepEqual(validatePlannerInput("Python", "2", "per-topic"), {});
  assert.deepEqual(validatePlannerInput("Python", "", "per-topic"), {});
});

test("planner shows inline validation errors with accessible wiring", () => {
  const html = renderView({
    plan: null,
    errors: {
      topics: "Add at least one topic.",
      hours: "Hours per topic must be greater than 0 and at most 24.",
    },
  });
  assert.match(html, /Add at least one topic\./);
  assert.match(html, /Hours per topic must be greater than 0 and at most 24\./);
  assert.match(html, /id="planner-topics-error" role="alert"/);
  assert.match(html, /id="planner-hours-error" role="alert"/);
  assert.match(html, /aria-invalid="true"/);
});

test("planner error state shows a safe retry action", () => {
  const html = renderView({
    state: "error",
    error: "Unable to reach the server. Please try again.",
    plan: null,
  });
  assert.match(html, /Couldn(?:'|&#x27;)t generate plan/);
  assert.match(html, /Unable to reach the server\. Please try again\./);
  assert.match(html, /role="alert"/);
  assert.match(html, /Try again/);
});

test("planner copy text includes ordered topics, total, and tip", () => {
  const text = planToText(samplePlan);
  assert.match(text, /^Study plan\n/);
  assert.match(text, /1\. Python — 2 hours/);
  assert.match(text, /2\. LangChain — 2 hours/);
  assert.match(text, /Total: 4 hours/);
  assert.match(text, /Tip: Study one topic at a time/);
});

test("planner route renders the real page and client component", () => {
  const source = readFileSync(new URL("../app/planner/page.tsx", import.meta.url), "utf8");
  assert.match(source, /PlannerPageClient/);
  assert.doesNotMatch(source, /PagePlaceholder/);
  const clientHtml = renderToStaticMarkup(
    createElement(PreferencesProvider, null, createElement(PlannerPageClient)),
  );
  assert.match(clientHtml, /Study planner/);
  assert.match(clientHtml, /No plan yet/);
});

test("planner client calls the typed API with cancellation and supports copy", () => {
  const source = readFileSync(
    new URL("../components/planner/planner-page.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /generateStudyPlan\(payload, controller\.signal\)/);
  assert.match(source, /controllerRef\.current\?\.abort\(\)/);
  assert.match(source, /navigator\.clipboard\.writeText\(planToText\(plan\)\)/);
  assert.match(source, /onRegenerate: \(\) => void generate\(\)/);
  assert.match(source, /const \{ defaultStudyHours \} = usePreferences\(\)/);
  assert.match(source, /hoursValue\.trim\(\) \? Number\(hoursValue\) : defaultStudyHours/);
});
