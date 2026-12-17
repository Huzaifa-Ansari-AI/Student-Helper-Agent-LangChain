import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { Badge } from "../components/ui/badge.ts";
import { Button } from "../components/ui/button.ts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card.ts";
import { Dialog } from "../components/ui/dialog.ts";
import { Drawer } from "../components/ui/drawer.ts";
import { EmptyState } from "../components/ui/empty-state.ts";
import { ErrorState } from "../components/ui/error-state.ts";
import { Input } from "../components/ui/input.ts";
import { Select } from "../components/ui/select.ts";
import { Skeleton } from "../components/ui/skeleton.ts";
import { Textarea } from "../components/ui/textarea.ts";
import { Toast, ToastViewport } from "../components/ui/toast.ts";

function render(node) {
  return renderToStaticMarkup(node);
}

test("button renders variants, disabled, loading, and icon-only aria label", () => {
  const primary = render(createElement(Button, { variant: "primary" }, "Save"));
  assert.match(primary, /<button/);
  assert.match(primary, /bg-primary/);
  assert.match(primary, />Save</);

  const disabled = render(createElement(Button, { disabled: true }, "Save"));
  assert.match(disabled, /disabled/);

  const loading = render(createElement(Button, { loading: true }, "Saving"));
  assert.match(loading, /aria-busy="true"/);
  assert.match(loading, /disabled/);
  assert.match(loading, /animate-spin/);

  const iconOnly = render(createElement(Button, { "aria-label": "Open settings", variant: "ghost" }, "?"));
  assert.match(iconOnly, /aria-label="Open settings"/);
});

test("input/textarea/select render labels, hints, errors, and aria wiring", () => {
  const input = render(createElement(Input, { id: "email", label: "Email", hint: "Work email", error: "Required" }));
  assert.match(input, /for="email"/);
  assert.match(input, /id="email"/);
  assert.match(input, /aria-invalid="true"/);
  assert.match(input, /aria-describedby="email-error email-hint"|aria-describedby="email-error"/);
  assert.match(input, /id="email-error"/);
  assert.match(input, /role="alert"/);
  assert.match(input, />Required</);

  const textarea = render(createElement(Textarea, { id: "msg", label: "Message", disabled: true }));
  assert.match(textarea, /<textarea/);
  assert.match(textarea, /for="msg"/);
  assert.match(textarea, /disabled/);

  const select = render(createElement(Select, {
    id: "mode",
    label: "Mode",
    options: [
      { value: "light", label: "Light" },
      { value: "dark", label: "Dark" },
    ],
    error: "Choose one",
  }));
  assert.match(select, /<select/);
  assert.match(select, /for="mode"/);
  assert.match(select, /<option value="light"/);
  assert.match(select, /aria-invalid="true"/);
  assert.match(select, />Choose one</);
});

test("card and badge render tokenized structure", () => {
  const card = render(createElement(Card, null,
    createElement(CardHeader, null,
      createElement(CardTitle, null, "Title"),
      createElement(CardDescription, null, "Description"),
    ),
    createElement(CardContent, null, "Body"),
  ));
  assert.match(card, /bg-surface/);
  assert.match(card, /border-border/);
  assert.match(card, />Title</);
  assert.match(card, />Description</);
  assert.match(card, />Body</);

  const badge = render(createElement(Badge, { variant: "success" }, "Ready"));
  assert.match(badge, />Ready</);
  assert.match(badge, /text-success/);
});

test("skeleton, empty, and error states render", () => {
  const skeleton = render(createElement(Skeleton, { className: "h-4 w-20" }));
  assert.match(skeleton, /animate-pulse/);
  assert.match(skeleton, /aria-hidden="true"/);

  const empty = render(createElement(EmptyState, { title: "No sessions", description: "Start a new chat." }));
  assert.match(empty, /No sessions/);
  assert.match(empty, /Start a new chat/);

  const error = render(createElement(ErrorState, { message: "Please try again.", onRetry: () => {} , retryLabel: "Retry" }));
  assert.match(error, /role="alert"/);
  assert.match(error, /Please try again\./);
  assert.match(error, />Retry</);
});

test("dialog renders modal semantics when open and hides when closed", () => {
  const closed = render(createElement(Dialog, { open: false, onClose: () => {}, title: "Delete" }));
  assert.equal(closed, "");

  const open = render(createElement(Dialog, {
    open: true,
    onClose: () => {},
    title: "Delete session",
    description: "This cannot be undone.",
  }, "Body"));
  assert.match(open, /role="dialog"/);
  assert.match(open, /aria-modal="true"/);
  assert.match(open, /aria-labelledby="/);
  assert.match(open, /Delete session/);
  assert.match(open, /This cannot be undone\./);
  assert.match(open, /aria-label="Close dialog"/);
});

test("drawer renders dialog semantics and side positioning", () => {
  const left = render(createElement(Drawer, { open: true, onClose: () => {}, title: "Menu", side: "left" }, "Links"));
  assert.match(left, /role="dialog"/);
  assert.match(left, /aria-modal="true"/);
  assert.match(left, /Menu/);
  assert.match(left, /left-0/);

  const right = render(createElement(Drawer, { open: true, onClose: () => {}, title: "Details" }, "Body"));
  assert.match(right, /right-0/);
});

test("toast and viewport expose live-region/status semantics", () => {
  const toast = render(createElement(Toast, { id: "t1", title: "Saved", description: "Plan saved.", tone: "success", onDismiss: () => {} }));
  assert.match(toast, /role="status"/);
  assert.match(toast, /Saved/);
  assert.match(toast, /Plan saved\./);
  assert.match(toast, /aria-label="Dismiss notification"/);

  const danger = render(createElement(Toast, { id: "t2", title: "Failed", tone: "danger" }));
  assert.match(danger, /role="alert"/);

  const viewport = render(createElement(ToastViewport, {
    toasts: [
      { id: "1", title: "One" },
      { id: "2", title: "Two", tone: "warning" },
    ],
    onDismiss: () => {},
  }));
  assert.match(viewport, /aria-live="polite"/);
  assert.match(viewport, /aria-label="Notifications"/);
  assert.match(viewport, /One/);
  assert.match(viewport, /Two/);
});
