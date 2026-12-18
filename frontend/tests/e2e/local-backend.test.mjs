/**
 * FE-013 E2E core flows against a real local FastAPI backend.
 *
 * The backend is the real application factory with a deterministic stub agent
 * runtime and an isolated SQLite database. It makes no provider calls and uses
 * no secrets. The frontend is a locally built Next.js production server pointed
 * at that backend via NEXT_PUBLIC_API_BASE_URL.
 */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { connectBrowser, connectPage, launchBrowser } from "./cdp.mjs";

const FRONTEND = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const REPO_ROOT = join(FRONTEND, "..");
const API_PORT = 8000;
const NEXT_PORT = 3600 + Math.floor(Math.random() * 200);
const API_URL = `http://127.0.0.1:${API_PORT}`;
const NEXT_URL = `http://127.0.0.1:${NEXT_PORT}`;
const PYTHON = process.env.PYTHON_BIN || join(REPO_ROOT, ".venv", "Scripts", "python.exe");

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
  const pattern = new RegExp(`TCP\\s+\\S+:${port}\\s+\\S+\\s+LISTENING\\s+(\\d+)`, "i");
  const pids = new Set();
  for (const line of output.split(/\r?\n/)) {
    const match = line.match(pattern);
    if (match) pids.add(match[1]);
  }
  for (const pid of pids) {
    spawnSync("taskkill", ["/PID", pid, "/T", "/F"], { stdio: "ignore" });
  }
}

async function waitFor(check, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    try {
      last = await check();
    } catch (error) {
      last = String(error);
    }
    if (last) return last;
    await delay(120);
  }
  throw new Error(`Timed out waiting for ${label}; last value: ${JSON.stringify(last)}`);
}

async function waitForHttp(url, timeoutMs = 30000) {
  await waitFor(async () => {
    try {
      return (await fetch(url)).ok;
    } catch {
      return false;
    }
  }, timeoutMs, url);
}

async function bodyText(page) {
  return page.evaluate(`document.body.innerText`);
}

async function auditCriticalA11y(page, route) {
  const issues = await page.evaluate(`(() => {
    const issues = [];
    const accessibleName = (el) => {
      const ariaLabel = (el.getAttribute('aria-label') || '').trim();
      if (ariaLabel) return ariaLabel;
      const labelledBy = (el.getAttribute('aria-labelledby') || '').trim();
      if (labelledBy) {
        const text = labelledBy.split(/\\s+/).map((id) => document.getElementById(id)?.textContent?.trim() || '').join(' ').trim();
        if (text) return text;
      }
      const text = (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
      if (text) return text;
      const title = (el.getAttribute('title') || '').trim();
      if (title) return title;
      const alt = (el.getAttribute('alt') || '').trim();
      if (alt) return alt;
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') {
        const id = el.id;
        if (id) {
          const label = document.querySelector('label[for="' + CSS.escape(id) + '"]');
          const labelText = (label?.textContent || '').replace(/\\s+/g, ' ').trim();
          if (labelText) return labelText;
        }
        const placeholder = (el.getAttribute('placeholder') || '').trim();
        if (placeholder) return placeholder;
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
    if (document.querySelectorAll('main').length !== 1) issues.push('expected one main landmark');
    if (document.querySelectorAll('nav, [role="navigation"]').length < 1) issues.push('missing navigation landmark');
    if (document.querySelectorAll('header, [role="banner"]').length < 1) issues.push('missing header/banner landmark');
    for (const el of [...document.querySelectorAll('a[href],button,input,select,textarea,[role="button"],[tabindex]')]) {
      if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') continue;
      if (!visible(el)) continue;
      if (el.tabIndex > 0) issues.push('tabindex>0:' + el.tagName.toLowerCase());
      if (!accessibleName(el)) issues.push('missing accessible name:' + el.tagName.toLowerCase() + (el.id ? '#' + el.id : ''));
    }
    for (const img of document.querySelectorAll('img')) {
      if (!img.hasAttribute('alt')) issues.push('img missing alt');
    }
    return issues;
  })()`);
  assert.deepEqual(issues, [], `critical a11y issues on ${route}: ${JSON.stringify(issues)}`);
}

async function audit320Overflow(page, route) {
  await page.send("Emulation.setDeviceMetricsOverride", {
    width: 320,
    height: 780,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await delay(250);
  const overflow = await page.evaluate(
    `document.documentElement.scrollWidth - window.innerWidth`,
  );
  await page.send("Emulation.clearDeviceMetricsOverride");
  assert.ok(overflow <= 1, `horizontal overflow on ${route} at 320px: ${overflow}`);
}

async function setInput(page, selector, value, tag = "HTMLInputElement") {
  const ok = await page.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    const proto = ${JSON.stringify(tag)} === 'HTMLTextAreaElement' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  assert.equal(ok, true, `${selector} input available`);
}

test(
  "FE-013 E2E core flows pass against the real local backend",
  { timeout: 300_000 },
  async () => {
    assert.ok(existsSync(join(FRONTEND, ".next", "BUILD_ID")), "Run `npm run build` first.");
    assert.ok(existsSync(PYTHON), `Missing Python venv at ${PYTHON}`);

    let backend;
    let next;
    let browser;
    let page;
    let browserCdp;
    let dbDir;

    try {
      dbDir = mkdtempSync(join(tmpdir(), "student-helper-fe013-db-"));
      backend = spawn(
        PYTHON,
        [
          "frontend/tests/e2e/backend_server.py",
          "--host", "127.0.0.1",
          "--port", String(API_PORT),
          "--frontend-origin", NEXT_URL,
          "--db-path", join(dbDir, "e2e.db"),
        ],
        {
          cwd: REPO_ROOT,
          env: { ...process.env, PYTHONIOENCODING: "utf-8" },
          stdio: ["ignore", "pipe", "pipe"],
        },
      );
      let backendErr = "";
      backend.stderr.on("data", (chunk) => {
        backendErr += chunk.toString();
      });

      // The frontend build defaults to this API URL. Set it explicitly so the
      // test is deterministic regardless of ambient environment variables.
      next = spawn(
        process.execPath,
        [
          join(FRONTEND, "node_modules", "next", "dist", "bin", "next"),
          "start", "--port", String(NEXT_PORT), "--hostname", "127.0.0.1",
        ],
        {
          cwd: FRONTEND,
          env: { ...process.env, NEXT_PUBLIC_API_BASE_URL: `${API_URL}/api/v1` },
          stdio: ["ignore", "pipe", "pipe"],
        },
      );
      let nextErr = "";
      next.stderr.on("data", (chunk) => {
        nextErr += chunk.toString();
      });

      await waitForHttp(`${API_URL}/api/v1/health`);
      await waitForHttp(`${API_URL}/__control/health`);
      await waitForHttp(`${NEXT_URL}/chat`);

      browser = await launchBrowser();
      page = await connectPage(browser.port);
      browserCdp = await connectBrowser(browser.port);
      await page.send("Page.enable");
      await page.send("Runtime.enable");

      // Basic load + real backend data: dashboard.
      const started = Date.now();
      await page.send("Page.navigate", { url: `${NEXT_URL}/dashboard` });
      await waitFor(
        async () => {
          const text = await bodyText(page).catch(() => "");
          return text.includes("Welcome back") && text.includes("Monday, Wednesday");
        },
        20000,
        "dashboard real backend data",
      );
      assert.ok(Date.now() - started < 10000, "dashboard basic load smoke");
      await auditCriticalA11y(page, "/dashboard");

      // View schedule.
      await page.send("Page.navigate", { url: `${NEXT_URL}/schedule` });
      await waitFor(
        async () => {
          const text = await bodyText(page).catch(() => "");
          return text.includes("Course schedule") && text.includes("Python") && text.includes("LangChain");
        },
        20000,
        "schedule real backend data",
      );
      await auditCriticalA11y(page, "/schedule");
      await audit320Overflow(page, "/schedule");

      // Search glossary against real backend terms.
      await page.send("Page.navigate", { url: `${NEXT_URL}/glossary` });
      await waitFor(
        async () => {
          const text = await bodyText(page).catch(() => "");
          return text.includes("AI glossary") && text.includes("Agent") && text.includes("LLM");
        },
        20000,
        "glossary real backend data",
      );
      await setInput(page, "#glossary-search", "llm");
      await waitFor(
        async () => {
          const text = await bodyText(page).catch(() => "");
          return text.includes("A Large Language Model trained to understand and generate text.") &&
            !text.includes("An LLM-based system that can use tools to complete tasks.");
        },
        10000,
        "glossary search filters backend terms",
      );
      await auditCriticalA11y(page, "/glossary");

      // Generate a plan through the backend.
      await page.send("Page.navigate", { url: `${NEXT_URL}/planner` });
      await waitFor(
        async () => {
          const ok = await page.evaluate(
            `Boolean(document.querySelector('#planner-topics')) && Boolean(document.querySelector('#planner-hours'))`,
          ).catch(() => false);
          return ok;
        },
        20000,
        "planner form",
      );
      await setInput(page, "#planner-topics", "Python\nLangChain", "HTMLTextAreaElement");
      await setInput(page, "#planner-hours", "2");
      await waitFor(
        () => page.evaluate(
          `Object.keys(document.querySelector('form') ?? {}).some((key) => key.startsWith('__reactProps$'))`,
        ).catch(() => false),
        20000,
        "planner hydration",
      );
      const submitted = await page.evaluate(`(() => {
        const form = document.querySelector('form');
        if (!form) return false;
        form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        return true;
      })()`);
      assert.equal(submitted, true, "planner form submitted");
      await waitFor(
        async () => {
          const text = await bodyText(page).catch(() => "");
          if (text.includes("Your study plan") && text.includes("Python") &&
            text.includes("LangChain") && text.includes("4 hours total")) {
            return true;
          }
          if (text.includes("Add at least one topic.") || text.includes("Enter a valid") || text.includes("Something went wrong")) {
            throw new Error(`planner failed: ${text.slice(0, 500)}`);
          }
          return false;
        },
        20000,
        "planner generated backend plan",
      );
      await auditCriticalA11y(page, "/planner");

      // Send a chat message and observe streamed assistant output from the
      // real FastAPI /chat/stream endpoint.
      await page.send("Page.navigate", { url: `${NEXT_URL}/chat` });
      await waitFor(
        () => page.evaluate(`Boolean(document.querySelector('textarea'))`).catch(() => false),
        20000,
        "chat composer",
      );
      await waitFor(
        () => page.evaluate(
          `Object.keys(document.querySelector('textarea') ?? {}).some((key) => key.startsWith('__reactProps$'))`,
        ).catch(() => false),
        20000,
        "chat hydration",
      );
      await setInput(page, "textarea", "When is the Python class?", "HTMLTextAreaElement");
      await waitFor(
        () => page.evaluate(
          `![...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'Send message')?.disabled`,
        ).catch(() => false),
        5000,
        "send button enabled",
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
      await waitFor(
        async () => {
          const text = await page.evaluate(
            `[...document.querySelectorAll('article[aria-label="Assistant message"]')].map((a) => a.innerText).join('\\n')`,
          ).catch(() => "");
          return text.includes("Schedule found at 7 PM.");
        },
        30000,
        "chat streamed response from local backend",
      );
      const chat = await page.evaluate(`(() => ({
        user: [...document.querySelectorAll('article[aria-label="Your message"]')].map((a) => a.innerText).join('\\n'),
        assistant: [...document.querySelectorAll('article[aria-label="Assistant message"]')].map((a) => a.innerText).join('\\n'),
        alert: document.querySelector('[role="alert"]')?.innerText ?? '',
      }))()`);
      assert.match(chat.user, /When is the Python class\?/);
      assert.match(chat.assistant, /Schedule found at 7 PM\./);
      assert.equal(chat.alert, "");
      await auditCriticalA11y(page, "/chat");
      await audit320Overflow(page, "/chat");

      assert.equal(backendErr.includes("Traceback"), false, `backend errors: ${backendErr}`);
      assert.equal(nextErr.includes("Error:"), false, `next errors: ${nextErr}`);
    } finally {
      browserCdp?.close();
      page?.close();
      browser?.cleanup();
      stopProcessTree(next);
      stopProcessTree(backend);
      stopPortListeners(NEXT_PORT);
      stopPortListeners(API_PORT);
      if (dbDir) {
        try {
          rmSync(dbDir, { recursive: true, force: true });
        } catch {
          /* best effort */
        }
      }
    }
  },
);
