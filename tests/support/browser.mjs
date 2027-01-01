// A small Chrome driver for the page tests. It speaks the DevTools protocol
// over the WebSocket that Node ships with, so the tests need no packages.
//
// The tests skip when Chrome is not installed. Set CHROME_PATH to point at a
// Chrome or Chromium binary that is somewhere else.

import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const CHROME_PATHS = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/local/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
];

const KEYS = {
  Escape: { key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 },
  Enter: { key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" },
  Space: { key: " ", code: "Space", windowsVirtualKeyCode: 32, text: " " },
  Tab: { key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 },
};

/**
 * Find a Chrome binary on this machine.
 *
 * :return: The path, or null when none is installed.
 */
export function findChrome() {
  return CHROME_PATHS.find((candidate) => candidate && existsSync(candidate)) || null;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class Connection {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.waiting = new Map();
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      const entry = message.id ? this.waiting.get(message.id) : null;
      if (!entry) return;
      this.waiting.delete(message.id);
      if (message.error) entry.reject(new Error(message.error.message));
      else entry.resolve(message.result);
    });
  }

  send(method, params = {}, sessionId) {
    const id = this.nextId;
    this.nextId += 1;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.socket.send(JSON.stringify(payload));
    });
  }
}

class Page {
  constructor(connection, sessionId, targetId) {
    this.connection = connection;
    this.sessionId = sessionId;
    this.targetId = targetId;
  }

  /**
   * Run JavaScript in the page and return its value. Promises are awaited.
   *
   * :param expression: Source text of one expression.
   * :return: The value, copied out of the page.
   */
  async evaluate(expression) {
    const result = await this.connection.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    }, this.sessionId);
    if (result.exceptionDetails) {
      const detail = result.exceptionDetails;
      throw new Error("Page error: " + (detail.exception?.description || detail.text));
    }
    return result.result.value;
  }

  /**
   * Wait until an expression is truthy in the page.
   *
   * :param expression: Source text of one expression.
   * :param timeoutMs: How long to wait before failing.
   * :return: The truthy value.
   */
  async waitFor(expression, timeoutMs = 20000) {
    const started = Date.now();
    let last = null;
    while (Date.now() - started < timeoutMs) {
      try {
        const value = await this.evaluate(expression);
        if (value) return value;
      } catch (error) {
        last = error;
      }
      await sleep(50);
    }
    throw new Error("Timed out waiting for: " + expression + (last ? " (" + last.message + ")" : ""));
  }

  /**
   * Press one real key: Escape, Enter, Space or Tab.
   *
   * :param name: Key name.
   */
  async press(name) {
    const key = KEYS[name];
    if (!key) throw new Error("Unknown key " + name);
    await this.connection.send("Input.dispatchKeyEvent", { type: key.text ? "keyDown" : "rawKeyDown", ...key }, this.sessionId);
    await this.connection.send("Input.dispatchKeyEvent", { type: "keyUp", key: key.key, code: key.code, windowsVirtualKeyCode: key.windowsVirtualKeyCode }, this.sessionId);
  }

  async close() {
    await this.connection.send("Target.closeTarget", { targetId: this.targetId });
  }
}

/**
 * Start headless Chrome.
 *
 * :return: { newPage, close }, or null when Chrome is missing or did not start.
 */
export async function launchBrowser() {
  const chrome = findChrome();
  if (!chrome || typeof WebSocket !== "function") return null;
  const profile = mkdtempSync(path.join(os.tmpdir(), "desk-test-chrome-"));
  const args = [
    "--headless=new",
    "--remote-debugging-port=0",
    "--user-data-dir=" + profile,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-gpu",
    "--window-size=1440,980",
  ];
  if (process.platform === "linux") args.push("--no-sandbox");
  args.push("about:blank");
  const child = spawn(chrome, args, { stdio: ["ignore", "ignore", "pipe"] });
  const stop = () => {
    child.kill("SIGKILL");
    try {
      rmSync(profile, { recursive: true, force: true });
    } catch {
      // Chrome can still hold a file for a moment. The folder is temporary.
    }
  };
  const endpoint = await new Promise((resolve) => {
    let text = "";
    const timer = setTimeout(() => resolve(null), 30000);
    child.stderr.on("data", (chunk) => {
      text += chunk;
      const match = text.match(/DevTools listening on (ws:\/\/\S+)/);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    child.on("exit", () => {
      clearTimeout(timer);
      resolve(null);
    });
  });
  if (!endpoint) {
    stop();
    return null;
  }
  const socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", () => reject(new Error("Could not connect to Chrome")), { once: true });
  });
  const connection = new Connection(socket);
  return {
    async newPage(url) {
      const { targetId } = await connection.send("Target.createTarget", { url: "about:blank" });
      const { sessionId } = await connection.send("Target.attachToTarget", { targetId, flatten: true });
      await connection.send("Page.enable", {}, sessionId);
      await connection.send("Runtime.enable", {}, sessionId);
      const page = new Page(connection, sessionId, targetId);
      await connection.send("Page.navigate", { url }, sessionId);
      await page.waitFor("document.readyState === 'complete'");
      return page;
    },
    async close() {
      socket.close();
      stop();
    },
  };
}
