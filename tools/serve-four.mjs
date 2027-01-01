// Serve the four assembled sites on the local ports from the build plan.
//
// Desk:        http://127.0.0.1:8081
// Supplier A:  http://localhost:8082
// Supplier B:  http://localhost:8083
// Supplier C:  http://localhost:8084
//
// Set DESK_PORT to start at another port. The suppliers take the next three.
//
// The desk uses 127.0.0.1 because the runtime copies a saved key into a cookie
// that every port on the same host can read. Each server binds to 127.0.0.1.
// --open-as only changes the printed host name.

import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SERVE = path.join(ROOT, "vendor", "agentify-website", "scripts", "serve_site.mjs");

const FIRST = Number(process.env.DESK_PORT || 8081);
if (!Number.isInteger(FIRST) || FIRST < 1024 || FIRST > 65532) {
  throw new Error("DESK_PORT must be a whole number from 1024 to 65532");
}

const SITES = [
  { folder: "dist/desk", port: FIRST, openAs: "127.0.0.1" },
  { folder: "dist/supplier-a", port: FIRST + 1, openAs: "localhost" },
  { folder: "dist/supplier-b", port: FIRST + 2, openAs: "localhost" },
  { folder: "dist/supplier-c", port: FIRST + 3, openAs: "localhost" },
];

const children = [];

for (const site of SITES) {
  const child = spawn(
    process.execPath,
    [
      SERVE,
      path.join(ROOT, site.folder),
      "--host",
      "127.0.0.1",
      "--port",
      String(site.port),
      "--open-as",
      site.openAs,
    ],
    { stdio: "inherit" },
  );
  children.push(child);
}

function stop() {
  for (const child of children) {
    child.kill("SIGTERM");
  }
}

process.on("SIGINT", stop);
process.on("SIGTERM", stop);
