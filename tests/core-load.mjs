// Load a planned shared/ module for the T11 core tests.
// Default npm test skips when the file is absent, so CI stays green.
// CORE_TESTS_STRICT=1 turns a missing file into a failure (ERR_MODULE_NOT_FOUND).
// If the file exists, a missing export or a wrong result fails the test.

import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function coreTestsStrict() {
  return process.env.CORE_TESTS_STRICT === "1";
}

export async function loadPlannedModule(t, relativePath, exportNames) {
  const fullPath = path.join(ROOT, relativePath);
  if (!existsSync(fullPath)) {
    if (coreTestsStrict()) {
      await import(pathToFileURL(fullPath).href);
    }
    t.skip(relativePath + " is missing");
    return null;
  }
  const loaded = await import(pathToFileURL(fullPath).href);
  for (const name of exportNames) {
    if (typeof loaded[name] !== "function") {
      throw new Error(relativePath + " must export function " + name);
    }
  }
  return loaded;
}
