"use client";

import { createElement, useState } from "react";
import { parseInlineMarkdown, parseMarkdownBlocks } from "../../lib/chat/format.ts";
import { cn } from "../../lib/utils.ts";

function Inline({ text }: { text: string }) {
  const tokens = parseInlineMarkdown(text);
  return createElement(
    "span",
    null,
    ...tokens.map((token, index) => {
      if (token.type === "code") {
        return createElement(
          "code",
          {
            key: index,
            className:
              "rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground",
          },
          token.value,
        );
      }
      if (token.type === "strong") {
        return createElement("strong", { key: index, className: "font-semibold text-foreground" }, token.value);
      }
      if (token.type === "emphasis") {
        return createElement("em", { key: index }, token.value);
      }
      if (token.type === "link") {
        return createElement(
          "a",
          {
            key: index,
            href: token.href,
            target: "_blank",
            rel: "noreferrer noopener",
            className: "text-primary underline underline-offset-2",
          },
          token.label,
        );
      }
      return createElement("span", { key: index }, token.value);
    }),
  );
}

function CodeBlock({ content, language }: { content: string; language: string | null }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return createElement(
    "div",
    { className: "my-3 overflow-hidden rounded-[var(--radius-card)] border border-border bg-slate-950" },
    createElement(
      "div",
      { className: "flex items-center justify-between gap-2 border-b border-slate-800 px-3 py-2" },
      createElement("span", { className: "font-mono text-[11px] uppercase tracking-[0.08em] text-slate-400" }, language ?? "code"),
      createElement(
        "button",
        {
          type: "button",
          onClick: () => void copy(),
          className:
            "rounded-[var(--radius-input)] px-2 py-1 text-xs text-slate-300 transition-colors hover:bg-slate-800 hover:text-white",
          "aria-label": "Copy code block",
        },
        copied ? "Copied" : "Copy",
      ),
    ),
    createElement(
      "pre",
      { className: "overflow-x-auto p-3 text-xs leading-6 text-slate-100" },
      createElement("code", { className: "font-mono" }, content),
    ),
  );
}

export function ChatMarkdown({ content, className }: { content: string; className?: string }) {
  const blocks = parseMarkdownBlocks(content);
  if (blocks.length === 0) {
    return createElement("p", { className: cn("text-sm text-foreground-muted", className) }, "");
  }

  return createElement(
    "div",
    { className: cn("space-y-3 text-sm leading-6 text-foreground", className) },
    ...blocks.map((block, index) => {
      if (block.type === "heading") {
        const Tag = block.level === 1 ? "h3" : block.level === 2 ? "h4" : "h5";
        return createElement(
          Tag,
          { key: index, className: "font-semibold tracking-tight text-foreground" },
          createElement(Inline, { text: block.text }),
        );
      }
      if (block.type === "unordered-list") {
        return createElement(
          "ul",
          { key: index, className: "list-disc space-y-1 pl-5 marker:text-foreground-muted" },
          ...block.items.map((item, itemIndex) =>
            createElement("li", { key: itemIndex }, createElement(Inline, { text: item })),
          ),
        );
      }
      if (block.type === "ordered-list") {
        return createElement(
          "ol",
          { key: index, className: "list-decimal space-y-1 pl-5 marker:text-foreground-muted" },
          ...block.items.map((item, itemIndex) =>
            createElement("li", { key: itemIndex }, createElement(Inline, { text: item })),
          ),
        );
      }
      if (block.type === "code") {
        return createElement(CodeBlock, { key: index, content: block.content, language: block.language });
      }
      return createElement("p", { key: index, className: "whitespace-pre-wrap break-words" }, createElement(Inline, { text: block.text }));
    }),
  );
}
