import {
  createElement,
  forwardRef,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";

import { cn } from "../../lib/utils.ts";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Visual style; defaults to primary. */
  variant?: ButtonVariant;
  /** Size; defaults to md. */
  size?: ButtonSize;
  /** Shows a spinner and disables interaction while preserving layout. */
  loading?: boolean;
  /** Optional leading icon. */
  leftIcon?: ReactNode;
  /** Optional trailing icon. */
  rightIcon?: ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-primary-foreground hover:bg-primary-hover border-transparent",
  secondary:
    "bg-surface text-foreground border-border hover:bg-surface-muted",
  ghost:
    "bg-transparent text-foreground-muted border-transparent hover:bg-surface-muted hover:text-foreground shadow-none",
  danger: "bg-danger text-white border-transparent hover:opacity-90",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs gap-1.5",
  md: "h-9 px-4 text-sm gap-2",
  lg: "h-11 px-5 text-sm gap-2.5",
};

function Spinner() {
  return createElement("span", {
    "aria-hidden": "true",
    className:
      "inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent",
  });
}

/**
 * Button primitive.
 * Accessibility: native <button>, visible focus ring via global :focus-visible,
 * supports icon-only usage with aria-label, exposes aria-busy when loading.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    className,
    variant = "primary",
    size = "md",
    loading = false,
    disabled,
    leftIcon,
    rightIcon,
    children,
    type = "button",
    ...props
  },
  ref,
) {
  const isDisabled = disabled || loading;
  return createElement(
    "button",
    {
      ref,
      type,
      className: cn(
        "inline-flex items-center justify-center whitespace-nowrap rounded-[var(--radius-input)] border font-medium shadow-[var(--shadow-sm)] transition-[background-color,color,border-color,opacity] duration-[var(--motion-fast)] ease-[var(--ease-out)]",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        "disabled:pointer-events-none disabled:opacity-50",
        variantClasses[variant],
        sizeClasses[size],
        className,
      ),
      disabled: isDisabled,
      "aria-busy": loading || undefined,
      ...props,
    },
    loading ? Spinner() : leftIcon,
    children,
    !loading ? rightIcon : null,
  );
});
