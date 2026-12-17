"use client";

import { createElement, useId, type KeyboardEvent } from "react";
import { Button } from "../ui/button.ts";
import { Textarea } from "../ui/textarea.ts";

export interface MessageComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled?: boolean;
  sending?: boolean;
}

export function MessageComposer({ value, onChange, onSend, disabled = false, sending = false }: MessageComposerProps) {
  const inputId = useId();
  const canSend = !disabled && !sending && value.trim().length > 0;

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (canSend) onSend();
    }
  }

  return createElement(
    "div",
    { className: "border-t border-border bg-surface/95 p-3 sm:p-4" },
    createElement(
      "div",
      { className: "mx-auto flex w-full max-w-4xl flex-col gap-3" },
      createElement(Textarea, {
        id: `${inputId}-message`,
        label: "Message",
        name: "message",
        value,
        onChange: (e) => onChange((e.target as HTMLTextAreaElement).value),
        onKeyDown: handleKeyDown,
        placeholder: "Ask about a course schedule, glossary term, or study plan...",
        rows: 3,
        disabled: disabled || sending,
        hint: "Enter to send. Shift+Enter for a new line.",
        className: "min-h-[96px] resize-y",
      }),
      createElement(
        "div",
        { className: "flex items-center justify-between gap-3" },
        createElement("p", { className: "text-xs text-foreground-muted" }, "Responses use backend course/glossary data when available."),
        createElement(Button, {
          type: "button",
          onClick: onSend,
          disabled: !canSend,
          loading: sending,
          "aria-label": "Send message",
        }, "Send"),
      ),
    ),
  );
}
