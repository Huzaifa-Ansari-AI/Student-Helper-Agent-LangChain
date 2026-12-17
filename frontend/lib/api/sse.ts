import type { ApiErrorBody, ChatStreamEvent } from "../../types/api";
import {
  apiErrorFromEnvelope,
  isApiErrorBody,
  isApiErrorEnvelope,
  toApiClientError,
} from "./errors.ts";

function parseSseBlock(block: string): { event?: string; data?: string } | null {
  const lines = block.split(/\r?\n/);
  let eventName: string | undefined;
  const dataLines: string[] = [];

  for (const line of lines) {
    if (!line || line.startsWith(":")) continue;
    if (line.startsWith("event:")) {
      eventName = line.slice(6).trim();
      continue;
    }
    if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).trimStart());
    }
  }

  if (!eventName && dataLines.length === 0) {
    return null;
  }
  return { event: eventName, data: dataLines.join("\n") };
}

function parseEventData(raw: string): unknown {
  if (!raw) return {};
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return raw;
  }
}

function normalizeStreamEvent(eventName: string | undefined, payload: unknown): ChatStreamEvent | null {
  if (typeof payload !== "object" || payload === null) {
    return null;
  }
  const record = payload as Record<string, unknown>;
  const type = typeof record.type === "string" ? record.type : eventName;

  if (type === "session" && typeof record.session_id === "string") {
    return { type: "session", session_id: record.session_id };
  }
  if (type === "assistant_delta" && typeof record.delta === "string") {
    return { type: "assistant_delta", delta: record.delta };
  }
  if (
    (type === "tool_start" || type === "tool_end" || type === "tool_error") &&
    typeof record.name === "string" &&
    typeof record.status === "string"
  ) {
    return {
      type,
      name: record.name,
      status: record.status,
      run_id: typeof record.run_id === "string" ? record.run_id : null,
      latency_ms: typeof record.latency_ms === "number" ? record.latency_ms : null,
      error_code: typeof record.error_code === "string" ? record.error_code : null,
    };
  }
  if (
    type === "final" &&
    typeof record.session_id === "string" &&
    typeof record.message === "object" &&
    record.message !== null
  ) {
    return {
      type: "final",
      session_id: record.session_id,
      message: record.message as Extract<ChatStreamEvent, { type: "final" }>["message"],
    };
  }
  if (type === "error") {
    if (isApiErrorEnvelope(record)) {
      return { type: "error", error: record.error };
    }
    if (isApiErrorBody(record.error)) {
      return { type: "error", error: record.error as ApiErrorBody };
    }
  }
  return null;
}

export async function* readSseEvents(response: Response): AsyncGenerator<ChatStreamEvent> {
  const body = response.body;
  if (!body) {
    throw toApiClientError({ code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." });
  }

  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done });
      buffer = buffer.replace(/\r\n/g, "\n");

      let boundary = buffer.indexOf("\n\n");
      while (boundary !== -1) {
        const block = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const parsed = parseSseBlock(block);
        if (parsed) {
          const payload = parseEventData(parsed.data ?? "");
          const event = normalizeStreamEvent(parsed.event, payload);
          if (event) {
            yield event;
          }
        }
        boundary = buffer.indexOf("\n\n");
      }

      if (done) {
        const trailing = parseSseBlock(buffer.trim());
        if (trailing) {
          const payload = parseEventData(trailing.data ?? "");
          const event = normalizeStreamEvent(trailing.event, payload);
          if (event) {
            yield event;
          }
        }
        break;
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export function throwForStreamError(event: Extract<ChatStreamEvent, { type: "error" }>): never {
  throw apiErrorFromEnvelope({ error: event.error });
}
