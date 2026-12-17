import {
  createElement,
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";

import { cn } from "../../lib/utils.ts";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  containerClassName?: string;
  leading?: ReactNode;
}

/** Text input with label/hint/error. Associates error/hint via aria-describedby. */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { id, label, hint, error, className, containerClassName, leading, disabled, ...props },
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
      ? createElement(
          "label",
          { htmlFor: inputId, className: "text-sm font-medium text-foreground" },
          label,
        )
      : null,
    createElement(
      "div",
      { className: "relative w-full" },
      leading
        ? createElement(
            "span",
            { className: "pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-foreground-muted" },
            leading,
          )
        : null,
      createElement("input", {
        ref,
        id: inputId,
        disabled,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy,
        className: cn(
          "flex h-10 w-full min-w-0 rounded-[var(--radius-input)] border bg-surface px-3 py-2 text-sm text-foreground shadow-[var(--shadow-sm)]",
          "placeholder:text-foreground-muted/70",
          "transition-[border-color,background-color] duration-[var(--motion-fast)] ease-[var(--ease-out)]",
          "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
          "disabled:cursor-not-allowed disabled:opacity-50",
          error ? "border-danger" : "border-border hover:border-foreground-muted/40",
          leading ? "pl-9" : undefined,
          className,
        ),
        ...props,
      }),
    ),
    error
      ? createElement("p", { id: errorId, role: "alert", className: "text-xs text-danger" }, error)
      : hint
        ? createElement("p", { id: hintId, className: "text-xs text-foreground-muted" }, hint)
        : null,
  );
});
