"use client";

import {
  createElement,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { apiClient } from "../../lib/api/client.ts";
import { toApiClientError } from "../../lib/api/errors.ts";
import type {
  StudyPlan,
  StudyPlanGenerateRequest,
  StudyTopicBreakdown,
} from "../../types/api.ts";
import { usePreferences } from "../preferences/preferences-provider.ts";
import { Badge } from "../ui/badge.ts";
import { Button } from "../ui/button.ts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card.ts";
import { EmptyState } from "../ui/empty-state.ts";
import { ErrorState } from "../ui/error-state.ts";
import { Input } from "../ui/input.ts";
import { Select } from "../ui/select.ts";
import { Skeleton } from "../ui/skeleton.ts";
import { Textarea } from "../ui/textarea.ts";

export type PlannerLoadState = "idle" | "loading" | "ready" | "error";
export type HourMode = "per-topic" | "total";

export interface PlannerFormErrors {
  topics?: string;
  hours?: string;
}

export interface PlannerViewProps {
  state: PlannerLoadState;
  error: string | null;
  plan: StudyPlan | null;
  topicsText: string;
  hoursValue: string;
  hourMode: HourMode;
  errors: PlannerFormErrors;
  copied: boolean;
  onTopicsChange: (value: string) => void;
  onHoursChange: (value: string) => void;
  onHourModeChange: (value: HourMode) => void;
  onGenerate: () => void;
  onRegenerate: () => void;
  onCopy: () => void;
}

const MAX_TOPICS = 50;
const MAX_TOPIC_LENGTH = 200;
const MAX_HOURS_PER_TOPIC = 24;
const MAX_TOTAL_HOURS = 480;

/** Split one-topic-per-line or comma-separated input into cleaned topics. */
export function parseTopics(input: string): string[] {
  return input
    .split(/[\n,]+/)
    .map((topic) => topic.trim())
    .filter(Boolean);
}

/** Client-side validation mirroring the backend study-plan bounds. */
export function validatePlannerInput(
  topicsText: string,
  hoursValue: string,
  mode: HourMode,
): PlannerFormErrors {
  const errors: PlannerFormErrors = {};
  const topics = parseTopics(topicsText);
  if (topics.length === 0) {
    errors.topics = "Add at least one topic.";
  } else if (topics.length > MAX_TOPICS) {
    errors.topics = `Use at most ${MAX_TOPICS} topics.`;
  } else if (topics.some((topic) => topic.length > MAX_TOPIC_LENGTH)) {
    errors.topics = `Each topic must be ${MAX_TOPIC_LENGTH} characters or fewer.`;
  }

  const raw = hoursValue.trim();
  if (raw) {
    const value = Number(raw);
    const maximum = mode === "per-topic" ? MAX_HOURS_PER_TOPIC : MAX_TOTAL_HOURS;
    const label = mode === "per-topic" ? "Hours per topic" : "Total hours";
    if (!Number.isFinite(value) || value <= 0 || value > maximum) {
      errors.hours = `${label} must be greater than 0 and at most ${maximum}.`;
    }
  }
  return errors;
}

function planBreakdown(plan: StudyPlan): StudyTopicBreakdown[] {
  return plan.breakdown ?? plan.topics.map((topic) => ({ topic, hours: plan.hours_per_topic }));
}

function formatHours(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
}

/** Plain-text representation used by the copy action. */
export function planToText(plan: StudyPlan): string {
  return [
    "Study plan",
    ...planBreakdown(plan).map(
      (item, index) => `${index + 1}. ${item.topic} — ${formatHours(item.hours)} hours`,
    ),
    `Total: ${formatHours(plan.total_hours)} hours`,
    `Tip: ${plan.tip}`,
  ].join("\n");
}

function mapBackendError(message: string): PlannerFormErrors {
  const lower = message.toLowerCase();
  if (lower.includes("hour")) return { hours: message };
  if (lower.includes("topic")) return { topics: message };
  return { topics: message };
}

function PlanCard({
  plan,
  copied,
  onRegenerate,
  onCopy,
}: {
  plan: StudyPlan;
  copied: boolean;
  onRegenerate: () => void;
  onCopy: () => void;
}) {
  return createElement(
    Card,
    { "aria-labelledby": "plan-heading" },
    createElement(
      CardHeader,
      null,
      createElement(
        "div",
        { className: "flex flex-wrap items-center justify-between gap-3" },
        createElement(
          "div",
          null,
          createElement(CardTitle, { id: "plan-heading" }, "Your study plan"),
          createElement(CardDescription, null, "Generated from your topics and hours."),
        ),
        createElement(
          Badge,
          { variant: "primary" },
          `${formatHours(plan.total_hours)} hours total`,
        ),
      ),
    ),
    createElement(
      CardContent,
      null,
      createElement(
        "div",
        { className: "flex items-center justify-between gap-3" },
        createElement(
          "p",
          { className: "text-xs font-medium uppercase tracking-[0.08em] text-foreground-muted" },
          "Ordered topics",
        ),
        createElement(
          "p",
          { "aria-live": "polite", className: "text-xs text-foreground-muted" },
          "Plan ready",
        ),
      ),
      createElement(
        "ol",
        { className: "mt-3 space-y-2" },
        ...planBreakdown(plan).map((item, index) =>
          createElement(
            "li",
            {
              key: `${item.topic}-${index}`,
              className:
                "flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-border bg-background px-3 py-2",
            },
            createElement(
              "span",
              { className: "text-sm text-foreground" },
              `${index + 1}. ${item.topic}`,
            ),
            createElement(
              "span",
              { className: "text-sm font-medium text-foreground-muted" },
              `${formatHours(item.hours)} hours`,
            ),
          ),
        ),
      ),
      createElement(
        "div",
        { className: "mt-5 rounded-[var(--radius-card)] border border-border bg-background p-4" },
        createElement(
          "p",
          { className: "text-xs font-medium uppercase tracking-[0.08em] text-foreground-muted" },
          "Tip",
        ),
        createElement("p", { className: "mt-2 text-sm leading-6 text-foreground" }, plan.tip),
      ),
      createElement(
        "div",
        { className: "mt-5 flex flex-wrap gap-2" },
        createElement(Button, { variant: "secondary", onClick: onCopy }, copied ? "Copied" : "Copy plan"),
        createElement(Button, { variant: "ghost", onClick: onRegenerate }, "Regenerate plan"),
      ),
    ),
  );
}

function LoadingPlan() {
  return createElement(
    Card,
    { "aria-label": "Generating study plan" },
    createElement(
      CardHeader,
      null,
      createElement(Skeleton, { className: "h-5 w-40" }),
      createElement(Skeleton, { className: "mt-2 h-4 w-56" }),
    ),
    createElement(
      CardContent,
      null,
      ...Array.from({ length: 3 }).map((_, index) =>
        createElement(
          "div",
          { key: index, className: "mb-2 flex items-center justify-between gap-3" },
          createElement(Skeleton, { className: "h-4 w-2/5" }),
          createElement(Skeleton, { className: "h-4 w-16" }),
        ),
      ),
      createElement(Skeleton, { className: "mt-4 h-16 w-full" }),
    ),
  );
}

/** Presentational planner view; form state and plan are passed in for unit testing. */
export function PlannerView({
  state,
  error,
  plan,
  topicsText,
  hoursValue,
  hourMode,
  errors,
  copied,
  onTopicsChange,
  onHoursChange,
  onHourModeChange,
  onGenerate,
  onRegenerate,
  onCopy,
}: PlannerViewProps) {
  return createElement(
    "div",
    { className: "space-y-6" },
    createElement(
      "section",
      {
        className:
          "rounded-[var(--radius-panel)] border border-border bg-surface p-6 shadow-[var(--shadow-sm)] sm:p-8",
        "aria-labelledby": "planner-heading",
      },
      createElement("p", { className: "text-xs font-medium uppercase tracking-[0.08em] text-foreground-muted" }, "Planner"),
      createElement(
        "h1",
        { id: "planner-heading", className: "mt-3 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl" },
        "Study planner",
      ),
      createElement(
        "p",
        { className: "mt-2 max-w-2xl text-sm leading-6 text-foreground-muted sm:text-base" },
        "Turn your topics into a structured plan with realistic study hours.",
      ),
    ),

    createElement(
      Card,
      { "aria-labelledby": "planner-form-heading" },
      createElement(
        CardHeader,
        null,
        createElement(CardTitle, { id: "planner-form-heading" }, "Plan details"),
        createElement(CardDescription, null, "Plans come from the backend. Saving plans is not available yet."),
      ),
      createElement(
        CardContent,
        null,
        createElement(
          "form",
          {
            className: "space-y-5",
            onSubmit: (event: FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              onGenerate();
            },
          },
          createElement(Textarea, {
            id: "planner-topics",
            label: "Topics",
            value: topicsText,
            onChange: (event: ChangeEvent<HTMLTextAreaElement>) => onTopicsChange(event.target.value),
            placeholder: "Python\nLangChain\nRAG",
            hint: "One topic per line, or separate with commas.",
            error: errors.topics,
            rows: 5,
            autoComplete: "off",
          }),
          createElement(
            "div",
            { className: "grid gap-4 sm:grid-cols-2" },
            createElement(Select, {
              id: "planner-hour-mode",
              label: "Hours mode",
              value: hourMode,
              onChange: (event: ChangeEvent<HTMLSelectElement>) =>
                onHourModeChange(event.target.value as HourMode),
              options: [
                { value: "per-topic", label: "Hours per topic" },
                { value: "total", label: "Total hours" },
              ],
              hint: "Choose how you want to budget time.",
            }),
            createElement(Input, {
              id: "planner-hours",
              label: hourMode === "per-topic" ? "Hours per topic" : "Total hours",
              type: "number",
              min: "0.1",
              step: "0.5",
              value: hoursValue,
              onChange: (event: ChangeEvent<HTMLInputElement>) => onHoursChange(event.target.value),
              placeholder: hourMode === "per-topic" ? "2" : "6",
              hint:
                hourMode === "per-topic"
                  ? "Leave blank to use 1 hour per topic."
                  : "Up to 480 hours total.",
              error: errors.hours,
              autoComplete: "off",
            }),
          ),
          createElement(
            "div",
            { className: "flex flex-wrap items-center gap-3" },
            createElement(
              Button,
              { type: "submit", loading: state === "loading" },
              state === "loading" ? "Generating..." : "Generate plan",
            ),
          ),
        ),
      ),
    ),

    state === "error"
      ? createElement(ErrorState, {
          title: "Couldn't generate plan",
          message: error ?? "Something went wrong. Please try again.",
          onRetry: onGenerate,
        })
      : state === "loading"
        ? createElement(LoadingPlan)
        : state === "ready" && plan
          ? createElement(PlanCard, { plan, copied, onRegenerate, onCopy })
          : createElement(EmptyState, {
              title: "No plan yet",
              description: "Add your topics above and generate a plan to see it here.",
            }),
  );
}

/** Client container: validates input and generates real plans from the backend. */
export function PlannerPageClient() {
  const { defaultStudyHours } = usePreferences();
  const [topicsText, setTopicsText] = useState("");
  const [hoursValue, setHoursValue] = useState("");
  const [hourMode, setHourMode] = useState<HourMode>("per-topic");
  const [errors, setErrors] = useState<PlannerFormErrors>({});
  const [state, setState] = useState<PlannerLoadState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<StudyPlan | null>(null);
  const [copied, setCopied] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  useEffect(() => {
    setHoursValue((current) => (current === "" ? String(defaultStudyHours) : current));
  }, [defaultStudyHours]);

  const generate = async () => {
    const nextErrors = validatePlannerInput(topicsText, hoursValue, hourMode);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setError(null);
      return;
    }

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState("loading");
    setError(null);
    setCopied(false);

    try {
      const topics = parseTopics(topicsText);
      const hours = hoursValue.trim() ? Number(hoursValue) : defaultStudyHours;
      const payload: StudyPlanGenerateRequest = {
        topics,
        ...(hourMode === "per-topic"
          ? { hours_per_topic: hours }
          : { available_hours: hours }),
      };
      const result = await apiClient.generateStudyPlan(payload, controller.signal);
      if (controller.signal.aborted) return;
      if (!result.success || !result.data) {
        setPlan(null);
        setState("error");
        setError(result.message || "Something went wrong. Please try again.");
        return;
      }
      setPlan(result.data);
      setState("ready");
    } catch (cause) {
      if (controller.signal.aborted) return;
      const apiError = toApiClientError(cause);
      if (apiError.status === 400 || apiError.code === "INVALID_INPUT" || apiError.code === "VALIDATION_ERROR") {
        setErrors(mapBackendError(apiError.safeMessage));
        setError(null);
        setState("idle");
        return;
      }
      setPlan(null);
      setState("error");
      setError(apiError.safeMessage);
    }
  };

  const copy = async () => {
    if (!plan) return;
    try {
      await navigator.clipboard.writeText(planToText(plan));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return createElement(PlannerView, {
    state,
    error,
    plan,
    topicsText,
    hoursValue,
    hourMode,
    errors,
    copied,
    onTopicsChange: setTopicsText,
    onHoursChange: setHoursValue,
    onHourModeChange: setHourMode,
    onGenerate: () => void generate(),
    onRegenerate: () => void generate(),
    onCopy: () => void copy(),
  });
}
