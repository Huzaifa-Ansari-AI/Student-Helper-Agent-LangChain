import { createElement, type ReactNode } from "react";
import { cn } from "../../lib/utils.ts";
import { Button } from "./button.ts";

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
  icon?: ReactNode;
}

/** Error state with optional retry action. Message should be user-safe. */
export function ErrorState({
  title = "Something went wrong",
  message,
  onRetry,
  retryLabel = "Try again",
  className,
  icon,
}: ErrorStateProps) {
  return createElement(
    "div",
    {
      role: "alert",
      className: cn(
        "flex flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] border border-danger/20 bg-danger/5 px-6 py-8 text-center",
        className,
      ),
    },
    icon ? createElement("div", { className: "text-danger", "aria-hidden": "true" }, icon) : null,
    createElement("div", { className: "space-y-1" },
      createElement("h3", { className: "text-sm font-semibold text-foreground" }, title),
      createElement("p", { className: "max-w-sm text-sm text-foreground-muted" }, message),
    ),
    onRetry
      ? createElement(Button, { variant: "secondary", size: "sm", onClick: onRetry }, retryLabel)
      : null,
  );
}
