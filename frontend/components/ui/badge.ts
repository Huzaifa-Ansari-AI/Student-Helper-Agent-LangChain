import { createElement, type HTMLAttributes } from "react";
import { cn } from "../../lib/utils.ts";

export type BadgeVariant = "default" | "primary" | "success" | "warning" | "danger";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const variants: Record<BadgeVariant, string> = {
  default: "bg-surface-muted text-foreground-muted border-border",
  primary: "bg-primary/12 text-primary border-transparent",
  success: "bg-success/12 text-success border-transparent",
  warning: "bg-warning/12 text-warning border-transparent",
  danger: "bg-danger/12 text-danger border-transparent",
};

/** Small status/label pill. */
export function Badge({ className, variant = "default", ...props }: BadgeProps) {
  return createElement("span", {
    className: cn(
      "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
      variants[variant],
      className,
    ),
    ...props,
  });
}
