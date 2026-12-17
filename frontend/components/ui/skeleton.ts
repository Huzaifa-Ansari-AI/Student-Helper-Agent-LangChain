import { createElement, type HTMLAttributes } from "react";
import { cn } from "../../lib/utils.ts";

export type SkeletonProps = HTMLAttributes<HTMLDivElement>;

/** Loading placeholder. Respects reduced motion via animate-pulse being subtle; can be styled. */
export function Skeleton({ className, ...props }: SkeletonProps) {
  return createElement("div", {
    "aria-hidden": "true",
    className: cn("animate-pulse rounded-[var(--radius-input)] bg-surface-muted", className),
    ...props,
  });
}
