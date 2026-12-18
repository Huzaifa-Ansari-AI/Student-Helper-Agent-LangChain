"use client";

import { createElement } from "react";
import type { ChatMessageResponse } from "../../types/api.ts";
import { formatMessageTimestamp } from "../../lib/chat/format.ts";
import { cn } from "../../lib/utils.ts";
import { ChatMarkdown } from "./chat-markdown.ts";

export interface MessageBubbleProps {
  message: ChatMessageResponse;
  /** Optional status label shown under assistant message (FE-006 uses streaming). */
  status?: string | null;
}

export function MessageBubble({ message, status }: MessageBubbleProps) {
  const isUser = message.role === "user";
  const timestamp = formatMessageTimestamp(message.created_at);

  return createElement(
    "article",
    {
      className: cn("flex w-full", isUser ? "justify-end" : "justify-start"),
      "aria-label": isUser ? "Your message" : "Assistant message",
    },
    createElement(
      "div",
      { className: cn("max-w-[min(42rem,100%)] space-y-1.5", isUser ? "items-end" : "items-start") },
      createElement(
        "div",
        {
          className: cn(
            "rounded-[var(--radius-card)] border px-4 py-3 shadow-[var(--shadow-sm)]",
            isUser
              ? "border-primary/20 bg-primary text-primary-foreground"
              : "border-border bg-surface text-foreground",
          ),
        },
        isUser
          ? createElement("p", { className: "whitespace-pre-wrap break-words text-sm leading-6" }, message.content)
          : createElement(ChatMarkdown, {
              content: message.content,
              className: "text-foreground",
            }),
      ),
      createElement(
        "div",
        { className: cn("flex items-center gap-2 px-1 text-[11px] text-foreground-muted", isUser ? "justify-end" : "justify-start") },
        createElement("span", null, isUser ? "You" : "Assistant"),
        timestamp ? createElement("span", { "aria-hidden": "true" }, "\u00B7") : null,
        timestamp ? createElement("time", { dateTime: message.created_at }, timestamp) : null,
        status ? createElement("span", { className: "text-primary" }, status) : null,
      ),
    ),
  );
}
