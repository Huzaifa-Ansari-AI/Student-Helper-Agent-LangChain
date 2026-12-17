import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { ChatMarkdown } from "../components/chat/chat-markdown.ts";
import { MessageBubble } from "../components/chat/message-bubble.ts";
import { MessageComposer } from "../components/chat/message-composer.ts";

test("ChatMarkdown renders paragraphs, lists, links, and code blocks", () => {
  const html = renderToStaticMarkup(createElement(ChatMarkdown, {
    content: "Hello **student**\n\n- item one\n\n```js\nconsole.log(1)\n```",
  }));
  assert.match(html, /Hello/);
  assert.match(html, /<strong[^>]*>student<\/strong>/);
  assert.match(html, /<li>/);
  assert.match(html, /<pre/);
  assert.match(html, /console\.log/);
  assert.match(html, /Copy/);
});

test("MessageBubble renders user and assistant roles distinctly", () => {
  const user = renderToStaticMarkup(createElement(MessageBubble, {
    message: { id: "u1", session_id: "s1", role: "user", content: "Hi", created_at: "2026-12-17T10:00:00Z", metadata: {} },
  }));
  const assistant = renderToStaticMarkup(createElement(MessageBubble, {
    message: { id: "a1", session_id: "s1", role: "assistant", content: "Hello", created_at: "2026-12-17T10:00:00Z", metadata: {} },
  }));
  assert.match(user, /Your message/);
  assert.match(user, />Hi</);
  assert.match(assistant, /Assistant message/);
  assert.match(assistant, />Hello</);
});

test("MessageComposer renders labeled textarea and send button", () => {
  const html = renderToStaticMarkup(createElement(MessageComposer, {
    value: "",
    onChange: () => {},
    onSend: () => {},
  }));
  assert.match(html, /for="[^"]+-message"/);
  assert.match(html, /Message/);
  assert.match(html, /Enter to send/);
  assert.match(html, /aria-label="Send message"/);
  assert.match(html, /Send/);
});
