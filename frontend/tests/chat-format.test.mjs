import assert from "node:assert/strict";
import test from "node:test";

import {
  parseInlineMarkdown,
  parseMarkdownBlocks,
  sessionDisplayTitle,
} from "../lib/chat/format.ts";

test("parseMarkdownBlocks parses headings, lists, paragraphs, and fenced code", () => {
  const md = [
    "# Title",
    "",
    "Paragraph with text.",
    "",
    "- one",
    "- two",
    "",
    "1. first",
    "2. second",
    "",
    "```py",
    'print("hi")',
    "```",
  ].join("\n");
  const blocks = parseMarkdownBlocks(md);
  assert.deepEqual(blocks[0], { type: "heading", level: 1, text: "Title" });
  assert.deepEqual(blocks[1], { type: "paragraph", text: "Paragraph with text." });
  assert.deepEqual(blocks[2], { type: "unordered-list", items: ["one", "two"] });
  assert.deepEqual(blocks[3], { type: "ordered-list", items: ["first", "second"] });
  assert.deepEqual(blocks[4], { type: "code", language: "py", content: 'print("hi")' });
});

test("parseInlineMarkdown parses code, emphasis, strong, and links", () => {
  const tokens = parseInlineMarkdown("Use `pip` and **bold** and *ok* and [doc](https://example.com).");
  assert.ok(tokens.some((t) => t.type === "code" && t.value === "pip"));
  assert.ok(tokens.some((t) => t.type === "strong" && t.value === "bold"));
  assert.ok(tokens.some((t) => t.type === "emphasis" && t.value === "ok"));
  assert.ok(tokens.some((t) => t.type === "link" && t.href === "https://example.com" && t.label === "doc"));
});

test("sessionDisplayTitle falls back safely", () => {
  assert.equal(sessionDisplayTitle("  My chat  "), "My chat");
  assert.equal(sessionDisplayTitle(""), "New chat");
  assert.equal(sessionDisplayTitle(null), "New chat");
});
