/** Minimal Chrome DevTools Protocol helpers using Node's global WebSocket. */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const BROWSER_CANDIDATES = [
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
];

async function waitForHttp(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      /* not ready yet */
    }
    await delay(100);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

export async function launchBrowser() {
  const executable = BROWSER_CANDIDATES.find((candidate) => existsSync(candidate));
  if (!executable) throw new Error("No local Edge/Chrome executable found for E2E smoke.");

  const port = 9400 + Math.floor(Math.random() * 200);
  const userDataDir = mkdtempSync(join(tmpdir(), "student-helper-e2e-"));
  const child = spawn(
    executable,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      "--window-size=1280,900",
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  try {
    await waitForHttp(`http://127.0.0.1:${port}/json/version`);
  } catch (error) {
    child.kill();
    rmSync(userDataDir, { recursive: true, force: true });
    throw error;
  }

  return {
    port,
    child,
    cleanup() {
      child.kill();
      try {
        rmSync(userDataDir, { recursive: true, force: true });
      } catch {
        /* best effort */
      }
    },
  };
}

class CdpSession {
  constructor(webSocket) {
    this.webSocket = webSocket;
    this.nextId = 1;
    this.pending = new Map();
    webSocket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (!message.id) return;
      const handlers = this.pending.get(message.id);
      if (!handlers) return;
      this.pending.delete(message.id);
      if (message.error) handlers.reject(new Error(JSON.stringify(message.error)));
      else handlers.resolve(message.result);
    });
  }

  static async connect(url) {
    const webSocket = new WebSocket(url);
    await new Promise((resolve, reject) => {
      webSocket.addEventListener("open", resolve, { once: true });
      webSocket.addEventListener("error", () => reject(new Error(`WebSocket failed: ${url}`)), {
        once: true,
      });
    });
    return new CdpSession(webSocket);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.webSocket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const result = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails) {
      throw new Error(`Runtime.evaluate failed: ${result.exceptionDetails.text}`);
    }
    return result.result?.value;
  }

  close() {
    this.webSocket.close();
  }
}

export async function connectPage(port) {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page = targets.find((target) => target.type === "page");
  if (!page) throw new Error("No browser page target available.");
  return CdpSession.connect(page.webSocketDebuggerUrl);
}

export async function connectBrowser(port) {
  const info = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  return CdpSession.connect(info.webSocketDebuggerUrl);
}
