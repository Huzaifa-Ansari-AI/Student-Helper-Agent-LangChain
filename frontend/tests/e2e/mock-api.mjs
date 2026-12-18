/**
 * Local, deterministic backend stub for frontend browser smoke tests.
 * No provider calls, no secrets; all data lives in memory for one test run.
 */
import { createServer } from "node:http";

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const now = () => new Date().toISOString();

function envelope(code, message, status = 500) {
  return { status, body: { error: { code, message, details: [] } } };
}

export function createMockApi() {
  const state = {
    sessions: [],
    messages: new Map(),
    nextId: 1,
    failNextStream: false,
    failNextChat: false,
    studyPlanCalls: 0,
  };

  function newId(prefix) {
    return `${prefix}-${state.nextId++}`;
  }

  function createSession(title = "New conversation") {
    const session = {
      id: newId("session"),
      title,
      created_at: now(),
      updated_at: now(),
      last_message_preview: null,
    };
    state.sessions.push(session);
    state.messages.set(session.id, []);
    return session;
  }

  function addMessage(sessionId, role, content) {
    const message = {
      id: newId("message"),
      session_id: sessionId,
      role,
      content,
      created_at: now(),
      metadata: {},
    };
    state.messages.get(sessionId)?.push(message);
    const session = state.sessions.find((item) => item.id === sessionId);
    if (session) {
      session.updated_at = message.created_at;
      session.last_message_preview = content;
    }
    return message;
  }

  function answerFor(text) {
    if (/second session/i.test(text)) return "Second session answer.";
    return "Schedule found at 7 PM.";
  }

  function readBody(req) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      req.on("data", (chunk) => chunks.push(chunk));
      req.on("end", () => {
        try {
          resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {});
        } catch (error) {
          reject(error);
        }
      });
      req.on("error", reject);
    });
  }

  function send(res, status, body, headers = {}) {
    res.writeHead(status, { "content-type": "application/json", ...headers });
    res.end(JSON.stringify(body));
  }

  function sse(res, event, payload) {
    res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  }

  async function handleStream(req, res, payload) {
    let sessionId = payload.session_id;
    let session = state.sessions.find((item) => item.id === sessionId);
    if (!session) session = createSession();

    res.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    });

    sse(res, "session", { type: "session", session_id: session.id });
    // Give the UI a brief thinking phase before the first tool event so the
    // status transition is observable in the browser smoke test.
    await delay(200);
    sse(res, "tool_start", {
      type: "tool_start",
      name: "get_course_schedule",
      status: "started",
      run_id: "run-1",
      latency_ms: null,
      error_code: null,
    });

    if (state.failNextStream) {
      state.failNextStream = false;
      await delay(120);
      sse(res, "error", {
        type: "error",
        error: {
          code: "PROVIDER_ERROR",
          message: "Something went wrong. Please try again.",
          details: [],
        },
      });
      res.end();
      return;
    }

    await delay(160);
    const parts = ["Schedule", " found", " at 7 PM."];
    for (const delta of parts) {
      sse(res, "assistant_delta", { type: "assistant_delta", delta });
      await delay(180);
    }

    sse(res, "tool_end", {
      type: "tool_end",
      name: "get_course_schedule",
      status: "completed",
      run_id: "run-1",
      latency_ms: 540,
      error_code: null,
    });

    addMessage(session.id, "user", payload.message);
    const assistant = addMessage(session.id, "assistant", answerFor(payload.message));
    sse(res, "final", {
      type: "final",
      session_id: session.id,
      message: assistant,
    });
    res.end();
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    res.setHeader("access-control-allow-origin", req.headers.origin ?? "*");
    res.setHeader("access-control-allow-headers", "Content-Type");
    res.setHeader("access-control-allow-methods", "GET, POST, DELETE, OPTIONS");

    if (req.method === "OPTIONS") {
      res.statusCode = 204;
      res.end();
      return;
    }

    if (url.pathname === "/__control" && req.method === "POST") {
      const payload = await readBody(req);
      if (payload.failNextStream !== undefined) state.failNextStream = Boolean(payload.failNextStream);
      if (payload.failNextChat !== undefined) state.failNextChat = Boolean(payload.failNextChat);
      send(res, 200, { ok: true, ...state, messages: undefined });
      return;
    }

    const prefix = "/api/v1";
    if (!url.pathname.startsWith(prefix)) {
      const error = envelope("NOT_FOUND", "The requested resource was not found.", 404);
      send(res, error.status, error.body);
      return;
    }
    const path = url.pathname.slice(prefix.length);

    if (path === "/courses" && req.method === "GET") {
      send(res, 200, {
        success: true,
        message: "Courses loaded.",
        data: [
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
            location: null,
            notes: null,
          },
        ],
        error_code: null,
      });
      return;
    }

    if (path === "/glossary" && req.method === "GET") {
      const glossary = [
        {
          id: "agent",
          term: "Agent",
          aliases: ["ai agent", "agentic ai"],
          definition: "An LLM-based system that can use tools to complete tasks.",
          category: "AI",
          example: null,
          related_terms: ["tool", "llm"],
        },
        {
          id: "tool",
          term: "Tool",
          aliases: ["function"],
          definition: "A function an AI model can call to perform a task.",
          category: "AI",
          example: null,
          related_terms: ["agent", "llm"],
        },
        {
          id: "llm",
          term: "LLM",
          aliases: ["large language model"],
          definition: "A Large Language Model trained to understand and generate text.",
          category: "AI",
          example: null,
          related_terms: ["agent", "tool"],
        },
      ];
      const query = (url.searchParams.get("q") ?? "").trim().toLowerCase();
      const matches = query
        ? glossary.filter((item) =>
            [item.id, item.term, ...item.aliases].some((value) =>
              value.toLowerCase().includes(query),
            ),
          )
        : glossary;
      send(res, 200, {
        success: true,
        message: `${matches.length} term(s) available.`,
        data: matches,
        error_code: null,
      });
      return;
    }

    if (path === "/study-plans/generate" && req.method === "POST") {
      const payload = await readBody(req);
      const topics = Array.isArray(payload.topics)
        ? payload.topics.map((value) => String(value).trim()).filter(Boolean)
        : [];
      if (topics.length === 0) {
        const error = envelope("INVALID_INPUT", "Please provide at least one topic.", 400);
        send(res, error.status, error.body);
        return;
      }
      const hoursValues = [payload.hours_per_topic, payload.available_hours].filter(
        (value) => value !== null && value !== undefined,
      );
      for (const value of hoursValues) {
        if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
          const label = payload.hours_per_topic === value ? "Hours per topic" : "Available hours";
          const error = envelope(
            "INVALID_INPUT",
            `${label} must be a positive, finite number.`,
            400,
          );
          send(res, error.status, error.body);
          return;
        }
      }
      const perTopic =
        payload.hours_per_topic ??
        (payload.available_hours !== null && payload.available_hours !== undefined
          ? payload.available_hours / topics.length
          : 1);
      const totalHours = Number((perTopic * topics.length).toFixed(2));
      state.studyPlanCalls += 1;
      const tip =
        state.studyPlanCalls === 1
          ? payload.tip ?? "Study one topic at a time, then review it before moving on."
          : "Regenerated tip: recall each topic without notes, then check what you missed.";
      send(res, 200, {
        success: true,
        message: `Study plan created for ${topics.length} topics.`,
        data: {
          topics,
          hours_per_topic: perTopic,
          total_hours: totalHours,
          tip,
          breakdown: topics.map((topic) => ({ topic, hours: perTopic })),
          generated_at: now(),
        },
        error_code: null,
      });
      return;
    }

    if (path === "/sessions" && req.method === "GET") {
      send(res, 200, state.sessions);
      return;
    }

    if (path === "/sessions" && req.method === "POST") {
      const payload = await readBody(req);
      const session = createSession(payload.title ?? "New conversation");
      send(res, 201, session);
      return;
    }

    const sessionMatch = path.match(/^\/sessions\/([^/]+)$/);
    if (sessionMatch && req.method === "GET") {
      const session = state.sessions.find((item) => item.id === sessionMatch[1]);
      if (!session) {
        const error = envelope("NOT_FOUND", "Session not found.", 404);
        send(res, error.status, error.body);
        return;
      }
      send(res, 200, session);
      return;
    }
    if (sessionMatch && req.method === "DELETE") {
      const index = state.sessions.findIndex((item) => item.id === sessionMatch[1]);
      if (index === -1) {
        const error = envelope("NOT_FOUND", "Session not found.", 404);
        send(res, error.status, error.body);
        return;
      }
      state.sessions.splice(index, 1);
      state.messages.delete(sessionMatch[1]);
      send(res, 200, { deleted: true });
      return;
    }

    const messagesMatch = path.match(/^\/sessions\/([^/]+)\/messages$/);
    if (messagesMatch && req.method === "GET") {
      send(res, 200, state.messages.get(messagesMatch[1]) ?? []);
      return;
    }

    if (path === "/chat/stream" && req.method === "POST") {
      await handleStream(req, res, await readBody(req));
      return;
    }

    if (path === "/chat" && req.method === "POST") {
      const payload = await readBody(req);
      if (state.failNextChat) {
        state.failNextChat = false;
        const error = envelope("PROVIDER_ERROR", "Something went wrong. Please try again.");
        send(res, error.status, error.body);
        return;
      }
      let session = state.sessions.find((item) => item.id === payload.session_id);
      if (!session) session = createSession();
      addMessage(session.id, "user", payload.message);
      const assistant = addMessage(session.id, "assistant", answerFor(payload.message));
      send(res, 200, { session_id: session.id, message: assistant, tool_events: [] });
      return;
    }

    if (path === "/chat/regenerate" && req.method === "POST") {
      const payload = await readBody(req);
      const items = state.messages.get(payload.session_id) ?? [];
      const index = payload.message_id
        ? items.findIndex((item) => item.id === payload.message_id)
        : items.findLastIndex((item) => item.role === "assistant");
      const target = items[index];
      if (!target || target.role !== "assistant") {
        const error = envelope("NOT_FOUND", "Assistant message not found.", 404);
        send(res, error.status, error.body);
        return;
      }
      target.content = "Regenerated answer.";
      target.created_at = now();
      const session = state.sessions.find((item) => item.id === payload.session_id);
      if (session) session.last_message_preview = target.content;
      send(res, 200, {
        session_id: payload.session_id,
        message: target,
        tool_events: [],
      });
      return;
    }

    const error = envelope("NOT_FOUND", "The requested resource was not found.", 404);
    send(res, error.status, error.body);
  });

  return {
    state,
    listen: (port) =>
      new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, "127.0.0.1", () => resolve(server));
      }),
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(resolve);
      }),
  };
}
