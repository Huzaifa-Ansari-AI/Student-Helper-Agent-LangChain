import { createElement, forwardRef, type SelectHTMLAttributes } from "react";
import { cn } from "../../lib/utils.ts";

export interface SelectOption { value: string; label: string; disabled?: boolean }
export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
  options?: SelectOption[];
  placeholder?: string;
  containerClassName?: string;
}

/** Native select with label/hint/error. Uses native semantics for keyboard/a11y. */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { id, label, hint, error, options = [], placeholder, className, containerClassName, children, disabled, ...props },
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
    createElement(
      "select",
      {
        ref,
        id: inputId,
        disabled,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy,
        className: cn(
          "flex h-10 w-full min-w-0 rounded-[var(--radius-input)] border bg-surface px-3 py-2 text-sm text-foreground shadow-[var(--shadow-sm)]",
          "transition-[border-color,background-color] duration-[var(--motion-fast)] ease-[var(--ease-out)]",
          "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
          "disabled:cursor-not-allowed disabled:opacity-50",
          error ? "border-danger" : "border-border hover:border-foreground-muted/40",
          className,
        ),
        ...props,
      },
      placeholder ? createElement("option", { value: "" }, placeholder) : null,
      options.length > 0
        ? options.map((o) => createElement("option", { key: o.value, value: o.value, disabled: o.disabled }, o.label))
        : children,
    ),
    error
      ? createElement("p", { id: errorId, role: "alert", className: "text-xs text-danger" }, error)
      : hint
        ? createElement("p", { id: hintId, className: "text-xs text-foreground-muted" }, hint)
        : null,
  );
});
