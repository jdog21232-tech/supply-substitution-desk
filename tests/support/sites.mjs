// Serve the four assembled sites on four free ports in a row for the page
// tests. The desk on port P finds the suppliers on P + 1, P + 2 and P + 3,
// the same layout as the local demo on 8081 to 8084. The tests never use
// those demo ports, so a running demo is left alone.

import { spawn } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SERVE = path.join(ROOT, "vendor", "agentify-website", "scripts", "serve_site.mjs");
const FOLDERS = ["dist/desk", "dist/supplier-a", "dist/supplier-b", "dist/supplier-c"];

function portIsFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.listen(port, "127.0.0.1", () => server.close(() => resolve(true)));
  });
}

async function freeBasePort() {
  for (let base = 24100; base < 24900; base += 10) {
    const free = await Promise.all([0, 1, 2, 3].map((offset) => portIsFree(base + offset)));
    if (free.every(Boolean)) return base;
  }
  throw new Error("No four free ports in a row");
}

async function waitForSite(url) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("Site did not start: " + url);
}

/**
 * Start the desk and the three sample supplier sites.
 *
 * :return: { desk, suppliers, stop } with the site URLs.
 */
export async function startSites() {
  const base = await freeBasePort();
  const children = FOLDERS.map((folder, index) => spawn(
    process.execPath,
    [SERVE, path.join(ROOT, folder), "--host", "127.0.0.1", "--port", String(base + index)],
    { stdio: "ignore" },
  ));
  const stop = () => {
    for (const child of children) child.kill("SIGTERM");
  };
  try {
    await Promise.all(FOLDERS.map((_, index) => waitForSite("http://127.0.0.1:" + (base + index) + "/")));
  } catch (error) {
    stop();
    throw error;
  }
  return {
    desk: "http://127.0.0.1:" + base + "/",
    suppliers: [1, 2, 3].map((offset) => "http://localhost:" + (base + offset) + "/"),
    stop,
  };
}
