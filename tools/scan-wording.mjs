#!/usr/bin/env node
// Scan public wording in git-tracked text.
// Prints file, line and category only. Never prints matched text from a
// private word list.
//
// Scope:
// - Tracked text files that a visitor, judge or contributor reads: pages,
//   data, README, docs, sites, tools, tests, config, and assembled dist
//   files outside the copied runtime.
// - Skipped: vendor/ (upstream runtime, scripts and templates), dist/*/runtime/
//   (assembled copies of that runtime), lockfiles, and binary extensions.
//   vendor/ and the copied runtime contain upstream punctuation and wording
//   this repository is not allowed to edit. Assembled HTML, JSON and other
//   non-runtime dist files stay in scope.
// - This scanner builds rule patterns from character codes so the rule file
//   does not trip on its own definitions. The scanner file itself is also
//   exempt, because category labels would otherwise match the wording rules.
//
// Optional private words: set SCAN_PRIVATE_WORDS_FILE to a path, or set
// SCAN_PRIVATE_WORDS to newline-separated words (CI secret). When neither is
// set, the private list is skipped with a notice. Private words are never
// committed and never printed.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const EM_DASH = String.fromCharCode(0x2014);
const EN_DASH = String.fromCharCode(0x2013);

function chars(codes) {
  return String.fromCharCode(...codes);
}

const WORD_EQUIVALENT = chars([101, 113, 117, 105, 118, 97, 108, 101, 110, 116]);
const WORD_EQUIVALENCE = chars([101, 113, 117, 105, 118, 97, 108, 101, 110, 99, 101]);
const WORD_SAFE = chars([115, 97, 102, 101]);
const WORD_SAFELY = chars([115, 97, 102, 101, 108, 121]);
const WORD_SAFER = chars([115, 97, 102, 101, 114]);
const PHRASE_EXACT_MATCH = chars([101, 120, 97, 99, 116, 32, 109, 97, 116, 99, 104]);
const PHRASE_NO_RECALL = chars([110, 111, 32, 114, 101, 99, 97, 108, 108]);
const PHRASE_APPROVED_BY = chars([97, 112, 112, 114, 111, 118, 101, 100, 32, 98, 121]);
const WORD_GUARANTEE = chars([103, 117, 97, 114, 97, 110, 116, 101, 101]);
const WORD_GUARANTEED = chars([103, 117, 97, 114, 97, 110, 116, 101, 101, 100]);
const WORD_GUARANTEES = chars([103, 117, 97, 114, 97, 110, 116, 101, 101, 115]);

export const SAMPLE_LINE =
  "Sample data. No patient data. This tool compares listed specifications. It does not decide clinical " +
  WORD_EQUIVALENCE +
  ".";

const binary = /\.(png|jpe?g|gif|webp|pdf|zip|ico|mp4|woff2?|ttf)$/i;
const lockfile = /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|npm-shrinkwrap\.json)$/;
const skippedTree = /^(vendor\/|dist\/[^/]+\/runtime\/)/;

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function wordRe(word) {
  return new RegExp("\\b" + escapeRegExp(word) + "\\b", "i");
}

function phraseRe(phrase) {
  return new RegExp("\\b" + escapeRegExp(phrase).replace(/\\ /g, "\\s+") + "\\b", "i");
}

const rules = [
  { name: "em-dash", test: (line) => line.includes(EM_DASH) },
  { name: "en-dash", test: (line) => line.includes(EN_DASH) },
  {
    name: "clinical-wording",
    test: (line) => {
      const stripped = line.split(SAMPLE_LINE).join("");
      return wordRe(WORD_EQUIVALENT).test(stripped) || wordRe(WORD_EQUIVALENCE).test(stripped);
    },
  },
  { name: "exact-match", test: (line) => phraseRe(PHRASE_EXACT_MATCH).test(line) },
  {
    name: "claim-word",
    test: (line) => wordRe(WORD_SAFE).test(line) || wordRe(WORD_SAFELY).test(line) || wordRe(WORD_SAFER).test(line),
  },
  { name: "no-recall", test: (line) => phraseRe(PHRASE_NO_RECALL).test(line) },
  { name: "approved-by", test: (line) => phraseRe(PHRASE_APPROVED_BY).test(line) },
  {
    name: "promise-word",
    test: (line) => wordRe(WORD_GUARANTEE).test(line) || wordRe(WORD_GUARANTEED).test(line) || wordRe(WORD_GUARANTEES).test(line),
  },
];

export function inWordingScope(file) {
  if (file === "tools/scan-wording.mjs") return false;
  if (binary.test(file) || lockfile.test(file) || skippedTree.test(file)) return false;
  return true;
}

export function listTrackedFiles(cwd = process.cwd()) {
  return execFileSync("git", ["ls-files", "-z"], { encoding: "utf8", cwd })
    .split("\0")
    .filter(Boolean);
}

export function loadPrivateWords(env = process.env) {
  const filePath = (env.SCAN_PRIVATE_WORDS_FILE || "").trim();
  const inline = env.SCAN_PRIVATE_WORDS;
  if (filePath) {
    if (!existsSync(filePath)) {
      return { skipped: false, missing: true, words: [], source: "file" };
    }
    const words = readFileSync(filePath, "utf8")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"));
    return { skipped: false, missing: false, words, source: "file" };
  }
  if (typeof inline === "string" && inline.trim()) {
    const words = inline
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"));
    return { skipped: false, missing: false, words, source: "secret" };
  }
  return { skipped: true, missing: false, words: [], source: "none" };
}

export function scanWording({
  cwd = process.cwd(),
  files = listTrackedFiles(cwd),
  readFile = (file) => readFileSync(path.join(cwd, file), "utf8"),
  env = process.env,
} = {}) {
  const findings = [];
  const privateList = loadPrivateWords(env);
  const privateRules = privateList.words.map((word, index) => ({
    name: "private-word",
    index,
    re: new RegExp(escapeRegExp(word), "i"),
  }));

  for (const file of files) {
    if (!inWordingScope(file)) continue;
    let text;
    try { text = readFile(file); } catch { continue; }
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      for (const rule of rules) {
        if (rule.test(lines[i])) findings.push({ name: rule.name, file, line: i + 1 });
      }
      for (const rule of privateRules) {
        if (rule.re.test(lines[i])) findings.push({ name: rule.name, file, line: i + 1 });
      }
    }
  }
  return { findings, privateList };
}

function printFindings(findings) {
  for (const finding of findings) {
    console.log(finding.name + "\t" + finding.file + ":" + finding.line);
  }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  const cwd = process.env.SCAN_ROOT || process.cwd();
  const files = listTrackedFiles(cwd).filter(inWordingScope);
  const { findings, privateList } = scanWording({ cwd, files: listTrackedFiles(cwd) });
  if (privateList.skipped) {
    console.error("scan-wording: private word list absent; skipped.");
  } else if (privateList.missing) {
    console.error("scan-wording: private word list path is set but the file is missing.");
    process.exit(1);
  } else {
    console.error("scan-wording: private word list loaded (" + privateList.words.length + " entries).");
  }
  printFindings(findings);
  if (findings.length) {
    console.error("scan-wording: " + findings.length + " finding(s). Matched text is not printed.");
    process.exit(1);
  }
  console.log("scan-wording: clean (" + files.length + " files in scope)");
}
