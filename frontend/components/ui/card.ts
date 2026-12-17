import { createElement, type HTMLAttributes } from "react";
import { cn } from "../../lib/utils.ts";

export type CardProps = HTMLAttributes<HTMLDivElement>;

/** Surface container. Uses tokenized border/radius/shadow for light/dark themes. */
export function Card({ className, ...props }: CardProps) {
  return createElement("div", {
    className: cn("rounded-[var(--radius-card)] border border-border bg-surface text-foreground shadow-[var(--shadow-sm)]", className),
    ...props,
  });
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return createElement("div", { className: cn("flex flex-col gap-1.5 p-5 pb-0", className), ...props });
}
export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return createElement("h3", { className: cn("text-base font-semibold tracking-tight", className), ...props });
}
export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return createElement("p", { className: cn("text-sm text-foreground-muted", className), ...props });
}
export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return createElement("div", { className: cn("p-5", className), ...props });
}
export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return createElement("div", { className: cn("flex items-center gap-3 p-5 pt-0", className), ...props });
}
