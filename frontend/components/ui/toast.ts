"use client";

import { createElement, type ReactNode } from "react";
import { cn } from "../../lib/utils.ts";

export type ToastTone = "default" | "success" | "warning" | "danger";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone?: ToastTone;
}

export interface ToastProps extends ToastItem {
  onDismiss?: (id: string) => void;
  action?: ReactNode;
}

const toneClasses: Record<ToastTone, string> = {
  default: "border-border bg-surface text-foreground",
  success: "border-success/30 bg-surface text-foreground",
  warning: "border-warning/30 bg-surface text-foreground",
  danger: "border-danger/30 bg-surface text-foreground",
};

const toneDot: Record<ToastTone, string> = {
  default: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
};

/** Single toast notification. Use aria-live on the viewport for announcements. */
export function Toast({ id, title, description, tone = "default", onDismiss, action }: ToastProps) {
  return createElement(
    "div",
    {
      role: tone === "danger" ? "alert" : "status",
      className: cn(
        "pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-[var(--radius-card)] border p-4 shadow-[var(--shadow-md)]",
        toneClasses[tone],
      ),
    },
    createElement("span", { "aria-hidden": "true", className: cn("mt-1 h-2 w-2 shrink-0 rounded-full", toneDot[tone]) }),
    createElement("div", { className: "min-w-0 flex-1" },
      createElement("p", { className: "text-sm font-medium" }, title),
      description ? createElement("p", { className: "mt-1 text-xs text-foreground-muted" }, description) : null,
      action ? createElement("div", { className: "mt-2" }, action) : null,
    ),
    onDismiss
      ? createElement("button", {
          type: "button",
          "aria-label": "Dismiss notification",
          onClick: () => onDismiss(id),
          className: "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-input)] text-foreground-muted hover:bg-surface-muted hover:text-foreground",
        }, "\u00D7")
      : null,
  );
}

export interface ToastViewportProps {
  toasts: ToastItem[];
  onDismiss?: (id: string) => void;
  className?: string;
}

/** Toast container. aria-live makes screen readers announce updates. */
export function ToastViewport({ toasts, onDismiss, className }: ToastViewportProps) {
  return createElement(
    "div",
    {
      "aria-label": "Notifications",
      "aria-live": "polite",
      "aria-relevant": "additions",
      className: cn(
        "pointer-events-none fixed bottom-4 right-4 z-50 flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2",
        className,
      ),
    },
    ...toasts.map((toast) => createElement(Toast, { key: toast.id, ...toast, onDismiss })),
  );
}
