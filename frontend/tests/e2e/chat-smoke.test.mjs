/**
 * Real-browser smoke for FE-005/FE-006 chat flows.
 * Runs against a local mock API and a local Next.js production build.
 * No provider keys, no network calls outside localhost.
 */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { connectBrowser, connectPage, launchBrowser } from "./cdp.mjs";
import { createMockApi } from "./mock-api.mjs";

const FRONTEND = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const API_PORT = 8000;
const NEXT_PORT = 3100 + Math.floor(Math.random() * 300);
const NEXT_URL = `http://127.0.0.1:${NEXT_PORT}`;

const SNAPSHOT = `(() => ({
  status: document.querySelector('[role="status"]')?.innerText ?? '',
  alert: document.querySelector('[role="alert"]')?.innerText ?? '',
  assistant: [...document.querySelectorAll('article[aria-label="Assistant message"]')].map((a) => a.firstElementChild?.firstElementChild?.innerText ?? ''),
  user: [...document.querySelectorAll('article[aria-label="Your message"]')].map((a) => a.firstElementChild?.firstElementChild?.innerText ?? ''),
  composer: document.querySelector('textarea')?.value ?? '',
  copied: [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Copied'),
  sessions: [...document.querySelectorAll('aside button')].map((b) => b.innerText),
  emptyState: document.body.innerText.includes('How can I help you study?'),
}))()`;

async function sendWithKeyboard(page, text) {
  const typed = await page.evaluate(`(() => {
    const ta = document.querySelector('textarea');
    if (!ta) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    setter.call(ta, ${JSON.stringify(text)});
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  assert.equal(typed, true, "composer should be available for typing");
  await waitFor(
    () =>
      page.evaluate(
        `![...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'Send message')?.disabled`,
      ),
    5000,
    "send button enabled after typing",
  );
  await page.evaluate(`document.querySelector('textarea').focus()`);
  await page.send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Enter",
    code: "Enter",
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13,
  });
  await page.send("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Enter",
    code: "Enter",
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13,
  });
}

function clickWithLabel(label) {
  return `(() => {
    const button = [...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === ${JSON.stringify(label)});
    if (!button) return false;
    button.click();
    return true;
  })()`;
}

function clickWithText(text) {
  return `(() => {
    const button = [...document.querySelectorAll('button')].find((b) => b.textContent.includes(${JSON.stringify(text)}));
    if (!button) return false;
    button.click();
    return true;
  })()`;
}

async function waitFor(check, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    last = await check();
    if (last) return last;
    await delay(100);
  }
  throw new Error(`Timed out waiting for ${label}; last value: ${JSON.stringify(last)}`);
}

function stopProcessTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    child.kill("SIGTERM");
  }
}

function stopPortListeners(port) {
  if (process.platform !== "win32") return;
  const output = spawnSync("netstat", ["-ano", "-p", "tcp"], { encoding: "utf8" }).stdout ?? "";
  const listenerPattern = new RegExp(`TCP\\s+\\S+:${port}\\s+\\S+\\s+LISTENING\\s+(\\d+)`, "i");
  const pids = new Set();
  for (const line of output.split(/\r?\n/)) {
    const match = line.match(listenerPattern);
    if (match) pids.add(match[1]);
  }
  for (const pid of pids) {
    spawnSync("taskkill", ["/PID", pid, "/T", "/F"], { stdio: "ignore" });
  }
}


async function auditPageA11y(page, route) {
  const issues = await page.evaluate(`(() => {
    const issues = [];
    const accessibleName = (el) => {
      const ariaLabel = (el.getAttribute('aria-label') || '').trim();
      if (ariaLabel) return ariaLabel;
      const labelledBy = (el.getAttribute('aria-labelledby') || '').trim();
      if (labelledBy) {
        const text = labelledBy.split(/\s+/).map((id) => document.getElementById(id)?.textContent?.trim() || '').join(' ').trim();
        if (text) return text;
      }
      const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (text) return text;
      const title = (el.getAttribute('title') || '').trim();
      if (title) return title;
      const alt = (el.getAttribute('alt') || '').trim();
      if (alt) return alt;
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') {
        const id = el.id;
        if (id) {
          const label = document.querySelector('label[for="' + CSS.escape(id) + '"]');
          const labelText = (label?.textContent || '').replace(/\s+/g, ' ').trim();
          if (labelText) return labelText;
        }
        const placeholder = (el.getAttribute('placeholder') || '').trim();
        if (placeholder) return placeholder;
        const value = (el.getAttribute('value') || '').trim();
        if (value) return value;
      }
      return '';
    };
    const visible = (el) => {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };
    if (!document.documentElement.getAttribute('lang')) issues.push('missing html[lang]');
    if (document.querySelectorAll('main').length !== 1) issues.push('expected exactly one main landmark');
    if (document.querySelectorAll('nav, [role="navigation"]').length < 1) issues.push('missing navigation landmark');
    if (document.querySelectorAll('header, [role="banner"]').length < 1) issues.push('missing header/banner landmark');
    const controls = [...document.querySelectorAll('a[href],button,input,select,textarea,[role="button"],[tabindex]')];
    for (const el of controls) {
      if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') continue;
      if (!visible(el)) continue;
      if (el.tabIndex > 0) issues.push('tabindex>0:' + el.tagName.toLowerCase());
      const name = accessibleName(el);
      if (!name) issues.push('missing accessible name:' + el.tagName.toLowerCase() + (el.id ? '#' + el.id : ''));
    }
    for (const img of document.querySelectorAll('img')) {
      if (!img.hasAttribute('alt')) issues.push('img missing alt');
    }
    return issues;
  })()`);
  assert.deepEqual(issues, [], `a11y issues on ${route}: ${JSON.stringify(issues)}`);
}

async function auditKeyboardReachable(page, route) {
  const result = await page.evaluate(`(() => {
    const visible = (el) => {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };
    const focusable = [...document.querySelectorAll('a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])')]
      .filter((el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true' && visible(el));
    const unreachable = [];
    for (const el of focusable) {
      el.focus();
      if (document.activeElement !== el && !el.contains(document.activeElement)) {
        unreachable.push((el.tagName.toLowerCase()) + (el.id ? '#' + el.id : '') + (el.getAttribute('aria-label') ? '[' + el.getAttribute('aria-label') + ']' : ''));
      }
    }
    return { total: focusable.length, unreachable };
  })()`);
  assert.equal(result.unreachable.length, 0, `unreachable controls on ${route}: ${JSON.stringify(result.unreachable)}`);
  assert.ok(result.total > 0, `expected focusable controls on ${route}`);
}

async function auditNoHorizontalOverflow(page, route, width = 320, height = 780) {
  await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 640 });
  await delay(300);
  const overflow = await page.evaluate(`(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, overflow: document.documentElement.scrollWidth - window.innerWidth }))()`);
  await page.send("Emulation.clearDeviceMetricsOverride");
  assert.ok(overflow.overflow <= 1, `horizontal overflow on ${route} at ${width}px: ${JSON.stringify(overflow)}`);
}

async function ready(page) {
  await waitFor(
    () => page.evaluate(`Boolean(document.querySelector('textarea'))`),
    20000,
    "chat composer",
  );
  await waitFor(
    () =>
      page.evaluate(
        `Object.keys(document.querySelector('textarea') ?? {}).some((key) => key.startsWith('__reactProps$'))`,
      ),
    20000,
    "React hydration on composer",
  );
  await waitFor(
    () => page.evaluate(`document.body.innerText.includes('How can I help you study?')`),
    10000,
    "empty chat state",
  );
}

test(
  "browser smoke covers dashboard, schedule, glossary, planner, settings, and chat flows",
  { timeout: 240_000 },
  async () => {
    assert.ok(
      existsSync(join(FRONTEND, ".next", "BUILD_ID")),
      "Run `npm run build` before the browser smoke test.",
    );

    const mock = createMockApi();
    const nextBin = join(FRONTEND, "node_modules", "next", "dist", "bin", "next");
    let next;
    let browser;
    let page;
    let browserCdp;

    try {
      await mock.listen(API_PORT);
      next = spawn(
        process.execPath,
        [nextBin, "start", "--port", String(NEXT_PORT), "--hostname", "127.0.0.1"],
        { cwd: FRONTEND, stdio: "ignore" },
      );
      await waitFor(
        async () => {
          try {
            return (await fetch(`${NEXT_URL}/chat`)).ok;
          } catch {
            return false;
          }
        },
        30000,
        "Next.js server",
      );

      browser = await launchBrowser();
      page = await connectPage(browser.port);
      browserCdp = await connectBrowser(browser.port);
      await page.send("Page.enable");
      await page.send("Runtime.enable");
      await browserCdp.send("Browser.grantPermissions", {
        origin: NEXT_URL,
        permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"],
      });
      // FE-007 dashboard smoke: real API data, quick actions, responsive layout.
      await page.send("Page.navigate", { url: `${NEXT_URL}/dashboard` });
      await waitFor(
        () =>
          page
            .evaluate(`document.body.innerText`)
            .then(
              (text) =>
                text.includes("Welcome back") &&
                text.includes("Monday, Wednesday") &&
                text.includes("No conversations yet"),
            )
            .catch(() => false),
        20000,
        "dashboard real course data and honest empty state",
      );
      assert.equal(
        await page.evaluate(
          `["/chat","/planner","/schedule","/glossary"].every((href) => Boolean(document.querySelector('a[href="' + href + '"]')))`,
        ),
        true,
        "dashboard quick action links",
      );
      await auditPageA11y(page, "/dashboard");
      await auditKeyboardReachable(page, "/dashboard");
      await auditNoHorizontalOverflow(page, "/dashboard", 320, 780);
      await auditNoHorizontalOverflow(page, "/dashboard", 768, 1024);
      await auditNoHorizontalOverflow(page, "/dashboard", 1280, 900);

      // FE-008 schedule smoke: real course data, search filter, unknown empty state.
      await page.send("Page.navigate", { url: `${NEXT_URL}/schedule` });
      await waitFor(
        () =>
          page
            .evaluate(`document.body.innerText`)
            .then(
              (text) =>
                text.includes("Course schedule") &&
                text.includes("Python") &&
                text.includes("Monday, Wednesday") &&
                text.includes("7-9 PM"),
            )
            .catch(() => false),
        20000,
        "schedule real course data",
      );
      const scheduleTyped = await page.evaluate(`(() => {
        const input = document.querySelector('input#course-search');
        if (!input) return false;
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(input, 'python');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      })()`);
      assert.equal(scheduleTyped, true, "schedule search input available");
      await waitFor(
        () =>
          page
            .evaluate(`(() => {
              const text = document.body.innerText;
              return text.includes('Python') && !text.includes('LangChain') && text.includes('1 course');
            })()`)
            .catch(() => false),
        10000,
        "schedule search filters results",
      );
      await page.evaluate(`(() => {
        const input = document.querySelector('input#course-search');
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(input, 'biology');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      })()`);
      await waitFor(
        () =>
          page
            .evaluate(`document.body.innerText.includes('No matching courses') && document.body.innerText.includes('biology')`)
            .catch(() => false),
        10000,
        "schedule unknown query empty state",
      );
      await auditPageA11y(page, "/schedule");
      await auditKeyboardReachable(page, "/schedule");
      await auditNoHorizontalOverflow(page, "/schedule", 320, 780);
      await auditNoHorizontalOverflow(page, "/schedule", 768, 1024);
      await auditNoHorizontalOverflow(page, "/schedule", 1280, 900);

      // FE-009 glossary smoke: real backend terms, debounced search, no-results state.
      await page.send("Page.navigate", { url: `${NEXT_URL}/glossary` });
      await waitFor(
        () =>
          page
            .evaluate(`document.body.innerText`)
            .then(
              (text) =>
                text.includes("AI glossary") &&
                text.includes("An LLM-based system that can use tools to complete tasks.") &&
                text.includes("A function an AI model can call to perform a task.") &&
                text.includes("3 terms"),
            )
            .catch(() => false),
        20000,
        "glossary real backend terms",
      );
      const glossaryTyped = await page.evaluate(`(() => {
        const input = document.querySelector('input#glossary-search');
        if (!input) return false;
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(input, 'llm');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      })()`);
      assert.equal(glossaryTyped, true, "glossary search input available");
      await waitFor(
        () =>
          page
            .evaluate(`(() => {
              const text = document.body.innerText;
              return text.includes('A Large Language Model trained to understand and generate text.') &&
                !text.includes('An LLM-based system that can use tools to complete tasks.') &&
                text.includes('1 term');
            })()`)
            .catch(() => false),
        10000,
        "glossary search returns real backend results",
      );
      await page.evaluate(`(() => {
        const input = document.querySelector('input#glossary-search');
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(input, 'biology');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      })()`);
      await waitFor(
        () =>
          page
            .evaluate(`document.body.innerText.includes('No results found') && document.body.innerText.includes('biology')`)
            .catch(() => false),
        10000,
        "glossary no-results state",
      );
      await auditPageA11y(page, "/glossary");
      await auditKeyboardReachable(page, "/glossary");
      await auditNoHorizontalOverflow(page, "/glossary", 320, 780);
      await auditNoHorizontalOverflow(page, "/glossary", 768, 1024);
      await auditNoHorizontalOverflow(page, "/glossary", 1280, 900);

      // FE-010 planner smoke: valid backend plan, inline validation, copy, regeneration.
      await page.send("Page.navigate", { url: `${NEXT_URL}/planner` });
      await waitFor(
        () =>
          page
            .evaluate(
              `document.body.innerText.includes('Study planner') && Boolean(document.querySelector('#planner-topics')) && Boolean(document.querySelector('#planner-hours'))`,
            )
            .catch(() => false),
        20000,
        "planner form",
      );
      await waitFor(
        () =>
          page
            .evaluate(
              `Object.keys(document.querySelector('#planner-topics') ?? {}).some((key) => key.startsWith('__reactProps$'))`,
            )
            .catch(() => false),
        20000,
        "React hydration on planner form",
      );
      await waitFor(
        () =>
          page
            .evaluate(
              `Object.keys(document.querySelector('form') ?? {}).some((key) => key.startsWith('__reactProps$'))`,
            )
            .catch(() => false),
        20000,
        "React hydration on planner submit form",
      );
      const plannerTyped = await page.evaluate(`(() => {
        const topics = document.querySelector('#planner-topics');
        const hours = document.querySelector('#planner-hours');
        if (!topics || !hours) return false;
        const topicsSetter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
        topicsSetter.call(topics, 'Python\\nLangChain');
        topics.dispatchEvent(new Event('input', { bubbles: true }));
        const hoursSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        hoursSetter.call(hours, '2');
        hours.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      })()`);
      assert.equal(plannerTyped, true, "planner topics and hours inputs available");
      assert.equal(
        await page.evaluate(`(() => {
          const form = document.querySelector('form');
          if (!form) return false;
          form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
          return true;
        })()`),
        true,
        "planner generate button",
      );
      await waitFor(
        () =>
          page
            .evaluate(`(() => {
              const text = document.body.innerText;
              return text.includes('Your study plan') &&
                text.includes('1. Python') &&
                text.includes('2. LangChain') &&
                text.includes('4 hours total') &&
                text.includes('Study one topic at a time, then review it before moving on.') &&
                text.includes('Plan ready');
            })()`)
            .catch(() => false),
        20000,
        "planner valid backend plan",
      );
      assert.equal(
        await page.evaluate(clickWithText("Regenerate plan")),
        true,
        "planner regenerate button",
      );
      await waitFor(
        () =>
          page
            .evaluate(
              `document.body.innerText.includes('Regenerated tip: recall each topic without notes, then check what you missed.')`,
            )
            .catch(() => false),
        10000,
        "planner regeneration",
      );
      await page.send("Page.bringToFront");
      await page.evaluate(`document.querySelector('#planner-hours').focus()`);
      assert.equal(await page.evaluate(clickWithText("Copy plan")), true, "planner copy button");
      await waitFor(
        () => page.evaluate(`document.body.innerText.includes('Copied')`).catch(() => false),
        5000,
        "planner copy feedback",
      );
      await page.evaluate(`(() => {
        const topics = document.querySelector('#planner-topics');
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
        setter.call(topics, '');
        topics.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      })()`);
      assert.equal(
        await page.evaluate(`(() => {
          const form = document.querySelector('form');
          if (!form) return false;
          form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
          return true;
        })()`),
        true,
        "planner generate with empty topics",
      );
      await waitFor(
        () =>
          page
            .evaluate(
              `document.body.innerText.includes('Add at least one topic.') && document.querySelector('#planner-topics').getAttribute('aria-invalid') === 'true'`,
            )
            .catch(() => false),
        10000,
        "planner inline validation",
      );
      await auditPageA11y(page, "/planner");
      await auditKeyboardReachable(page, "/planner");
      await auditNoHorizontalOverflow(page, "/planner", 320, 780);
      await auditNoHorizontalOverflow(page, "/planner", 768, 1024);
      await auditNoHorizontalOverflow(page, "/planner", 1280, 900);

      // FE-011 settings smoke: local preferences, confirmation, and no key fields.
      await page.send("Page.navigate", { url: `${NEXT_URL}/settings` });
      await waitFor(
        () =>
          page
            .evaluate(
              `document.body.innerText.includes('Settings') && Boolean(document.querySelector('#settings-show-tool-status')) && Boolean(document.querySelector('#settings-default-hours'))`,
            )
            .catch(() => false),
        20000,
        "settings form",
      );
      await waitFor(
        () =>
          page
            .evaluate(
              `Object.keys(document.querySelector('#settings-show-tool-status') ?? {}).some((key) => key.startsWith('__reactProps$'))`,
            )
            .catch(() => false),
        20000,
        "React hydration on settings form",
      );
      assert.equal(
        await page.evaluate(
          `Boolean(document.querySelector('input[type="password"]')) || document.body.innerText.toLowerCase().includes('api key')`,
        ),
        false,
        "settings shows no API key fields",
      );
      assert.equal(await page.evaluate(clickWithText("Dark")), true, "settings dark theme control");
      await waitFor(
        () =>
          page
            .evaluate(
              `window.localStorage.getItem('student-helper-theme') === 'dark' && document.documentElement.classList.contains('dark')`,
            )
            .catch(() => false),
        10000,
        "settings theme persists and applies",
      );
      assert.equal(
        await page.evaluate(`(() => {
          const checkbox = document.querySelector('#settings-show-tool-status');
          if (!checkbox || checkbox.checked !== true) return false;
          checkbox.click();
          return true;
        })()`),
        true,
        "settings tool status toggle",
      );
      await waitFor(
        () =>
          page
            .evaluate(`window.localStorage.getItem('student-helper-show-tool-status') === 'false'`)
            .catch(() => false),
        10000,
        "settings tool status persists",
      );
      await page.evaluate(`(() => {
        const input = document.querySelector('#settings-default-hours');
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(input, '3.5');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      })()`);
      await waitFor(
        () =>
          page
            .evaluate(`window.localStorage.getItem('student-helper-default-study-hours') === '3.5'`)
            .catch(() => false),
        10000,
        "settings default hours persist",
      );
      await page.send("Page.navigate", { url: `${NEXT_URL}/settings` });
      await waitFor(
        () =>
          page
            .evaluate(
              `document.querySelector('#settings-default-hours')?.value === '3.5' && document.querySelector('#settings-show-tool-status')?.checked === false`,
            )
            .catch(() => false),
        20000,
        "settings preferences survive reload",
      );
      assert.equal(
        await page.evaluate(clickWithText("Reset local preferences")),
        true,
        "settings reset control",
      );
      await waitFor(
        () =>
          page.evaluate(`document.querySelector('[role="dialog"]')?.innerText.includes('Reset local preferences?') ?? false`).catch(() => false),
        10000,
        "settings reset confirmation",
      );
      assert.equal(
        await page.evaluate(clickWithText("Reset preferences")),
        true,
        "settings confirm reset",
      );
      await waitFor(
        () =>
          page
            .evaluate(
              `window.localStorage.getItem('student-helper-show-tool-status') === null && window.localStorage.getItem('student-helper-default-study-hours') === null && window.localStorage.getItem('student-helper-theme') === 'system'`,
            )
            .catch(() => false),
        10000,
        "settings reset clears local preferences",
      );
      await auditPageA11y(page, "/settings");
      await auditKeyboardReachable(page, "/settings");
      await auditNoHorizontalOverflow(page, "/settings", 320, 780);
      await auditNoHorizontalOverflow(page, "/settings", 768, 1024);
      await auditNoHorizontalOverflow(page, "/settings", 1280, 900);

      await page.send("Page.navigate", { url: `${NEXT_URL}/chat` });
      await ready(page);

      // Keyboard send + incremental streaming + tool/status transitions.
      await sendWithKeyboard(page, "When is my next Python class?");
      const samples = [];
      const deadline = Date.now() + 15000;
      while (Date.now() < deadline) {
        const snapshot = await page.evaluate(SNAPSHOT);
        samples.push(snapshot);
        if (
          snapshot.assistant.some((text) => text.includes("Schedule found at 7 PM.")) &&
          snapshot.status === ""
        ) {
          break;
        }
        await delay(70);
      }

      const sampleSummary = JSON.stringify(
        samples.map((item) => ({ status: item.status, assistant: item.assistant[0] ?? "" })),
      );
      assert.ok(
        samples.some((item) => /Thinking\.\.\./.test(item.status)),
        `thinking status; samples: ${sampleSummary}`,
      );
      assert.ok(samples.some((item) => /course schedule/i.test(item.status)), "tool status/chip");
      assert.ok(
        samples.some((item) => /Generating response/i.test(item.status)),
        "generating status",
      );
      const assistantDrafts = [
        ...new Set(samples.map((item) => item.assistant[0] ?? "").filter(Boolean)),
      ];
      assert.ok(assistantDrafts.length >= 2, "assistant text rendered incrementally");
      const afterSend = await page.evaluate(SNAPSHOT);
      assert.deepEqual(afterSend.user, ["When is my next Python class?"]);
      assert.equal(afterSend.assistant.length, 1);
      assert.match(afterSend.assistant[0], /Schedule found at 7 PM\./);
      assert.equal(afterSend.status, "");

      // Clipboard copy of the assistant message.
      assert.equal(
        await page.evaluate(clickWithLabel("Copy assistant message")),
        true,
      );
      await waitFor(() => page.evaluate(SNAPSHOT).then((s) => s.copied), 5000, "copy feedback");
      const clipboard = await page.evaluate(`navigator.clipboard.readText()`);
      assert.match(clipboard, /Schedule found at 7 PM\./);

      // Regenerate replaces the last assistant in place (no duplicate turn).
      assert.equal(
        await page.evaluate(clickWithLabel("Regenerate last assistant response")),
        true,
      );
      const afterRegenerate = await waitFor(
        async () => {
          const snapshot = await page.evaluate(SNAPSHOT);
          return snapshot.assistant.some((text) => text.includes("Regenerated answer."))
            ? snapshot
            : null;
        },
        10000,
        "regenerated assistant",
      );
      assert.equal(afterRegenerate.assistant.length, 1);
      assert.equal(afterRegenerate.user.length, 1);
      assert.equal(afterRegenerate.assistant[0], "Regenerated answer.");

      // Forced stream failure (and failed fallback) then retry.
      await fetch(`http://127.0.0.1:${API_PORT}/__control`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ failNextStream: true, failNextChat: true }),
      });
      await sendWithKeyboard(page, "Trigger a stream failure");
      const failed = await waitFor(
        async () => {
          const snapshot = await page.evaluate(SNAPSHOT);
          return snapshot.alert ? snapshot : null;
        },
        10000,
        "stream error alert",
      );
      assert.match(failed.alert, /went wrong|try again/i);
      assert.equal(failed.composer, "Trigger a stream failure");
      assert.equal(failed.assistant.length, 1);
      assert.doesNotMatch(failed.assistant[0], /Trigger a stream failure/);

      assert.equal(await page.evaluate(clickWithText("Retry")), true);
      const retried = await waitFor(
        async () => {
          const snapshot = await page.evaluate(SNAPSHOT);
          return snapshot.user.length === 2 &&
            snapshot.assistant.length === 2 &&
            snapshot.assistant[1] === "Schedule found at 7 PM." &&
            snapshot.alert === ""
            ? snapshot
            : null;
        },
        15000,
        "retry recovery",
      );
      assert.equal(retried.assistant[1], "Schedule found at 7 PM.");
      assert.equal(retried.alert, "");

      // Session switch loads the selected session's persisted messages.
      const secondSession = await (
        await fetch(`http://127.0.0.1:${API_PORT}/api/v1/sessions`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ title: "Second session" }),
        })
      ).json();
      await fetch(`http://127.0.0.1:${API_PORT}/api/v1/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          session_id: secondSession.id,
          message: "Second session question",
        }),
      });
      await page.send("Page.reload", { ignoreCache: true });
      // Session buttons are rendered only after client hydration + API load,
      // so waiting for them is a stronger readiness signal than DOM presence.
      await waitFor(
        () =>
          page
            .evaluate(SNAPSHOT)
            .then((s) => s.sessions.some((text) => /Second session/.test(text)))
            .catch(() => false), // transient context loss while the page reloads
        20000,
        "session list refresh after reload",
      );
      assert.equal(
        await page.evaluate(clickWithText("Second session")),
        true,
      );
      const switched = await waitFor(
        async () => {
          const snapshot = await page.evaluate(SNAPSHOT);
          return snapshot.user.includes("Second session question") ? snapshot : null;
        },
        10000,
        "switched session messages",
      );
      assert.equal(switched.assistant.length, 1);
      assert.match(switched.assistant[0], /Second session answer\./);

      // Session deletion requires confirmation and removes the saved session.
      assert.equal(
        await page.evaluate(clickWithLabel("Delete conversation Second session")),
        true,
        "session delete control",
      );
      await waitFor(
        () =>
          page
            .evaluate(`document.querySelector('[role="dialog"]')?.innerText.includes('Delete this conversation?') ?? false`)
            .catch(() => false),
        10000,
        "session delete confirmation",
      );
      assert.equal(
        await page.evaluate(clickWithText("Delete conversation")),
        true,
        "confirm session deletion",
      );
      await waitFor(
        () =>
          page
            .evaluate(SNAPSHOT)
            .then((s) => s.sessions.every((text) => !/Second session/.test(text)))
            .catch(() => false),
        10000,
        "deleted session disappears from the list",
      );
      const remainingSessions = await (
        await fetch(`http://127.0.0.1:${API_PORT}/api/v1/sessions`)
      ).json();
      assert.equal(
        remainingSessions.some((session) => session.title === "Second session"),
        false,
        "backend session deleted",
      );

      await auditPageA11y(page, "/chat");
      await auditKeyboardReachable(page, "/chat");
      await auditNoHorizontalOverflow(page, "/chat", 320, 780);
      await auditNoHorizontalOverflow(page, "/chat", 768, 1024);
      await auditNoHorizontalOverflow(page, "/chat", 1280, 900);
    } finally {
      browserCdp?.close();
      page?.close();
      browser?.cleanup();
      stopProcessTree(next);
      stopPortListeners(NEXT_PORT);
      await mock.close();
    }
  },
);
