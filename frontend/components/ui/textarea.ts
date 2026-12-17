import { createElement, forwardRef, type TextareaHTMLAttributes } from "react";
import { cn } from "../../lib/utils.ts";

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
  containerClassName?: string;
}

/** Multiline textarea with label/hint/error and aria association. */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { id, label, hint, error, className, containerClassName, disabled, rows = 4, ...props },
  ref,
) {
  const inputId = id ?? props.name;
  const hintId = inputId && hint ? `${inputId}-hint` : undefined;
  const errorId = inputId && error ? `${inputId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;
  return createElement(
    "div",
    { className: cn("flex w-full min-w-0 flex-col gap-1.5", containerClassName) },
    label
      ? createElement("label", { htmlFor: inputId, className: "text-sm font-medium text-foreground" }, label)
      : null,
    createElement("textarea", {
      ref,
      id: inputId,
      rows,
      disabled,
      "aria-invalid": error ? true : undefined,
      "aria-describedby": describedBy,
      className: cn(
        "flex min-h-24 w-full min-w-0 rounded-[var(--radius-input)] border bg-surface px-3 py-2 text-sm text-foreground shadow-[var(--shadow-sm)]",
        "placeholder:text-foreground-muted/70 resize-y",
        "transition-[border-color,background-color] duration-[var(--motion-fast)] ease-[var(--ease-out)]",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        "disabled:cursor-not-allowed disabled:opacity-50",
        error ? "border-danger" : "border-border hover:border-foreground-muted/40",
        className,
      ),
      ...props,
    }),
    error
      ? createElement("p", { id: errorId, role: "alert", className: "text-xs text-danger" }, error)
      : hint
        ? createElement("p", { id: hintId, className: "text-xs text-foreground-muted" }, hint)
        : null,
  );
});
