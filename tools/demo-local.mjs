// Start the desk and the three sample supplier sites for a local demo.
// No keys are required. The walkthrough, quotes, and plan work without one.

import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

console.log("Desk: http://127.0.0.1:8081");
console.log("Sample Supplier A: http://localhost:8082");
console.log("Sample Supplier B: http://localhost:8083");
console.log("Sample Supplier C: http://localhost:8084");
console.log("Open the desk at http://127.0.0.1:8081");

const child = spawn(process.execPath, [path.join(ROOT, "tools", "serve-four.mjs")], {
  stdio: "inherit",
});

function stop() {
  child.kill("SIGTERM");
}

process.on("SIGINT", stop);
process.on("SIGTERM", stop);
child.on("exit", (code) => process.exit(code ?? 0));
