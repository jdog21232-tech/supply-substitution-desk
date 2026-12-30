import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCANNER = path.join(ROOT, "tools", "scan-public.mjs");

function makeRepo(files) {
  const dir = mkdtempSync(path.join(tmpdir(), "scan-public-"));
  execFileSync("git", ["init"], { cwd: dir, stdio: "pipe" });
  for (const [name, contents] of Object.entries(files)) {
    const full = path.join(dir, name);
    execFileSync("mkdir", ["-p", path.dirname(full)]);
    writeFileSync(full, contents);
  }
  execFileSync("git", ["add", "-A"], { cwd: dir, stdio: "pipe" });
  return dir;
}

function runScan(cwd) {
  try {
    const stdout = execFileSync(process.execPath, [SCANNER], {
      cwd,
      encoding: "utf8",
      env: { ...process.env, SCAN_ROOT: cwd },
    });
    return { status: 0, stdout, stderr: "" };
  } catch (error) {
    return {
      status: error.status ?? 1,
      stdout: String(error.stdout || ""),
      stderr: String(error.stderr || ""),
    };
  }
}

test("scan-public fails on a planted home path", () => {
  const home = "/" + "Users" + "/example-user/secret.txt";
  const dir = makeRepo({ "notes.md": "path " + home + "\n" });
  const result = runScan(dir);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /local-home-path\tnotes\.md:1/);
  assert.equal(result.stdout.includes(home), false);
});

test("scan-public fails on a planted secret-shaped token", () => {
  const token = "ghp_" + "A".repeat(24);
  const dir = makeRepo({ "notes.md": "token " + token + "\n" });
  const result = runScan(dir);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /secret-shape\tnotes\.md:1/);
  assert.equal(result.stdout.includes(token), false);
});

test("scan-public passes a clean fixture", () => {
  const dir = makeRepo({ "notes.md": "Sample data only.\n" });
  const result = runScan(dir);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /scan-public: clean/);
});
