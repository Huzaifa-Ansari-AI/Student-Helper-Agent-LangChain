"use client";

import {
  createElement,
  useEffect,
  useId,
  useRef,
  type ReactNode,
} from "react";
import { cn } from "../../lib/utils.ts";

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  /** Footer actions (buttons). */
  footer?: ReactNode;
  className?: string;
}

/**
 * Modal dialog.
 * Accessibility: role="dialog", aria-modal, labelled by title, Escape closes,
 * focus moves to panel on open and returns to previously focused element on close.
 */
export function Dialog({ open, onClose, title, description, children, footer, className }: DialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocus.current = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) {
        event.preventDefault();
        panelRef.current.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      previousFocus.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return createElement(
    "div",
    { className: "fixed inset-0 z-50 flex items-center justify-center p-4", role: "presentation" },
    createElement("button", {
      type: "button",
      "aria-label": "Close dialog",
      className: "absolute inset-0 bg-slate-950/45",
      onClick: onClose,
      tabIndex: -1,
    }),
    createElement(
      "div",
      {
        ref: panelRef,
        role: "dialog",
        "aria-modal": "true",
        "aria-labelledby": titleId,
        "aria-describedby": description ? descriptionId : undefined,
        tabIndex: -1,
        className: cn(
          "relative z-10 w-full max-w-lg rounded-[var(--radius-panel)] border border-border bg-surface p-6 shadow-[var(--shadow-md)] outline-none",
          className,
        ),
      },
      createElement(
        "div",
        { className: "flex items-start justify-between gap-4" },
        createElement(
          "div",
          { className: "min-w-0 space-y-1" },
          createElement("h2", { id: titleId, className: "text-lg font-semibold tracking-tight text-foreground" }, title),
          description
            ? createElement("p", { id: descriptionId, className: "text-sm text-foreground-muted" }, description)
            : null,
        ),
        createElement(
          "button",
          {
            type: "button",
            "aria-label": "Close dialog",
            onClick: onClose,
            className:
              "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-input)] border border-border bg-surface text-foreground-muted hover:bg-surface-muted hover:text-foreground",
          },
          "\u00D7",
        ),
      ),
      children ? createElement("div", { className: "mt-4 text-sm text-foreground" }, children) : null,
      footer ? createElement("div", { className: "mt-6 flex flex-wrap justify-end gap-2" }, footer) : null,
    ),
  );
}
