"use client";

import { createElement, useCallback, useEffect, useMemo, useState } from "react";
import { apiClient } from "../../lib/api/client.ts";
import { toApiClientError } from "../../lib/api/errors.ts";
import type { CourseSchedule } from "../../types/api.ts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card.ts";
import { EmptyState } from "../ui/empty-state.ts";
import { ErrorState } from "../ui/error-state.ts";
import { Input } from "../ui/input.ts";
import { Skeleton } from "../ui/skeleton.ts";

export type ScheduleLoadState = "loading" | "ready" | "error";

export interface ScheduleViewProps {
  state: ScheduleLoadState;
  error: string | null;
  courses: CourseSchedule[];
  query: string;
  onQueryChange: (value: string) => void;
  onRetry: () => void;
}

const DAY_ORDER = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

function formatDays(days: string | string[]): string {
  return Array.isArray(days) ? days.join(", ") : days;
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

export function matchesCourseQuery(course: CourseSchedule, query: string): boolean {
  const needle = normalize(query);
  if (!needle) return true;
  const haystack = [course.course_name, ...course.aliases, formatDays(course.days), course.time]
    .join(" ")
    .toLowerCase();
  return haystack.includes(needle);
}

export function filterCourses(courses: CourseSchedule[], query: string): CourseSchedule[] {
  return courses.filter((course) => matchesCourseQuery(course, query));
}

function groupByDay(courses: CourseSchedule[]): Array<{ day: string; courses: CourseSchedule[] }> {
  const groups = new Map<string, CourseSchedule[]>();
  for (const day of DAY_ORDER) groups.set(day, []);
  for (const course of courses) {
    const days = Array.isArray(course.days) ? course.days : [course.days];
    for (const day of days) {
      const key = DAY_ORDER.find((item) => item.toLowerCase() === day.toLowerCase()) ?? day;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)?.push(course);
    }
  }
  return [...groups.entries()]
    .filter(([, items]) => items.length > 0)
    .map(([day, items]) => ({ day, courses: items }));
}

function CourseCard({ course }: { course: CourseSchedule }) {
  return createElement(
    "article",
    {
      className: "rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-[var(--shadow-sm)]",
      "aria-label": `${course.course_name} schedule`,
    },
    createElement(
      "div",
      { className: "flex flex-wrap items-start justify-between gap-3" },
      createElement(
        "div",
        { className: "min-w-0" },
        createElement("h3", { className: "text-base font-semibold text-foreground" }, course.course_name),
        createElement("p", { className: "mt-1 text-sm text-foreground-muted" }, formatDays(course.days)),
      ),
      createElement(
        "span",
        {
          className:
            "inline-flex items-center rounded-full border border-transparent bg-primary/12 px-2.5 py-0.5 text-xs font-medium text-primary",
        },
        course.time,
      ),
    ),
    course.location
      ? createElement("p", { className: "mt-3 text-sm text-foreground-muted" }, `Location: ${course.location}`)
      : null,
    course.notes ? createElement("p", { className: "mt-2 text-sm text-foreground-muted" }, course.notes) : null,
  );
}

function LoadingCards() {
  return createElement(
    "div",
    { className: "grid gap-4 md:grid-cols-2", "aria-label": "Loading courses" },
    ...Array.from({ length: 4 }).map((_, index) =>
      createElement(
        "div",
        { key: index, className: "rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-[var(--shadow-sm)]" },
        createElement(Skeleton, { className: "h-5 w-32" }),
        createElement(Skeleton, { className: "mt-2 h-4 w-40" }),
        createElement(Skeleton, { className: "mt-4 h-4 w-24" }),
      ),
    ),
  );
}

/** Presentational schedule view; state is explicit for unit testing. */
export function ScheduleView({ state, error, courses, query, onQueryChange, onRetry }: ScheduleViewProps) {
  const filtered = useMemo(() => filterCourses(courses, query), [courses, query]);
  const grouped = useMemo(() => groupByDay(filtered), [filtered]);
  const hasQuery = normalize(query).length > 0;

  return createElement(
    "div",
    { className: "space-y-6" },
    createElement(
      "section",
      {
        className:
          "rounded-[var(--radius-panel)] border border-border bg-surface p-6 shadow-[var(--shadow-sm)] sm:p-8",
        "aria-labelledby": "schedule-heading",
      },
      createElement("p", { className: "text-xs font-medium uppercase tracking-[0.08em] text-foreground-muted" }, "Schedule"),
      createElement("h1", { id: "schedule-heading", className: "mt-3 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl" }, "Course schedule"),
      createElement(
        "p",
        { className: "mt-2 max-w-2xl text-sm leading-6 text-foreground-muted sm:text-base" },
        "Check class days and times from your real course data.",
      ),
      createElement(
        "div",
        { className: "mt-5 max-w-md" },
        createElement(Input, {
          id: "course-search",
          label: "Search courses",
          type: "search",
          value: query,
          onChange: (event) => onQueryChange((event.target as HTMLInputElement).value),
          placeholder: "Search by course, day, or time",
          hint: "Results update as you type.",
          autoComplete: "off",
        }),
      ),
    ),

    state === "error"
      ? createElement(ErrorState, {
          title: "Couldn't load schedule",
          message: error ?? "Something went wrong. Please try again.",
          onRetry,
        })
      : state === "loading"
        ? createElement(LoadingCards)
        : courses.length === 0
          ? createElement(EmptyState, {
              title: "No courses available",
              description: "Course schedules will appear here when the backend has course data.",
            })
          : filtered.length === 0
            ? createElement(EmptyState, {
                title: "No matching courses",
                description: hasQuery
                  ? `No courses match “${query.trim()}”. Try a course name, day, or time.`
                  : "No courses match your search.",
              })
            : createElement(
                "div",
                { className: "grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]" },
                createElement(
                  "section",
                  { "aria-labelledby": "all-courses-heading", className: "space-y-4" },
                  createElement(
                    "div",
                    { className: "flex items-center justify-between gap-3" },
                    createElement("h2", { id: "all-courses-heading", className: "text-lg font-semibold text-foreground" }, "Courses"),
                    createElement("p", { className: "text-sm text-foreground-muted" }, `${filtered.length} ${filtered.length === 1 ? "course" : "courses"}`),
                  ),
                  createElement(
                    "div",
                    { className: "grid gap-4 md:grid-cols-2" },
                    ...filtered.map((course) => createElement(CourseCard, { key: course.id, course })),
                  ),
                ),
                createElement(
                  Card,
                  { "aria-labelledby": "weekly-overview-heading" },
                  createElement(
                    CardHeader,
                    null,
                    createElement(CardTitle, { id: "weekly-overview-heading", className: "text-base font-semibold tracking-tight" }, "Weekly overview"),
                    createElement(CardDescription, null, "Classes grouped by day."),
                  ),
                  createElement(
                    CardContent,
                    null,
                    createElement(
                      "div",
                      { className: "space-y-3" },
                      ...grouped.map((group) =>
                        createElement(
                          "div",
                          { key: group.day, className: "rounded-[var(--radius-card)] border border-border bg-background p-3" },
                          createElement("p", { className: "text-sm font-medium text-foreground" }, group.day),
                          createElement(
                            "ul",
                            { className: "mt-2 space-y-1" },
                            ...group.courses.map((course) =>
                              createElement(
                                "li",
                                { key: `${group.day}-${course.id}`, className: "flex flex-wrap items-center justify-between gap-2 text-sm" },
                                createElement("span", { className: "text-foreground-muted" }, course.course_name),
                                createElement("span", { className: "font-medium text-foreground" }, course.time),
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
  );
}

/** Client container: loads real course data from the backend. */
export function SchedulePageClient() {
  const [state, setState] = useState<ScheduleLoadState>("loading");
  const [error, setError] = useState<string | null>(null);
  const [courses, setCourses] = useState<CourseSchedule[]>([]);
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    setState("loading");
    setError(null);
    try {
      const result = await apiClient.listCourses();
      if (!result.success || !Array.isArray(result.data)) {
        setCourses([]);
        setState("error");
        setError(result.message || "Something went wrong. Please try again.");
        return;
      }
      setCourses(result.data);
      setState("ready");
    } catch (cause) {
      setState("error");
      setError(toApiClientError(cause).safeMessage);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return createElement(ScheduleView, {
    state,
    error,
    courses,
    query,
    onQueryChange: setQuery,
    onRetry: () => void load(),
  });
}
