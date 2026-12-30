import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCANNER = path.join(ROOT, "tools", "scan-wording.mjs");
const EM_DASH = String.fromCharCode(0x2014);
const WORD_EQUIVALENT = String.fromCharCode(101, 113, 117, 105, 118, 97, 108, 101, 110, 116);
const WORD_EQUIVALENCE = String.fromCharCode(101, 113, 117, 105, 118, 97, 108, 101, 110, 99, 101);
const SAMPLE_LINE =
  "Sample data. No patient data. This tool compares listed specifications. It does not decide clinical " +
  WORD_EQUIVALENCE +
  ".";

function makeRepo(files) {
  const dir = mkdtempSync(path.join(tmpdir(), "scan-wording-"));
  execFileSync("git", ["init"], { cwd: dir, stdio: "pipe" });
  for (const [name, contents] of Object.entries(files)) {
    const full = path.join(dir, name);
    execFileSync("mkdir", ["-p", path.dirname(full)]);
    writeFileSync(full, contents);
  }
  execFileSync("git", ["add", "-A"], { cwd: dir, stdio: "pipe" });
  return dir;
}

function runScan(cwd, extraEnv = {}) {
  try {
    const stdout = execFileSync(process.execPath, [SCANNER], {
      cwd,
      encoding: "utf8",
      env: { ...process.env, SCAN_ROOT: cwd, SCAN_PRIVATE_WORDS: "", SCAN_PRIVATE_WORDS_FILE: "", ...extraEnv },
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

test("planted em dash fails scan-wording", () => {
  const dir = makeRepo({ "notes.md": "Hello" + EM_DASH + "world\n" });
  const result = runScan(dir);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /em-dash\tnotes\.md:1/);
  assert.equal(result.stdout.includes(EM_DASH), false);
});

test("planted clinical comparison word fails scan-wording", () => {
  const dir = makeRepo({ "notes.md": "This item is " + WORD_EQUIVALENT + ".\n" });
  const result = runScan(dir);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /clinical-wording\tnotes\.md:1/);
});

test("fixed sample line passes scan-wording", () => {
  const dir = makeRepo({ "notes.md": SAMPLE_LINE + "\n" });
  const result = runScan(dir);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /scan-wording: clean/);
});

test("safety margin passes scan-wording", () => {
  const dir = makeRepo({ "notes.md": "Keep a safety margin on listed stock.\nSafety notes stay allowed.\n" });
  const result = runScan(dir);
  assert.equal(result.status, 0);
});

test("private-word list path works with a temp file", () => {
  const privateWord = "zzprivatefixtureword";
  const dir = makeRepo({ "notes.md": "Contains " + privateWord + " here.\n" });
  const listFile = path.join(dir, "private-words.txt");
  writeFileSync(listFile, privateWord + "\n");
  const result = runScan(dir, { SCAN_PRIVATE_WORDS_FILE: listFile });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /private-word\tnotes\.md:1/);
  assert.equal(result.stdout.includes(privateWord), false);
  assert.equal(result.stderr.includes(privateWord), false);
});

test("absent private-word list skips cleanly", () => {
  const dir = makeRepo({ "notes.md": "Sample data only.\n" });
  const result = runScan(dir);
  assert.equal(result.status, 0);
});
