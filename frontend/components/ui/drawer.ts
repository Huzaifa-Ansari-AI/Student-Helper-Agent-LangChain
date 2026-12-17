"use client";

import {
  createElement,
  useEffect,
  useId,
  useRef,
  type ReactNode,
} from "react";
import { cn } from "../../lib/utils.ts";

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  side?: "left" | "right";
  className?: string;
}

/**
 * Drawer panel.
 * Accessibility: role="dialog", aria-modal, Escape closes, focus moves into drawer,
 * Tab is trapped, focus returns on close.
 */
export function Drawer({
  open,
  onClose,
  title,
  description,
  children,
  side = "right",
  className,
}: DrawerProps) {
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
      if (focusable.length === 0) { event.preventDefault(); panelRef.current.focus(); return; }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => { window.removeEventListener("keydown", onKeyDown); previousFocus.current?.focus?.(); };
  }, [open, onClose]);

  if (!open) return null;

  const sideClasses = side === "left" ? "left-0 border-r" : "right-0 border-l";

  return createElement(
    "div",
    { className: "fixed inset-0 z-50 flex", role: "presentation" },
    createElement("button", {
      type: "button",
      "aria-label": "Close drawer",
      className: "absolute inset-0 bg-slate-950/45",
      onClick: onClose,
      tabIndex: -1,
    }),
    createElement(
      "aside",
      {
        ref: panelRef,
        role: "dialog",
        "aria-modal": "true",
        "aria-labelledby": titleId,
        "aria-describedby": description ? descriptionId : undefined,
        tabIndex: -1,
        className: cn(
          "relative z-10 flex h-full w-[min(24rem,92vw)] max-w-full flex-col border-border bg-surface p-5 shadow-[var(--shadow-md)] outline-none",
          sideClasses,
          side === "left" ? "mr-auto" : "ml-auto",
          className,
        ),
      },
      createElement(
        "div",
        { className: "flex items-start justify-between gap-4 border-b border-border pb-4" },
        createElement("div", { className: "min-w-0 space-y-1" },
          createElement("h2", { id: titleId, className: "text-base font-semibold tracking-tight text-foreground" }, title),
          description ? createElement("p", { id: descriptionId, className: "text-sm text-foreground-muted" }, description) : null,
        ),
        createElement("button", {
          type: "button",
          "aria-label": "Close drawer",
          onClick: onClose,
          className: "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-input)] border border-border bg-surface text-foreground-muted hover:bg-surface-muted hover:text-foreground",
        }, "?"),
      ),
      createElement("div", { className: "min-h-0 flex-1 overflow-y-auto py-4 text-sm text-foreground" }, children),
    ),
  );
}
