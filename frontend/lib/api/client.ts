import type {
  ChatRegenerateRequest,
  ChatRequest,
  ChatResponse,
  ChatStreamEvent,
  CourseListResult,
  CourseScheduleResult,
  DeleteSessionResponse,
  GlossaryListResult,
  GlossaryTermResult,
  HealthResponse,
  SessionCreateRequest,
  SessionResponse,
  ChatMessageResponse,
  StudyPlanGenerateRequest,
  StudyPlanResult,
} from "../../types/api";
import { toApiClientError } from "./errors.ts";
import { postForSse, requestJson } from "./http.ts";
import { readSseEvents, throwForStreamError } from "./sse.ts";

export interface ChatTurnResult {
  sessionId: string;
  message: ChatMessageResponse | null;
  toolEvents: Array<
    Extract<ChatStreamEvent, { type: "tool_start" | "tool_end" | "tool_error" }>
  >;
  assistantText: string;
  terminalEvent: "final" | "error";
  rawEvents: ChatStreamEvent[];
}

export interface StreamChatOptions {
  signal?: AbortSignal;
  onEvent?: (event: ChatStreamEvent) => void;
  fallbackToNonStreaming?: boolean;
}

async function streamChatOnce(
  payload: ChatRequest,
  options: Omit<StreamChatOptions, "fallbackToNonStreaming"> = {},
): Promise<ChatTurnResult> {
  const response = await postForSse("/chat/stream", payload, { signal: options.signal });
  const rawEvents: ChatStreamEvent[] = [];
  const toolEvents: ChatTurnResult["toolEvents"] = [];
  let sessionId = payload.session_id ?? "";
  let assistantText = "";
  let finalMessage: ChatMessageResponse | null = null;

  for await (const event of readSseEvents(response)) {
    rawEvents.push(event);
    options.onEvent?.(event);

    if (event.type === "session") {
      sessionId = event.session_id;
      continue;
    }
    if (event.type === "assistant_delta") {
      assistantText += event.delta;
      continue;
    }
    if (event.type === "tool_start" || event.type === "tool_end" || event.type === "tool_error") {
      toolEvents.push(event);
      continue;
    }
    if (event.type === "error") {
      throwForStreamError(event);
    }
    if (event.type === "final") {
      sessionId = event.session_id;
      finalMessage = event.message;
      assistantText = event.message.content || assistantText;
      return {
        sessionId,
        message: finalMessage,
        toolEvents,
        assistantText,
        terminalEvent: "final",
        rawEvents,
      };
    }
  }

  throw toApiClientError({
    code: "INTERNAL_ERROR",
    message: "Something went wrong. Please try again.",
  });
}

export const apiClient = {
  getHealth(signal?: AbortSignal): Promise<HealthResponse> {
    return requestJson<HealthResponse>("/health", { method: "GET", signal });
  },

  listSessions(signal?: AbortSignal): Promise<SessionResponse[]> {
    return requestJson<SessionResponse[]>("/sessions", { method: "GET", signal });
  },

  createSession(
    payload: SessionCreateRequest = {},
    signal?: AbortSignal,
  ): Promise<SessionResponse> {
    return requestJson<SessionResponse>("/sessions", { method: "POST", body: payload, signal });
  },

  getSession(sessionId: string, signal?: AbortSignal): Promise<SessionResponse> {
    return requestJson<SessionResponse>(`/sessions/${encodeURIComponent(sessionId)}`, {
      method: "GET",
      signal,
    });
  },

  getSessionMessages(sessionId: string, signal?: AbortSignal): Promise<ChatMessageResponse[]> {
    return requestJson<ChatMessageResponse[]>(
      `/sessions/${encodeURIComponent(sessionId)}/messages`,
      { method: "GET", signal },
    );
  },

  deleteSession(sessionId: string, signal?: AbortSignal): Promise<DeleteSessionResponse> {
    return requestJson<DeleteSessionResponse>(`/sessions/${encodeURIComponent(sessionId)}`, {
      method: "DELETE",
      signal,
    });
  },

  sendChat(payload: ChatRequest, signal?: AbortSignal): Promise<ChatResponse> {
    return requestJson<ChatResponse>("/chat", {
      method: "POST",
      body: payload,
      signal,
      timeoutMs: 30000,
    });
  },

  regenerateChat(
    payload: ChatRegenerateRequest,
    signal?: AbortSignal,
  ): Promise<ChatResponse> {
    return requestJson<ChatResponse>("/chat/regenerate", {
      method: "POST",
      body: payload,
      signal,
      timeoutMs: 30000,
    });
  },

  async streamChat(payload: ChatRequest, options: StreamChatOptions = {}): Promise<ChatTurnResult> {
    try {
      return await streamChatOnce(payload, options);
    } catch (error) {
      if (options.fallbackToNonStreaming === false) {
        throw toApiClientError(error);
      }
      const fallback = await this.sendChat(payload, options.signal);
      options.onEvent?.({ type: "session", session_id: fallback.session_id });
      if (fallback.message.content) {
        options.onEvent?.({ type: "assistant_delta", delta: fallback.message.content });
      }
      for (const toolEvent of fallback.tool_events) {
        if (
          toolEvent.event_type === "tool_start" ||
          toolEvent.event_type === "tool_end" ||
          toolEvent.event_type === "tool_error"
        ) {
          options.onEvent?.({
            type: toolEvent.event_type,
            name: toolEvent.name,
            status: toolEvent.status,
            run_id: toolEvent.run_id,
            latency_ms: toolEvent.latency_ms,
            error_code: toolEvent.error_code,
          });
        }
      }
      options.onEvent?.({
        type: "final",
        session_id: fallback.session_id,
        message: fallback.message,
      });
      return {
        sessionId: fallback.session_id,
        message: fallback.message,
        toolEvents: fallback.tool_events.flatMap((event) => {
          if (
            event.event_type !== "tool_start" &&
            event.event_type !== "tool_end" &&
            event.event_type !== "tool_error"
          ) {
            return [];
          }
          return [
            {
              type: event.event_type,
              name: event.name,
              status: event.status,
              run_id: event.run_id,
              latency_ms: event.latency_ms,
              error_code: event.error_code,
            },
          ];
        }),
        assistantText: fallback.message.content,
        terminalEvent: "final",
        rawEvents: [],
      };
    }
  },

  listCourses(signal?: AbortSignal): Promise<CourseListResult> {
    return requestJson<CourseListResult>("/courses", { method: "GET", signal });
  },

  getCourse(courseId: string, signal?: AbortSignal): Promise<CourseScheduleResult> {
    return requestJson<CourseScheduleResult>(`/courses/${encodeURIComponent(courseId)}`, {
      method: "GET",
      signal,
    });
  },

  listGlossary(query?: string, signal?: AbortSignal): Promise<GlossaryListResult> {
    return requestJson<GlossaryListResult>(
      "/glossary",
      { method: "GET", signal },
      query ? { q: query } : undefined,
    );
  },

  getGlossaryTerm(term: string, signal?: AbortSignal): Promise<GlossaryTermResult> {
    return requestJson<GlossaryTermResult>(`/glossary/${encodeURIComponent(term)}`, {
      method: "GET",
      signal,
    });
  },

  generateStudyPlan(
    payload: StudyPlanGenerateRequest,
    signal?: AbortSignal,
  ): Promise<StudyPlanResult> {
    return requestJson<StudyPlanResult>("/study-plans/generate", {
      method: "POST",
      body: payload,
      signal,
      timeoutMs: 30000,
    });
  },
};

export type ApiClient = typeof apiClient;
