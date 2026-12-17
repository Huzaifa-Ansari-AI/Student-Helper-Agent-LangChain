import { createElement, type ReactNode } from "react";
import { cn } from "../../lib/utils.ts";

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

/** Neutral empty/no-data state. */
export function EmptyState({ title, description, icon, action, className }: EmptyStateProps) {
  return createElement(
    "div",
    {
      className: cn(
        "flex flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] border border-dashed border-border bg-surface px-6 py-10 text-center",
        className,
      ),
    },
    icon ? createElement("div", { className: "text-foreground-muted", "aria-hidden": "true" }, icon) : null,
    createElement("div", { className: "space-y-1" },
      createElement("h3", { className: "text-sm font-semibold text-foreground" }, title),
      description ? createElement("p", { className: "max-w-sm text-sm text-foreground-muted" }, description) : null,
    ),
    action ? createElement("div", { className: "mt-1" }, action) : null,
  );
}
