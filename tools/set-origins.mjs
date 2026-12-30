// Rebuild dist/ from config/origins.json.
//
// Usage:
//   npm run set-origins
//
// Change the four https URLs in config/origins.json, then run this script.
// origins.json is the only place those URLs are written. Assemble fills them
// into the built sites.

import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const result = spawnSync(process.execPath, [path.join(ROOT, "tools", "assemble.mjs")], {
  stdio: "inherit",
});
process.exit(result.status ?? 1);
