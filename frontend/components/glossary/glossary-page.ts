"use client";

import { createElement, useEffect, useState } from "react";
import { apiClient } from "../../lib/api/client.ts";
import { toApiClientError } from "../../lib/api/errors.ts";
import { cn } from "../../lib/utils.ts";
import type { GlossaryTerm } from "../../types/api.ts";
import { Badge } from "../ui/badge.ts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card.ts";
import { EmptyState } from "../ui/empty-state.ts";
import { ErrorState } from "../ui/error-state.ts";
import { Input } from "../ui/input.ts";
import { Skeleton } from "../ui/skeleton.ts";

export type GlossaryLoadState = "loading" | "ready" | "error";

export interface GlossaryViewProps {
  state: GlossaryLoadState;
  error: string | null;
  terms: GlossaryTerm[];
  query: string;
  selectedTermId: string | null;
  onQueryChange: (value: string) => void;
  onSelectTerm: (id: string) => void;
  onRelatedTerm: (term: string) => void;
  onRetry: () => void;
}

const SEARCH_DEBOUNCE_MS = 250;

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

/** Resolve a related-term label to a loaded term by id, name, or alias. */
export function findTermByLabel(terms: GlossaryTerm[], label: string): GlossaryTerm | undefined {
  const key = normalize(label);
  return terms.find((term) =>
    [term.id, term.term, ...term.aliases].some((item) => normalize(item) === key),
  );
}

function TermCard({
  term,
  selected,
  onSelect,
}: {
  term: GlossaryTerm;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  return createElement(
    "button",
    {
      type: "button",
      onClick: () => onSelect(term.id),
      "aria-pressed": selected,
      className: cn(
        "w-full rounded-[var(--radius-card)] border bg-surface p-4 text-left shadow-[var(--shadow-sm)]",
        "transition-[border-color,background-color] duration-[var(--motion-fast)] ease-[var(--ease-out)]",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        selected ? "border-primary bg-primary/5" : "border-border hover:border-foreground-muted/40",
      ),
    },
    createElement(
      "div",
      { className: "flex flex-wrap items-center justify-between gap-2" },
      createElement("span", { className: "text-sm font-semibold text-foreground" }, term.term),
      term.category
        ? createElement(Badge, { variant: "primary" }, term.category)
        : null,
    ),
    createElement("p", { className: "mt-2 text-sm leading-6 text-foreground-muted" }, term.definition),
  );
}

function TermDetail({
  term,
  onRelatedTerm,
}: {
  term: GlossaryTerm;
  onRelatedTerm: (label: string) => void;
}) {
  return createElement(
    Card,
    { "aria-labelledby": "glossary-detail-heading" },
    createElement(
      CardHeader,
      null,
      createElement(
        "div",
        { className: "flex flex-wrap items-center gap-2" },
        createElement(
          CardTitle,
          { id: "glossary-detail-heading" },
          term.term,
        ),
        term.category ? createElement(Badge, { variant: "primary" }, term.category) : null,
      ),
      createElement(CardDescription, null, "Definition"),
    ),
    createElement(
      CardContent,
      null,
      createElement("p", { className: "text-sm leading-7 text-foreground" }, term.definition),
      term.example
        ? createElement(
            "div",
            { className: "mt-5 rounded-[var(--radius-card)] border border-border bg-background p-4" },
            createElement(
              "p",
              { className: "text-xs font-medium uppercase tracking-[0.08em] text-foreground-muted" },
              "Example",
            ),
            createElement("p", { className: "mt-2 text-sm text-foreground" }, term.example),
          )
        : null,
      term.aliases.length > 0
        ? createElement(
            "div",
            { className: "mt-5" },
            createElement(
              "p",
              { className: "text-xs font-medium uppercase tracking-[0.08em] text-foreground-muted" },
              "Also known as",
            ),
            createElement(
              "div",
              { className: "mt-2 flex flex-wrap gap-2" },
              ...term.aliases.map((alias) =>
                createElement(Badge, { key: alias, variant: "default" }, alias),
              ),
            ),
          )
        : null,
      term.related_terms.length > 0
        ? createElement(
            "div",
            { className: "mt-5" },
            createElement(
              "p",
              { className: "text-xs font-medium uppercase tracking-[0.08em] text-foreground-muted" },
              "Related terms",
            ),
            createElement(
              "div",
              { className: "mt-2 flex flex-wrap gap-2" },
              ...term.related_terms.map((related) =>
                createElement(
                  "button",
                  {
                    key: related,
                    type: "button",
                    onClick: () => onRelatedTerm(related),
                    "aria-label": `View ${related}`,
                    className:
                      "inline-flex items-center rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-foreground-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                  },
                  related,
                ),
              ),
            ),
          )
        : null,
    ),
  );
}

function LoadingResults() {
  return createElement(
    "div",
    { className: "grid gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]", "aria-label": "Loading glossary terms" },
    createElement(
      "div",
      { className: "space-y-3" },
      ...Array.from({ length: 4 }).map((_, index) =>
        createElement(
          "div",
          { key: index, className: "rounded-[var(--radius-card)] border border-border bg-surface p-4" },
          createElement(Skeleton, { className: "h-4 w-24" }),
          createElement(Skeleton, { className: "mt-3 h-4 w-full" }),
        ),
      ),
    ),
    createElement(
      "div",
      { className: "rounded-[var(--radius-card)] border border-border bg-surface p-6" },
      createElement(Skeleton, { className: "h-6 w-32" }),
      createElement(Skeleton, { className: "mt-4 h-4 w-full" }),
      createElement(Skeleton, { className: "mt-2 h-4 w-4/5" }),
    ),
  );
}

/** Presentational glossary view; data and state are passed in for unit testing. */
export function GlossaryView({
  state,
  error,
  terms,
  query,
  selectedTermId,
  onQueryChange,
  onSelectTerm,
  onRelatedTerm,
  onRetry,
}: GlossaryViewProps) {
  const selected = terms.find((term) => term.id === selectedTermId) ?? terms[0] ?? null;
  const hasQuery = normalize(query).length > 0;

  return createElement(
    "div",
    { className: "space-y-6" },
    createElement(
      "section",
      {
        className:
          "rounded-[var(--radius-panel)] border border-border bg-surface p-6 shadow-[var(--shadow-sm)] sm:p-8",
        "aria-labelledby": "glossary-heading",
      },
      createElement("p", { className: "text-xs font-medium uppercase tracking-[0.08em] text-foreground-muted" }, "Glossary"),
      createElement(
        "h1",
        { id: "glossary-heading", className: "mt-3 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl" },
        "AI glossary",
      ),
      createElement(
        "p",
        { className: "mt-2 max-w-2xl text-sm leading-6 text-foreground-muted sm:text-base" },
        "Search real glossary data for clear, beginner-friendly explanations.",
      ),
      createElement(
        "div",
        { className: "mt-5 max-w-xl" },
        createElement(Input, {
          id: "glossary-search",
          label: "Search terms",
          type: "search",
          value: query,
          onChange: (event) => onQueryChange((event.target as HTMLInputElement).value),
          placeholder: "Search by term or alias",
          hint: "Results update after a short pause.",
          autoComplete: "off",
        }),
      ),
    ),

    state === "error"
      ? createElement(ErrorState, {
          title: "Couldn't load glossary",
          message: error ?? "Something went wrong. Please try again.",
          onRetry,
        })
      : state === "loading"
        ? createElement(LoadingResults)
        : terms.length === 0
          ? createElement(EmptyState, {
              title: hasQuery ? "No results found" : "No glossary terms available",
              description: hasQuery
                ? `No terms match “${query.trim()}”. Try a term or alias.`
                : "Glossary terms will appear here when the backend has data.",
            })
          : createElement(
              "div",
              { className: "grid gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]" },
              createElement(
                "section",
                { "aria-label": "Glossary terms", className: "min-w-0 space-y-3" },
                createElement(
                  "div",
                  { className: "flex items-center justify-between gap-3" },
                  createElement("h2", { className: "text-lg font-semibold text-foreground" }, "Terms"),
                  createElement(
                    "p",
                    { "aria-live": "polite", className: "text-sm text-foreground-muted" },
                    `${terms.length} ${terms.length === 1 ? "term" : "terms"}`,
                  ),
                ),
                createElement(
                  "div",
                  { className: "space-y-3" },
                  ...terms.map((term) =>
                    createElement(TermCard, {
                      key: term.id,
                      term,
                      selected: selected?.id === term.id,
                      onSelect: onSelectTerm,
                    }),
                  ),
                ),
              ),
              selected
                ? createElement(TermDetail, { term: selected, onRelatedTerm })
                : null,
            ),
  );
}

/** Client container: debounces search and loads real glossary data from the backend. */
export function GlossaryPageClient() {
  const [query, setQuery] = useState("");
  const [retryToken, setRetryToken] = useState(0);
  const [state, setState] = useState<GlossaryLoadState>("loading");
  const [error, setError] = useState<string | null>(null);
  const [terms, setTerms] = useState<GlossaryTerm[]>([]);
  const [selectedTermId, setSelectedTermId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void (async () => {
        setState("loading");
        setError(null);
        try {
          const result = await apiClient.listGlossary(query, controller.signal);
          if (controller.signal.aborted) return;
          if (!result.success || !Array.isArray(result.data)) {
            setTerms([]);
            setSelectedTermId(null);
            setState("error");
            setError(result.message || "Something went wrong. Please try again.");
            return;
          }
          const data = result.data;
          setTerms(data);
          setSelectedTermId((current) =>
            data.some((item) => item.id === current) ? current : data[0]?.id ?? null,
          );
          setState("ready");
        } catch (cause) {
          if (controller.signal.aborted) return;
          setState("error");
          setError(toApiClientError(cause).safeMessage);
        }
      })();
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, retryToken]);

  const handleRelatedTerm = (label: string) => {
    const match = findTermByLabel(terms, label);
    if (match) setSelectedTermId(match.id);
    else setQuery(label);
  };

  return createElement(GlossaryView, {
    state,
    error,
    terms,
    query,
    selectedTermId,
    onQueryChange: setQuery,
    onSelectTerm: setSelectedTermId,
    onRelatedTerm: handleRelatedTerm,
    onRetry: () => setRetryToken((value) => value + 1),
  });
}
