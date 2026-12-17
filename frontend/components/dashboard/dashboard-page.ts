"use client";

import Link from "next/link.js";
import { createElement, useCallback, useEffect, useState } from "react";
import { apiClient } from "../../lib/api/client.ts";
import { toApiClientError } from "../../lib/api/errors.ts";
import type { CourseSchedule, SessionResponse } from "../../types/api.ts";
import { sessionDisplayTitle } from "../../lib/chat/format.ts";
import { Badge } from "../ui/badge.ts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card.ts";
import { EmptyState } from "../ui/empty-state.ts";
import { ErrorState } from "../ui/error-state.ts";
import { Skeleton } from "../ui/skeleton.ts";

export type DashboardLoadState = "loading" | "ready" | "error";

export type DashboardData = {
  sessions: SessionResponse[];
  courses: CourseSchedule[];
};

export interface DashboardViewProps {
  state: DashboardLoadState;
  error: string | null;
  data: DashboardData;
  onRetry: () => void;
}

const QUICK_ACTIONS = [
  {
    href: "/chat",
    title: "Ask a question",
    description: "Chat with the assistant about courses, terms, or study help.",
    cta: "Open chat",
  },
  {
    href: "/planner",
    title: "Create study plan",
    description: "Turn your topics into a structured study plan.",
    cta: "Open planner",
  },
  {
    href: "/schedule",
    title: "Check schedule",
    description: "Look up course days and class times.",
    cta: "View schedule",
  },
  {
    href: "/glossary",
    title: "Explore glossary",
    description: "Search AI and course terms with clear definitions.",
    cta: "Browse glossary",
  },
] as const;

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown date";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatCourseDays(days: string | string[]): string {
  return Array.isArray(days) ? days.join(", ") : days;
}

function sortSessions(items: SessionResponse[]): SessionResponse[] {
  return [...items].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

function StatSkeleton() {
  return createElement(
    "div",
    { className: "rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-[var(--shadow-sm)]" },
    createElement(Skeleton, { className: "h-4 w-24" }),
    createElement(Skeleton, { className: "mt-3 h-8 w-16" }),
    createElement(Skeleton, { className: "mt-2 h-4 w-32" }),
  );
}

function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return createElement(
    "div",
    { className: "space-y-3", "aria-label": "Loading" },
    ...Array.from({ length: rows }).map((_, index) =>
      createElement(
        "div",
        { key: index, className: "rounded-[var(--radius-card)] border border-border bg-background p-4" },
        createElement(Skeleton, { className: "h-4 w-2/3" }),
        createElement(Skeleton, { className: "mt-2 h-4 w-1/2" }),
      ),
    ),
  );
}

/** Presentational dashboard view; accepts explicit state so every state is testable. */
export function DashboardView({ state, error, data, onRetry }: DashboardViewProps) {
  const recentSessions = data.sessions.slice(0, 4);
  const upcomingCourses = data.courses.slice(0, 4);
  const todayLabel = new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date());

  return createElement(
    "div",
    { className: "space-y-6" },
    createElement(
      "section",
      {
        className:
          "rounded-[var(--radius-panel)] border border-border bg-surface p-6 shadow-[var(--shadow-sm)] sm:p-8",
        "aria-labelledby": "dashboard-heading",
      },
      createElement("p", { className: "text-xs font-medium uppercase tracking-[0.08em] text-foreground-muted" }, "Dashboard"),
      createElement(
        "div",
        { className: "mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between" },
        createElement(
          "div",
          null,
          createElement("h1", { id: "dashboard-heading", className: "text-2xl font-semibold tracking-tight text-foreground sm:text-3xl" }, "Welcome back"),
          createElement(
            "p",
            { className: "mt-2 max-w-2xl text-sm leading-6 text-foreground-muted sm:text-base" },
            "Plan your study time, check class schedules, and get grounded answers from your assistant.",
          ),
        ),
        createElement("p", { className: "text-sm text-foreground-muted" }, todayLabel),
      ),
    ),

    createElement(
      "section",
      { "aria-labelledby": "quick-actions-heading" },
      createElement(
        "div",
        { className: "mb-4 flex items-center justify-between gap-3" },
        createElement("h2", { id: "quick-actions-heading", className: "text-lg font-semibold text-foreground" }, "Quick actions"),
        createElement("p", { className: "text-sm text-foreground-muted" }, "Jump into a common task"),
      ),
      createElement(
        "div",
        { className: "grid gap-4 sm:grid-cols-2 xl:grid-cols-4" },
        ...QUICK_ACTIONS.map((action) =>
          createElement(
            Card,
            { key: action.href, className: "flex h-full flex-col" },
            createElement(
              CardHeader,
              null,
              createElement(CardTitle, null, action.title),
              createElement(CardDescription, null, action.description),
            ),
            createElement(
              CardContent,
              { className: "mt-auto pt-4" },
              createElement(
                Link,
                {
                  href: action.href,
                  className:
                    "inline-flex items-center justify-center rounded-[var(--radius-input)] border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground shadow-[var(--shadow-sm)] transition-colors hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                  "aria-label": `${action.cta}: ${action.title}`,
                },
                action.cta,
              ),
            ),
          ),
        ),
      ),
    ),

    state === "error"
      ? createElement(ErrorState, {
          title: "Couldn't load dashboard",
          message: error ?? "Something went wrong. Please try again.",
          onRetry,
        })
      : createElement(
          "div",
          { className: "grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]" },
          createElement(
            "div",
            { className: "space-y-6" },
            createElement(
              Card,
              { "aria-labelledby": "upcoming-classes-heading" },
              createElement(
                CardHeader,
                { className: "flex-row items-start justify-between gap-3 space-y-0" },
                createElement(
                  "div",
                  { className: "space-y-1.5" },
                  createElement(CardTitle, { id: "upcoming-classes-heading", className: "text-base font-semibold tracking-tight" }, "Upcoming classes"),
                  createElement(CardDescription, null, "Real course schedule data from your backend."),
                ),
                createElement(
                  Link,
                  { href: "/schedule", className: "text-sm font-medium text-primary hover:text-primary-hover" },
                  "View all",
                ),
              ),
              createElement(
                CardContent,
                null,
                state === "loading"
                  ? createElement(ListSkeleton, { rows: 3 })
                  : upcomingCourses.length === 0
                    ? createElement(EmptyState, {
                        title: "No classes available",
                        description: "Course schedules will appear here when the backend has course data.",
                        action: createElement(
                          Link,
                          { href: "/schedule", className: "text-sm font-medium text-primary hover:text-primary-hover" },
                          "Go to schedule",
                        ),
                      })
                    : createElement(
                        "ul",
                        { className: "space-y-3" },
                        ...upcomingCourses.map((course) =>
                          createElement(
                            "li",
                            {
                              key: course.id,
                              className: "rounded-[var(--radius-card)] border border-border bg-background p-4",
                            },
                            createElement(
                              "div",
                              { className: "flex flex-wrap items-start justify-between gap-3" },
                              createElement(
                                "div",
                                { className: "min-w-0" },
                                createElement("p", { className: "font-medium text-foreground" }, course.course_name),
                                createElement("p", { className: "mt-1 text-sm text-foreground-muted" }, formatCourseDays(course.days)),
                              ),
                              createElement(Badge, { variant: "primary" }, course.time),
                            ),
                            course.location
                              ? createElement("p", { className: "mt-2 text-sm text-foreground-muted" }, `Location: ${course.location}`)
                              : null,
                          ),
                        ),
                      ),
              ),
            ),
            createElement(
              Card,
              { "aria-labelledby": "recent-conversations-heading" },
              createElement(
                CardHeader,
                { className: "flex-row items-start justify-between gap-3 space-y-0" },
                createElement(
                  "div",
                  { className: "space-y-1.5" },
                  createElement(CardTitle, { id: "recent-conversations-heading", className: "text-base font-semibold tracking-tight" }, "Recent conversations"),
                  createElement(CardDescription, null, "Pick up where you left off."),
                ),
                createElement(
                  Link,
                  { href: "/chat", className: "text-sm font-medium text-primary hover:text-primary-hover" },
                  "Open chat",
                ),
              ),
              createElement(
                CardContent,
                null,
                state === "loading"
                  ? createElement(ListSkeleton, { rows: 3 })
                  : recentSessions.length === 0
                    ? createElement(EmptyState, {
                        title: "No conversations yet",
                        description: "Your recent chats will show up here after you start a conversation.",
                        action: createElement(
                          Link,
                          { href: "/chat", className: "text-sm font-medium text-primary hover:text-primary-hover" },
                          "Start a chat",
                        ),
                      })
                    : createElement(
                        "ul",
                        { className: "space-y-3" },
                        ...recentSessions.map((session) =>
                          createElement(
                            "li",
                            { key: session.id },
                            createElement(
                              Link,
                              {
                                href: "/chat",
                                className:
                                  "block rounded-[var(--radius-card)] border border-border bg-background p-4 transition-colors hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                              },
                              createElement(
                                "div",
                                { className: "flex flex-wrap items-start justify-between gap-3" },
                                createElement("p", { className: "font-medium text-foreground" }, sessionDisplayTitle(session.title)),
                                createElement("p", { className: "text-xs text-foreground-muted" }, formatDate(session.updated_at)),
                              ),
                              createElement(
                                "p",
                                { className: "mt-2 line-clamp-2 text-sm text-foreground-muted" },
                                session.last_message_preview ?? "No messages yet.",
                              ),
                            ),
                          ),
                        ),
                      ),
              ),
            ),
          ),

          createElement(
            "div",
            { className: "space-y-6" },
            createElement(
              Card,
              { "aria-labelledby": "study-snapshot-heading" },
              createElement(
                CardHeader,
                null,
                createElement(CardTitle, { id: "study-snapshot-heading", className: "text-base font-semibold tracking-tight" }, "Study snapshot"),
                createElement(CardDescription, null, "Only real data from available backend endpoints."),
              ),
              createElement(
                CardContent,
                null,
                state === "loading"
                  ? createElement(
                      "div",
                      { className: "grid gap-3 sm:grid-cols-2 xl:grid-cols-1" },
                      createElement(StatSkeleton, null),
                      createElement(StatSkeleton, null),
                      createElement(StatSkeleton, null),
                    )
                  : createElement(
                      "div",
                      { className: "grid gap-3 sm:grid-cols-2 xl:grid-cols-1" },
                      createElement(
                        "div",
                        { className: "rounded-[var(--radius-card)] border border-border bg-background p-4" },
                        createElement("p", { className: "text-sm text-foreground-muted" }, "Conversations"),
                        createElement("p", { className: "mt-2 text-3xl font-semibold text-foreground" }, String(data.sessions.length)),
                        createElement("p", { className: "mt-1 text-sm text-foreground-muted" }, data.sessions.length === 1 ? "Saved chat session" : "Saved chat sessions"),
                      ),
                      createElement(
                        "div",
                        { className: "rounded-[var(--radius-card)] border border-border bg-background p-4" },
                        createElement("p", { className: "text-sm text-foreground-muted" }, "Courses"),
                        createElement("p", { className: "mt-2 text-3xl font-semibold text-foreground" }, String(data.courses.length)),
                        createElement("p", { className: "mt-1 text-sm text-foreground-muted" }, data.courses.length === 1 ? "Course with schedule data" : "Courses with schedule data"),
                      ),
                      createElement(
                        "div",
                        { className: "rounded-[var(--radius-card)] border border-border bg-background p-4" },
                        createElement("p", { className: "text-sm text-foreground-muted" }, "Saved plans"),
                        createElement("p", { className: "mt-2 text-base font-semibold text-foreground" }, "Not available yet"),
                        createElement("p", { className: "mt-1 text-sm text-foreground-muted" }, "Saved study plans will appear when plan persistence is added."),
                      ),
                    ),
                error && state === "ready"
                  ? createElement("p", { className: "mt-4 text-sm text-warning", role: "status" }, `Some data may be incomplete: ${error}`)
                  : null,
              ),
            ),
            createElement(
              Card,
              null,
              createElement(CardHeader, null, createElement(CardTitle, { className: "text-base font-semibold tracking-tight" }, "Need a starting point?")),
              createElement(
                CardContent,
                { className: "space-y-3" },
                createElement("p", { className: "text-sm text-foreground-muted" }, "Try asking the assistant for your next class, a term definition, or a study plan based on your topics."),
                createElement(
                  Link,
                  {
                    href: "/chat",
                    className:
                      "inline-flex items-center justify-center rounded-[var(--radius-input)] bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-[var(--shadow-sm)] transition-colors hover:bg-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                  },
                  "Start chatting",
                ),
              ),
            ),
          ),
        ),
  );
}

/** Client container: loads real API data and delegates rendering to DashboardView. */
export function DashboardPageClient() {
  const [state, setState] = useState<DashboardLoadState>("loading");
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<DashboardData>({ sessions: [], courses: [] });

  const load = useCallback(async () => {
    setState("loading");
    setError(null);
    try {
      const [sessions, coursesResult] = await Promise.all([
        apiClient.listSessions(),
        apiClient.listCourses(),
      ]);
      const courses = coursesResult.success && Array.isArray(coursesResult.data) ? coursesResult.data : [];
      setData({ sessions: sortSessions(sessions), courses });
      if (!coursesResult.success && coursesResult.message) {
        // Courses are a real API response; show the page but keep an honest note.
        setError(coursesResult.message);
      }
      setState("ready");
    } catch (cause) {
      setState("error");
      setError(toApiClientError(cause).safeMessage);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return createElement(DashboardView, {
    state,
    error,
    data,
    onRetry: () => void load(),
  });
}
