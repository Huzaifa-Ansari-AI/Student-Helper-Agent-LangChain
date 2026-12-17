import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { getStatusLabel, reduceToolStatusChips, statusForStreamEvent } from "../lib/chat/stream.ts";
import { ToolStatusIndicator } from "../components/chat/tool-status-indicator.ts";

test("stream status mapping covers thinking/tool/processing/generating/final/error", () => {
  assert.deepEqual(statusForStreamEvent({ type: "session", session_id: "s1" }), { status: "thinking", activeToolName: null });
  assert.deepEqual(statusForStreamEvent({ type: "tool_start", name: "get_course_schedule", status: "started", run_id: "r1", latency_ms: null, error_code: null }), { status: "using_tool", activeToolName: "get_course_schedule" });
  assert.deepEqual(statusForStreamEvent({ type: "tool_end", name: "get_course_schedule", status: "completed", run_id: "r1", latency_ms: 1, error_code: null }), { status: "processing", activeToolName: null });
  assert.deepEqual(statusForStreamEvent({ type: "assistant_delta", delta: "Hi" }), { status: "generating", activeToolName: null });
  assert.deepEqual(statusForStreamEvent({ type: "final", session_id: "s1", message: { id: "m1", session_id: "s1", role: "assistant", content: "Hi", created_at: "2026-01-01T00:00:00Z", metadata: {} } }), { status: "idle", activeToolName: null });
  assert.deepEqual(statusForStreamEvent({ type: "error", error: { code: "INTERNAL_ERROR", message: "x", details: [] } }), { status: "error", activeToolName: null });
});

test("tool chips reduce by run id and remain user-safe", () => {
  let chips = [];
  chips = reduceToolStatusChips(chips, { type: "tool_start", name: "get_term_definition", status: "started", run_id: "run-1", latency_ms: null, error_code: null });
  chips = reduceToolStatusChips(chips, { type: "tool_end", name: "get_term_definition", status: "completed", run_id: "run-1", latency_ms: 10, error_code: null });
  assert.equal(chips.length, 1);
  assert.equal(chips[0].status, "completed");
  assert.equal(chips[0].label, "glossary lookup");
  assert.match(getStatusLabel("using_tool", "get_course_schedule"), /course schedule/i);
});

test("ToolStatusIndicator renders live status and safe chip labels", () => {
  const html = renderToStaticMarkup(createElement(ToolStatusIndicator, {
    label: "Using tool: course schedule...",
    chips: [
      { id: "1", name: "get_course_schedule", label: "course schedule", status: "started" },
      { id: "2", name: "calculate_study_hours", label: "study calculator", status: "completed" },
    ],
  }));
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /Using tool: course schedule/);
  assert.match(html, /Using course schedule/);
  assert.match(html, /study calculator ready/);
  assert.doesNotMatch(html, /run_id|error_code|GOOGLE_API_KEY/);
});
