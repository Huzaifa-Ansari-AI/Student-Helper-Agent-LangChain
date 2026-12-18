"use client";

import {
  createElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { apiClient } from "../../lib/api/client.ts";
import { toApiClientError } from "../../lib/api/errors.ts";
import type { ChatMessageResponse, ChatRequest, ChatStreamEvent, SessionResponse } from "../../types/api.ts";
import { sessionDisplayTitle } from "../../lib/chat/format.ts";
import {
  getStatusLabel,
  reduceToolStatusChips,
  statusForStreamEvent,
  type ChatStreamStatus,
  type ToolStatusChip,
} from "../../lib/chat/stream.ts";
import { cn } from "../../lib/utils.ts";
import { usePreferences } from "../preferences/preferences-provider.ts";
import { Button } from "../ui/button.ts";
import { Dialog } from "../ui/dialog.ts";
import { EmptyState } from "../ui/empty-state.ts";
import { ErrorState } from "../ui/error-state.ts";
import { Skeleton } from "../ui/skeleton.ts";
import { MessageBubble } from "./message-bubble.ts";
import { MessageComposer } from "./message-composer.ts";
import { ToolStatusIndicator } from "./tool-status-indicator.ts";

const SUGGESTED_PROMPTS = [
  "When is my next Python class?",
  "What does RAG mean?",
  "Create a 5-hour study plan for Python, SQL, and statistics.",
  "How many total study hours are 3 topics at 2 hours each?",
] as const;

type LoadState = "idle" | "loading" | "ready" | "error";

type PendingSend = {
  text: string;
  targetSessionId: string | null;
};

type FailedRegenerate = {
  sessionId: string;
  assistantId: string;
};

function sortSessions(items: SessionResponse[]): SessionResponse[] {
  return [...items].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

function upsertSession(items: SessionResponse[], next: SessionResponse): SessionResponse[] {
  const found = items.some((item) => item.id === next.id);
  const merged = found ? items.map((item) => (item.id === next.id ? next : item)) : [next, ...items];
  return sortSessions(merged);
}

function makeTempMessage(
  sessionId: string,
  role: "user" | "assistant",
  content: string,
  pending = true,
): ChatMessageResponse {
  return {
    id: `temp-${role}-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    session_id: sessionId,
    role,
    content,
    created_at: new Date().toISOString(),
    metadata: pending ? { pending: true } : {},
  };
}

function formatSessionTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(date);
}

export function ChatWorkspace() {
  const [sessions, setSessions] = useState<SessionResponse[]>([]);
  const [sessionsState, setSessionsState] = useState<LoadState>("loading");
  const [sessionsError, setSessionsError] = useState<string | null>(null);

  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageResponse[]>([]);
  const [messagesState, setMessagesState] = useState<LoadState>("ready");
  const [messagesError, setMessagesError] = useState<string | null>(null);

  const [composerValue, setComposerValue] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);

  const [streamStatus, setStreamStatus] = useState<ChatStreamStatus>("idle");
  const [toolChips, setToolChips] = useState<ToolStatusChip[]>([]);
  const [lastFailedSend, setLastFailedSend] = useState<PendingSend | null>(null);
  const [lastFailedRegenerate, setLastFailedRegenerate] = useState<FailedRegenerate | null>(null);

  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [pendingScrollToBottom, setPendingScrollToBottom] = useState(false);
  const [pendingDeleteSessionId, setPendingDeleteSessionId] = useState<string | null>(null);
  const [deletingSession, setDeletingSession] = useState(false);
  const [deleteSessionError, setDeleteSessionError] = useState<string | null>(null);

  const messagesRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const activeSessionIdRef = useRef<string | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const sendingRef = useRef(false);
  const { showToolStatus } = usePreferences();

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
    };
  }, []);

  const activeSession = useMemo(
    () => sessions.find((session) => session.id === activeSessionId) ?? null,
    [sessions, activeSessionId],
  );

  const refreshSessions = useCallback(async () => {
    setSessionsState("loading");
    setSessionsError(null);
    try {
      const items = await apiClient.listSessions();
      setSessions(sortSessions(items));
      setSessionsState("ready");
    } catch (error) {
      setSessionsState("error");
      setSessionsError(toApiClientError(error).safeMessage);
    }
  }, []);

  const loadMessages = useCallback(async (sessionId: string) => {
    setMessagesState("loading");
    setMessagesError(null);
    try {
      const items = await apiClient.getSessionMessages(sessionId);
      if (activeSessionIdRef.current !== sessionId) return;
      setMessages(items);
      setMessagesState("ready");
      setPendingScrollToBottom(true);
    } catch (error) {
      if (activeSessionIdRef.current !== sessionId) return;
      setMessagesState("error");
      setMessagesError(toApiClientError(error).safeMessage);
    }
  }, []);

  useEffect(() => {
    void refreshSessions();
  }, [refreshSessions]);

  useEffect(() => {
    if (!activeSessionId) {
      setMessages([]);
      setMessagesState("ready");
      setMessagesError(null);
      return;
    }
    // A first send resolves its session id mid-stream; reloading history here
    // would discard the optimistic messages receiving stream deltas.
    if (sendingRef.current) return;
    void loadMessages(activeSessionId);
  }, [activeSessionId, loadMessages]);

  const isNearBottom = useCallback(() => {
    const container = messagesRef.current;
    if (!container) return true;
    const remaining = container.scrollHeight - container.scrollTop - container.clientHeight;
    return remaining < 120;
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    bottomRef.current?.scrollIntoView({ behavior, block: "end" });
  }, []);

  useEffect(() => {
    if (!pendingScrollToBottom) return;
    scrollToBottom(messages.length > 1 ? "smooth" : "auto");
    setPendingScrollToBottom(false);
  }, [pendingScrollToBottom, messages.length, scrollToBottom]);

  function handleMessagesScroll() {
    setShowJumpToLatest(!isNearBottom());
  }

  function handleNewChat() {
    streamAbortRef.current?.abort();
    sendingRef.current = false;
    setActiveSessionId(null);
    setMessages([]);
    setMessagesError(null);
    setMessagesState("ready");
    setSendError(null);
    setComposerValue("");
    setShowJumpToLatest(false);
    setStreamStatus("idle");
    setToolChips([]);
    setLastFailedSend(null);
    setLastFailedRegenerate(null);
    setSending(false);
  }

  function handleSelectSession(sessionId: string) {
    if (sessionId === activeSessionId) return;
    streamAbortRef.current?.abort();
    sendingRef.current = false;
    setSending(false);
    setSendError(null);
    setLastFailedSend(null);
    setLastFailedRegenerate(null);
    setStreamStatus("idle");
    setToolChips([]);
    setActiveSessionId(sessionId);
  }

  async function handleDeleteSession() {
    const sessionId = pendingDeleteSessionId;
    if (!sessionId || deletingSession) return;
    setDeletingSession(true);
    setDeleteSessionError(null);
    try {
      await apiClient.deleteSession(sessionId);
      setSessions((current) => current.filter((session) => session.id !== sessionId));
      if (activeSessionIdRef.current === sessionId) {
        streamAbortRef.current?.abort();
        sendingRef.current = false;
        setSending(false);
        setActiveSessionId(null);
        setMessages([]);
        setMessagesState("ready");
        setMessagesError(null);
        setSendError(null);
        setStreamStatus("idle");
        setToolChips([]);
        setLastFailedSend(null);
        setLastFailedRegenerate(null);
      }
      setPendingDeleteSessionId(null);
    } catch (error) {
      setDeleteSessionError(toApiClientError(error).safeMessage);
    } finally {
      setDeletingSession(false);
    }
  }

  async function handleCopyMessage(message: ChatMessageResponse) {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedMessageId(message.id);
      window.setTimeout(() => {
        setCopiedMessageId((current) => (current === message.id ? null : current));
      }, 1500);
    } catch {
      setCopiedMessageId(null);
    }
  }

  function applyStreamEvent(event: ChatStreamEvent, assistantTempId: string) {
    const statusUpdate = statusForStreamEvent(event);
    if (statusUpdate) {
      setStreamStatus(statusUpdate.status);
    }
    if (event.type === "tool_start" || event.type === "tool_end" || event.type === "tool_error") {
      setToolChips((current) => reduceToolStatusChips(current, event));
    }
    if (event.type === "assistant_delta") {
      setMessages((current) =>
        current.map((item) =>
          item.id === assistantTempId ? { ...item, content: item.content + event.delta } : item,
        ),
      );
      if (isNearBottom()) setPendingScrollToBottom(true);
    }
  }

  async function sendMessage(request: PendingSend) {
    const value = request.text.trim();
    if (!value || sending) return;

    const targetSessionId = request.targetSessionId;

    setSendError(null);
    setLastFailedSend(null);
    setLastFailedRegenerate(null);
    sendingRef.current = true;
    setSending(true);
    setStreamStatus("thinking");
    setToolChips([]);
    setShowJumpToLatest(false);
    setComposerValue("");

    const optimisticUser = makeTempMessage(targetSessionId ?? "pending-session", "user", value);
    const assistantPlaceholder = makeTempMessage(
      targetSessionId ?? "pending-session",
      "assistant",
      "",
    );
    setMessages((current) => [...current, optimisticUser, assistantPlaceholder]);
    setPendingScrollToBottom(true);

    const controller = new AbortController();
    streamAbortRef.current = controller;

    try {
      const payload: ChatRequest = {
        session_id: targetSessionId,
        message: value,
      };

      const result = await apiClient.streamChat(payload, {
        signal: controller.signal,
        onEvent: (event) => {
          if (controller.signal.aborted) return;
          applyStreamEvent(event, assistantPlaceholder.id);
          if (event.type === "session") {
            const resolvedId = event.session_id;
            if (activeSessionIdRef.current === targetSessionId || activeSessionIdRef.current === null) {
              setActiveSessionId(resolvedId);
            }
            setMessages((current) =>
              current.map((item) =>
                item.id === assistantPlaceholder.id || item.id === optimisticUser.id
                  ? { ...item, session_id: resolvedId }
                  : item,
              ),
            );
          }
        },
      });

      const resolvedSessionId = result.sessionId || targetSessionId || "";
      if (
        activeSessionIdRef.current !== targetSessionId &&
        activeSessionIdRef.current !== resolvedSessionId
      ) {
        void refreshSessions();
        return;
      }

      if (resolvedSessionId) setActiveSessionId(resolvedSessionId);
      setMessages((current) =>
        current.map((item) => {
          if (item.id === assistantPlaceholder.id) {
            return result.message
              ? result.message
              : { ...item, content: result.assistantText || item.content, metadata: {} };
          }
          if (item.id === optimisticUser.id) {
            return { ...item, session_id: resolvedSessionId || item.session_id, metadata: {} };
          }
          return item;
        }),
      );
      setStreamStatus("idle");
      setPendingScrollToBottom(true);

      if (resolvedSessionId) {
        try {
          const freshSession = await apiClient.getSession(resolvedSessionId);
          setSessions((current) => upsertSession(current, freshSession));
        } catch {
          void refreshSessions();
        }
      } else {
        void refreshSessions();
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      setStreamStatus("error");
      setMessages((current) =>
        current.filter(
          (item) => item.id !== assistantPlaceholder.id && item.id !== optimisticUser.id,
        ),
      );
      setComposerValue(value);
      setLastFailedSend(request);
      setSendError(toApiClientError(error).safeMessage);
    } finally {
      if (streamAbortRef.current === controller) {
        streamAbortRef.current = null;
      }
      sendingRef.current = false;
      setSending(false);
      setStreamStatus((current) => (current === "error" ? "error" : "idle"));
    }
  }

  async function runRegenerate(sessionId: string, assistantId: string) {
    if (sending) return;
    const original = messages.find((item) => item.id === assistantId);
    if (!original || original.role !== "assistant") return;

    setSendError(null);
    setLastFailedSend(null);
    setLastFailedRegenerate(null);
    sendingRef.current = true;
    setSending(true);
    setStreamStatus("thinking");
    setToolChips([]);
    setMessages((current) =>
      current.map((item) =>
        item.id === assistantId
          ? { ...item, content: "", metadata: { pending: true } }
          : item,
      ),
    );
    setPendingScrollToBottom(true);

    const controller = new AbortController();
    streamAbortRef.current = controller;

    try {
      const result = await apiClient.regenerateChat(
        { session_id: sessionId, message_id: assistantId },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setMessages((current) =>
        current.map((item) => (item.id === assistantId ? result.message : item)),
      );
      setStreamStatus("idle");
      setPendingScrollToBottom(true);
      try {
        const freshSession = await apiClient.getSession(sessionId);
        setSessions((current) => upsertSession(current, freshSession));
      } catch {
        void refreshSessions();
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      setStreamStatus("error");
      setMessages((current) =>
        current.map((item) => (item.id === assistantId ? original : item)),
      );
      setLastFailedRegenerate({ sessionId, assistantId });
      setSendError(toApiClientError(error).safeMessage);
    } finally {
      if (streamAbortRef.current === controller) {
        streamAbortRef.current = null;
      }
      sendingRef.current = false;
      setSending(false);
      setStreamStatus((current) => (current === "error" ? "error" : "idle"));
    }
  }

  function handleSend(text?: string) {
    const value = (text ?? composerValue).trim();
    if (!value || sending) return;
    void sendMessage({ text: value, targetSessionId: activeSessionId });
  }

  function handleRetry() {
    if (lastFailedRegenerate) {
      void runRegenerate(lastFailedRegenerate.sessionId, lastFailedRegenerate.assistantId);
      return;
    }
    if (lastFailedSend) {
      void sendMessage(lastFailedSend);
      return;
    }
    if (composerValue.trim()) {
      void sendMessage({ text: composerValue, targetSessionId: activeSessionId });
    }
  }

  function handleRegenerate() {
    if (sending) return;
    const lastAssistant = [...messages]
      .reverse()
      .find((m) => m.role === "assistant" && !m.id.startsWith("temp-"));
    if (!lastAssistant) return;
    const sessionId = activeSessionId ?? lastAssistant.session_id;
    if (!sessionId) {
      setSendError("Select a conversation before regenerating.");
      return;
    }
    void runRegenerate(sessionId, lastAssistant.id);
  }

  const showEmptyThread = messagesState === "ready" && messages.length === 0 && !messagesError;
  const lastAssistantId = [...messages].reverse().find((m) => m.role === "assistant" && !m.id.startsWith("temp-"))?.id ?? null;
  const statusLabel = getStatusLabel(
    streamStatus,
    toolChips.find((chip) => chip.status === "started")?.name ?? null,
  );

  return createElement(
    "div",
    { className: "grid min-h-[calc(100vh-10rem)] gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]" },
    createElement(
      "aside",
      {
        "aria-label": "Chat sessions",
        className:
          "min-w-0 rounded-[var(--radius-panel)] border border-border bg-surface shadow-[var(--shadow-sm)]",
      },
      createElement(
        "div",
        { className: "flex items-center justify-between gap-3 border-b border-border px-4 py-3" },
        createElement(
          "div",
          null,
          createElement("h2", { className: "text-sm font-semibold text-foreground" }, "Conversations"),
          createElement("p", { className: "text-xs text-foreground-muted" }, "Switch chats or start a new one."),
        ),
        createElement(Button, { variant: "secondary", size: "sm", onClick: handleNewChat, "aria-label": "New chat" }, "New"),
      ),
      createElement(
        "div",
        { className: "max-h-[24rem] overflow-y-auto p-2 lg:max-h-[calc(100vh-14rem)]" },
        sessionsState === "loading"
          ? createElement(
              "div",
              { className: "space-y-2 p-2", "aria-label": "Loading sessions" },
              ...Array.from({ length: 4 }).map((_, index) =>
                createElement(Skeleton, { key: index, className: "h-14 w-full rounded-[var(--radius-card)]" }),
              ),
            )
          : sessionsState === "error"
            ? createElement(ErrorState, {
                title: "Couldn't load sessions",
                message: sessionsError ?? "Something went wrong. Please try again.",
                onRetry: () => void refreshSessions(),
                className: "border-0 bg-transparent px-2 py-6 shadow-none",
              })
            : sessions.length === 0
              ? createElement(EmptyState, {
                  title: "No conversations yet",
                  description: "Start a new chat to see it here.",
                  className: "px-4 py-8",
                })
              : createElement(
                  "ul",
                  { className: "space-y-1" },
                  ...sessions.map((session) => {
                    const active = session.id === activeSessionId;
                    return createElement(
                      "li",
                      { key: session.id },
                      createElement(
                        "div",
                        { className: "flex min-w-0 items-start gap-1" },
                        createElement(
                          "button",
                          {
                            type: "button",
                            onClick: () => handleSelectSession(session.id),
                            className: cn(
                              "flex min-w-0 flex-1 flex-col items-start gap-1 rounded-[var(--radius-card)] border px-3 py-3 text-left transition-colors",
                              active
                                ? "border-primary/30 bg-primary/8"
                                : "border-transparent bg-transparent hover:border-border hover:bg-surface-muted",
                            ),
                            "aria-current": active ? "true" : undefined,
                          },
                          createElement(
                            "div",
                            { className: "flex w-full items-center justify-between gap-2" },
                            createElement("span", { className: "truncate text-sm font-medium text-foreground" }, sessionDisplayTitle(session.title)),
                            createElement("span", { className: "shrink-0 text-[11px] text-foreground-muted" }, formatSessionTime(session.updated_at)),
                          ),
                          createElement(
                            "span",
                            { className: "w-full truncate text-xs text-foreground-muted" },
                            session.last_message_preview ?? "No messages yet",
                          ),
                        ),
                        createElement(
                          "button",
                          {
                            type: "button",
                            onClick: () => setPendingDeleteSessionId(session.id),
                            "aria-label": `Delete conversation ${sessionDisplayTitle(session.title)}`,
                            title: "Delete conversation",
                            className:
                              "mt-3 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-input)] border border-transparent text-foreground-muted hover:border-border hover:bg-surface-muted hover:text-danger focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                          },
                          "×",
                        ),
                      ),
                    );
                  }),
                ),
      ),
    ),
    createElement(
      "section",
      {
        "aria-label": "Chat conversation",
        className:
          "flex min-h-[32rem] min-w-0 flex-col overflow-hidden rounded-[var(--radius-panel)] border border-border bg-surface shadow-[var(--shadow-sm)]",
      },
      createElement(
        "div",
        { className: "flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5" },
        createElement(
          "div",
          { className: "min-w-0" },
          createElement("p", { className: "text-xs font-medium uppercase tracking-[0.08em] text-foreground-muted" }, "Student Helper"),
          createElement("h1", { className: "truncate text-lg font-semibold tracking-tight text-foreground" }, sessionDisplayTitle(activeSession?.title, "New chat")),
        ),
        activeSessionId
          ? createElement("span", { className: "hidden text-xs text-foreground-muted sm:inline" }, "Session saved")
          : createElement("span", { className: "hidden text-xs text-foreground-muted sm:inline" }, "Start a new conversation"),
      ),
      createElement(
        "div",
        {
          ref: messagesRef,
          onScroll: handleMessagesScroll,
          className: "relative min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5",
        },
        messagesState === "loading"
          ? createElement(
              "div",
              { className: "space-y-4", "aria-label": "Loading messages" },
              createElement(Skeleton, { className: "ml-auto h-16 w-[min(28rem,85%)] rounded-[var(--radius-card)]" }),
              createElement(Skeleton, { className: "h-24 w-[min(34rem,92%)] rounded-[var(--radius-card)]" }),
              createElement(Skeleton, { className: "ml-auto h-14 w-[min(22rem,75%)] rounded-[var(--radius-card)]" }),
            )
          : messagesState === "error"
            ? createElement(ErrorState, {
                title: "Couldn't load messages",
                message: messagesError ?? "Something went wrong. Please try again.",
                onRetry: () => {
                  if (activeSessionId) void loadMessages(activeSessionId);
                },
              })
            : showEmptyThread
              ? createElement(
                  "div",
                  { className: "mx-auto flex max-w-2xl flex-col gap-6 py-6 sm:py-10" },
                  createElement(EmptyState, {
                    title: "How can I help you study?",
                    description:
                      "Ask a grounded question about your schedule or glossary, or generate a study plan.",
                    className: "bg-background",
                  }),
                  createElement(
                    "div",
                    null,
                    createElement("p", { className: "mb-3 text-sm font-medium text-foreground" }, "Suggested prompts"),
                    createElement(
                      "div",
                      { className: "grid gap-2 sm:grid-cols-2" },
                      ...SUGGESTED_PROMPTS.map((prompt) =>
                        createElement(
                          "button",
                          {
                            key: prompt,
                            type: "button",
                            onClick: () => handleSend(prompt),
                            disabled: sending,
                            className:
                              "rounded-[var(--radius-card)] border border-border bg-background px-4 py-3 text-left text-sm text-foreground transition-colors hover:bg-surface-muted disabled:opacity-60",
                          },
                          prompt,
                        ),
                      ),
                    ),
                  ),
                )
              : createElement(
                  "div",
                  { className: "space-y-4" },
                  ...messages.map((message) =>
                    createElement(
                      "div",
                      { key: message.id, className: "space-y-2" },
                      createElement(MessageBubble, {
                        message,
                        status:
                          sending &&
                          message.role === "assistant" &&
                          message.id.startsWith("temp-") &&
                          message.content.length === 0
                            ? " "
                            : null,
                      }),
                      !message.id.startsWith("temp-")
                        ? createElement(
                            "div",
                            { className: cn("flex flex-wrap gap-2 px-1", message.role === "user" ? "justify-end" : "justify-start") },
                            createElement(
                              "button",
                              {
                                type: "button",
                                onClick: () => void handleCopyMessage(message),
                                className:
                                  "rounded-[var(--radius-input)] px-2 py-1 text-xs text-foreground-muted transition-colors hover:bg-surface-muted hover:text-foreground",
                                "aria-label": message.role === "user" ? "Copy your message" : "Copy assistant message",
                              },
                              copiedMessageId === message.id ? "Copied" : "Copy",
                            ),
                            message.role === "assistant" && message.id === lastAssistantId
                              ? createElement(
                                  "button",
                                  {
                                    type: "button",
                                    onClick: handleRegenerate,
                                    disabled: sending,
                                    className:
                                      "rounded-[var(--radius-input)] px-2 py-1 text-xs text-foreground-muted transition-colors hover:bg-surface-muted hover:text-foreground disabled:opacity-50",
                                    "aria-label": "Regenerate last assistant response",
                                  },
                                  "Regenerate",
                                )
                              : null,
                          )
                        : null,
                    ),
                  ),
                  createElement("div", { ref: bottomRef, className: "h-px w-full" }),
                ),
        showJumpToLatest
          ? createElement(
              "div",
              { className: "pointer-events-none sticky bottom-3 mt-3 flex justify-center" },
              createElement(
                Button,
                {
                  variant: "secondary",
                  size: "sm",
                  className: "pointer-events-auto shadow-[var(--shadow-md)]",
                  onClick: () => scrollToBottom("smooth"),
                },
                "Jump to latest",
              ),
            )
          : null,
      ),
      sending && statusLabel && showToolStatus
        ? createElement(
            "div",
            { className: "border-t border-border bg-background/60 px-4 py-3 sm:px-5" },
            createElement(ToolStatusIndicator, { label: statusLabel, chips: toolChips }),
          )
        : null,
      sendError
        ? createElement(
            "div",
            { className: "border-t border-danger/20 bg-danger/5 px-4 py-3 sm:px-5" },
            createElement(
              "div",
              { className: "flex flex-wrap items-center justify-between gap-3", role: "alert" },
              createElement("p", { className: "text-sm text-danger" }, sendError),
              createElement(
                Button,
                {
                  variant: "secondary",
                  size: "sm",
                  onClick: handleRetry,
                  disabled: sending || (!lastFailedSend && composerValue.trim().length === 0),
                },
                "Retry",
              ),
            ),
          )
        : null,
      createElement(MessageComposer, {
        value: composerValue,
        onChange: setComposerValue,
        onSend: () => handleSend(),
        disabled: messagesState === "loading" || messagesState === "error",
        sending,
      }),
      createElement(
        Dialog,
        {
          open: pendingDeleteSessionId !== null,
          onClose: () => {
            if (!deletingSession) setPendingDeleteSessionId(null);
          },
          title: "Delete this conversation?",
          description:
            "This removes the saved session and its messages from the backend. It cannot be undone.",
          footer: createElement(
            "div",
            { className: "flex flex-wrap justify-end gap-2" },
            createElement(
              Button,
              {
                variant: "secondary",
                onClick: () => setPendingDeleteSessionId(null),
                disabled: deletingSession,
              },
              "Cancel",
            ),
            createElement(
              Button,
              {
                variant: "danger",
                onClick: () => void handleDeleteSession(),
                loading: deletingSession,
              },
              deletingSession ? "Deleting..." : "Delete conversation",
            ),
          ),
        },
        deleteSessionError
          ? createElement("p", { role: "alert", className: "text-sm text-danger" }, deleteSessionError)
          : null,
      ),
    ),
  );
}
