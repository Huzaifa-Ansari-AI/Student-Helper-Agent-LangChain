"use client";

import { createElement } from "react";
import { cn } from "../../lib/utils.ts";
import type { ToolStatusChip } from "../../lib/chat/stream.ts";

export interface ToolStatusIndicatorProps {
  label: string;
  chips: ToolStatusChip[];
  className?: string;
}

function chipClasses(status: ToolStatusChip["status"]): string {
  if (status === "completed") return "border-success/30 bg-success/10 text-success";
  if (status === "error") return "border-danger/30 bg-danger/10 text-danger";
  return "border-primary/30 bg-primary/10 text-primary";
}

function chipText(chip: ToolStatusChip): string {
  if (chip.status === "completed") return `${chip.label} ready`;
  if (chip.status === "error") return `${chip.label} unavailable`;
  return `Using ${chip.label}`;
}

/** Accessible live status for streaming chat. Renders labels only (no raw tool args/results). */
export function ToolStatusIndicator({ label, chips, className }: ToolStatusIndicatorProps) {
  return createElement(
    "div",
    {
      className: cn("space-y-2", className),
      "aria-live": "polite",
      "aria-atomic": "true",
      role: "status",
    },
    createElement(
      "div",
      { className: "flex items-center gap-2 text-xs text-foreground-muted" },
      createElement("span", {
        "aria-hidden": "true",
        className: "inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary/30 border-t-primary",
      }),
      createElement("span", null, label),
    ),
    chips.length > 0
      ? createElement(
          "div",
          { className: "flex flex-wrap gap-2" },
          ...chips.map((chip) =>
            createElement(
              "span",
              {
                key: chip.id,
                className: cn(
                  "inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-medium",
                  chipClasses(chip.status),
                ),
              },
              chipText(chip),
            ),
          ),
        )
      : null,
  );
}
