import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { COPY } from "../shared/copy.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TOKEN = /\b[a-z]+_[a-z0-9_]+\b/;

function visibleCopy() {
  const texts = [];
  const walk = (value) => {
    if (value && typeof value === "object" && typeof value.text === "string") texts.push(value.text);
    else if (value && typeof value === "object") Object.values(value).forEach(walk);
  };
  walk(COPY);
  return texts;
}

test("visible copy does not contain underscore-joined tokens", () => {
  for (const text of visibleCopy()) {
    const stripped = text.split("Sample data. No patient data. This tool compares listed specifications. It does not decide clinical equivalence.").join("");
    assert.equal(TOKEN.test(stripped), false, stripped);
  }
});

test("results fields use human-readable spec values", async () => {
  const screens = await readFile(path.join(ROOT, "sites", "desk", "screens.js"), "utf8");
  assert.match(screens, /displayValue\(field, item\.spec\[field\]\)/);
  assert.match(screens, /displayValue\("latex", request\.spec\.latex\)/);
  assert.equal(screens.includes('String(item.spec[field])'), false);
  assert.equal(screens.includes("request.spec.latex"), true);
});
