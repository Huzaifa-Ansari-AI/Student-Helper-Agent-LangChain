import assert from "node:assert/strict";
import test from "node:test";

import { apiClient } from "../lib/api/client.ts";
import { buildApiUrl, getApiBaseUrl } from "../lib/api/config.ts";
import { ApiClientError, getSafeErrorMessage, toApiClientError } from "../lib/api/errors.ts";
import { readSseEvents } from "../lib/api/sse.ts";

function jsonResponse(body, init = {}) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

function sseResponse(chunks) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { "content-type": "text/event-stream" },
  });
}

test("API base URL uses env config and trims trailing slash", () => {
  const original = process.env.NEXT_PUBLIC_API_BASE_URL;
  delete process.env.NEXT_PUBLIC_API_BASE_URL;
  assert.equal(getApiBaseUrl(), "http://127.0.0.1:8000/api/v1");
  assert.equal(buildApiUrl("/health"), "http://127.0.0.1:8000/api/v1/health");

  process.env.NEXT_PUBLIC_API_BASE_URL = "https://example.test/api/v1///";
  assert.equal(getApiBaseUrl(), "https://example.test/api/v1");
  assert.equal(
    buildApiUrl("courses/python 101", { q: "ai", empty: "", skip: null }),
    "https://example.test/api/v1/courses/python%20101?q=ai",
  );

  if (original === undefined) delete process.env.NEXT_PUBLIC_API_BASE_URL;
  else process.env.NEXT_PUBLIC_API_BASE_URL = original;
});

test("error envelope maps backend codes to safe user messages", () => {
  const err = new ApiClientError({
    code: "VALIDATION_ERROR",
    message: "raw backend detail",
    status: 400,
    details: [{ location: "body.message", code: "invalid" }],
  });
  assert.equal(err.safeMessage, "Please check your input and try again.");
  assert.equal(err.message, "Please check your input and try again.");
  assert.equal(err.status, 400);

  const unknown = toApiClientError({ nope: true });
  assert.equal(unknown.code, "UNKNOWN_ERROR");
  assert.equal(unknown.safeMessage, "Something went wrong. Please try again.");

  const network = toApiClientError(new TypeError("Failed to fetch"));
  assert.equal(network.code, "NETWORK_ERROR");
  assert.match(network.safeMessage, /unable to reach/i);

  assert.equal(getSafeErrorMessage("NOT_FOUND", "fallback"), "The requested item was not found.");
});

test("API client methods call expected endpoints and payloads", async () => {
  const original = process.env.NEXT_PUBLIC_API_BASE_URL;
  process.env.NEXT_PUBLIC_API_BASE_URL = "http://api.test/api/v1";
  const calls = [];
  const queue = [
    jsonResponse({ status: "ok", service: "student-helper-agent" }),
    jsonResponse([{ id: "s1", title: "A", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z", last_message_preview: null }]),
    jsonResponse({ id: "s2", title: "New", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z", last_message_preview: null }, { status: 201 }),
    jsonResponse({ id: "s2", title: "New", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z", last_message_preview: null }),
    jsonResponse([]),
    jsonResponse({ deleted: true }),
    jsonResponse({ session_id: "s2", message: { id: "m1", session_id: "s2", role: "assistant", content: "Hi", created_at: "2026-01-01T00:00:00Z", metadata: {} }, tool_events: [] }),
    jsonResponse({ session_id: "s2", message: { id: "m1", session_id: "s2", role: "assistant", content: "New answer", created_at: "2026-01-01T00:00:00Z", metadata: {} }, tool_events: [] }),
    jsonResponse({ success: true, message: "ok", data: [], error_code: null }),
    jsonResponse({ success: true, message: "ok", data: { id: "python", course_name: "Python", aliases: [], days: "Mon", time: "10:00", location: null, notes: null }, error_code: null }),
    jsonResponse({ success: true, message: "ok", data: [], error_code: null }),
    jsonResponse({ success: true, message: "ok", data: { id: "rag", term: "RAG", aliases: [], definition: "def", category: null, example: null, related_terms: [] }, error_code: null }),
    jsonResponse({ success: true, message: "ok", data: { topics: ["A"], hours_per_topic: 1, total_hours: 1, tip: "t", breakdown: null, generated_at: null }, error_code: null }),
  ];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method, body: init.body, accept: init.headers?.Accept ?? init.headers?.accept });
    const next = queue.shift();
    assert.ok(next, "unexpected fetch call");
    return next;
  };

  await apiClient.getHealth();
  await apiClient.listSessions();
  await apiClient.createSession({ title: "New" });
  await apiClient.getSession("s2");
  await apiClient.getSessionMessages("s2");
  await apiClient.deleteSession("s2");
  await apiClient.sendChat({ session_id: "s2", message: "hello" });
  const regenerated = await apiClient.regenerateChat({ session_id: "s2", message_id: "m1" });
  await apiClient.listCourses();
  await apiClient.getCourse("Python 101");
  await apiClient.listGlossary("agent");
  await apiClient.getGlossaryTerm("RAG");
  await apiClient.generateStudyPlan({ topics: ["Math"], hours_per_topic: 1 });

  assert.deepEqual(calls.map((c) => [c.method, c.url]), [
    ["GET", "http://api.test/api/v1/health"],
    ["GET", "http://api.test/api/v1/sessions"],
    ["POST", "http://api.test/api/v1/sessions"],
    ["GET", "http://api.test/api/v1/sessions/s2"],
    ["GET", "http://api.test/api/v1/sessions/s2/messages"],
    ["DELETE", "http://api.test/api/v1/sessions/s2"],
    ["POST", "http://api.test/api/v1/chat"],
    ["POST", "http://api.test/api/v1/chat/regenerate"],
    ["GET", "http://api.test/api/v1/courses"],
    ["GET", "http://api.test/api/v1/courses/Python%20101"],
    ["GET", "http://api.test/api/v1/glossary?q=agent"],
    ["GET", "http://api.test/api/v1/glossary/RAG"],
    ["POST", "http://api.test/api/v1/study-plans/generate"],
  ]);
  assert.equal(JSON.parse(calls[2].body).title, "New");
  assert.equal(JSON.parse(calls[6].body).message, "hello");
  assert.equal(JSON.parse(calls[7].body).message_id, "m1");
  assert.equal(JSON.parse(calls[12].body).hours_per_topic, 1);
  assert.equal(regenerated.message.content, "New answer");

  if (original === undefined) delete process.env.NEXT_PUBLIC_API_BASE_URL;
  else process.env.NEXT_PUBLIC_API_BASE_URL = original;
});

test("API client maps standard error envelopes to safe ApiClientError", async () => {
  const original = process.env.NEXT_PUBLIC_API_BASE_URL;
  process.env.NEXT_PUBLIC_API_BASE_URL = "http://api.test/api/v1";
  globalThis.fetch = async () =>
    jsonResponse(
      { error: { code: "NOT_FOUND", message: "missing", details: [] } },
      { status: 404 },
    );

  await assert.rejects(
    () => apiClient.getCourse("missing"),
    (error) => {
      assert.ok(error instanceof ApiClientError);
      assert.equal(error.code, "NOT_FOUND");
      assert.equal(error.status, 404);
      assert.equal(error.safeMessage, "The requested item was not found.");
      return true;
    },
  );

  if (original === undefined) delete process.env.NEXT_PUBLIC_API_BASE_URL;
  else process.env.NEXT_PUBLIC_API_BASE_URL = original;
});

test("SSE reader parses ordered chat events and terminal errors", async () => {
  const response = sseResponse([
    'event: session\ndata: {"session_id":"s1"}\n\n',
    'event: tool_start\ndata: {"name":"course_lookup","status":"started","run_id":"r1","latency_ms":null,"error_code":null}\n\n',
    'event: assistant_delta\ndata: {"delta":"Hello"}\n\n',
    'event: final\ndata: {"session_id":"s1","message":{"id":"m1","session_id":"s1","role":"assistant","content":"Hello","created_at":"2026-01-01T00:00:00Z","metadata":{}}}\n\n',
  ]);

  const events = [];
  for await (const event of readSseEvents(response)) {
    events.push(event);
  }

  assert.deepEqual(events.map((e) => e.type), ["session", "tool_start", "assistant_delta", "final"]);
  assert.equal(events[3].session_id, "s1");
  assert.equal(events[3].message.content, "Hello");
});

test("streamChat falls back to non-streaming when streaming transport fails", async () => {
  const original = process.env.NEXT_PUBLIC_API_BASE_URL;
  process.env.NEXT_PUBLIC_API_BASE_URL = "http://api.test/api/v1";
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push(String(url));
    if (String(url).endsWith("/chat/stream")) {
      throw new TypeError("network down");
    }
    return jsonResponse({
      session_id: "s9",
      message: { id: "m9", session_id: "s9", role: "assistant", content: "Fallback answer", created_at: "2026-01-01T00:00:00Z", metadata: {} },
      tool_events: [{ event_type: "tool_start", name: "x", status: "started", run_id: "r1", latency_ms: null, error_code: null }],
    });
  };

  const seen = [];
  const result = await apiClient.streamChat({ message: "hi" }, { onEvent: (e) => seen.push(e.type) });

  assert.deepEqual(calls, ["http://api.test/api/v1/chat/stream", "http://api.test/api/v1/chat"]);
  assert.equal(result.sessionId, "s9");
  assert.equal(result.message.content, "Fallback answer");
  assert.deepEqual(seen, ["session", "assistant_delta", "tool_start", "final"]);

  if (original === undefined) delete process.env.NEXT_PUBLIC_API_BASE_URL;
  else process.env.NEXT_PUBLIC_API_BASE_URL = original;
});

test("streamChat surfaces terminal SSE error events as safe ApiClientError", async () => {
  const original = process.env.NEXT_PUBLIC_API_BASE_URL;
  process.env.NEXT_PUBLIC_API_BASE_URL = "http://api.test/api/v1";
  globalThis.fetch = async () =>
    sseResponse([
      'event: session\ndata: {"session_id":"s1"}\n\n',
      'event: error\ndata: {"error":{"code":"PROVIDER_ERROR","message":"bad","details":[]}}\n\n',
    ]);

  await assert.rejects(
    () => apiClient.streamChat({ message: "hi" }, { fallbackToNonStreaming: false }),
    (error) => {
      assert.ok(error instanceof ApiClientError);
      assert.equal(error.code, "PROVIDER_ERROR");
      assert.equal(error.safeMessage, "Something went wrong. Please try again.");
      return true;
    },
  );

  if (original === undefined) delete process.env.NEXT_PUBLIC_API_BASE_URL;
  else process.env.NEXT_PUBLIC_API_BASE_URL = original;
});

test("GET requests retry transient failures", async () => {
  const original = process.env.NEXT_PUBLIC_API_BASE_URL;
  process.env.NEXT_PUBLIC_API_BASE_URL = "http://api.test/api/v1";
  let attempts = 0;
  globalThis.fetch = async () => {
    attempts += 1;
    if (attempts === 1) {
      return jsonResponse({ error: { code: "INTERNAL_ERROR", message: "oops", details: [] } }, { status: 503 });
    }
    return jsonResponse({ status: "ok", service: "student-helper-agent" });
  };

  const result = await apiClient.getHealth();
  assert.equal(result.status, "ok");
  assert.equal(attempts, 2);

  if (original === undefined) delete process.env.NEXT_PUBLIC_API_BASE_URL;
  else process.env.NEXT_PUBLIC_API_BASE_URL = original;
});
