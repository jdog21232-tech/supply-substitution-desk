// T21 screen copy checks for the assembled desk page.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { COPY, SAMPLE_LINE } from "../shared/copy.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("desk screens 1 to 5 keep the sample line and approved copy", async () => {
  const html = await readFile(path.join(ROOT, "dist", "desk", "index.html"), "utf8");
  const screens = await readFile(path.join(ROOT, "dist", "desk", "screens.js"), "utf8");
  assert.ok(html.includes(SAMPLE_LINE));
  assert.ok(html.includes('id="screen-block"'));
  assert.ok(html.includes('id="screen-shortage"'));
  assert.ok(html.includes('id="screen-consent"'));
  assert.ok(html.includes('id="screen-results"'));
  assert.ok(html.includes('id="screen-plan"'));
  assert.ok(html.includes('id="screen-privacy"'));
  assert.ok(html.includes('id="walkthrough-bar"'));
  assert.ok(html.includes("[missing copy: consent screen heading]"));
  assert.ok(screens.includes("desk.block"));
  assert.ok(screens.includes("desk.shortage"));
  assert.ok(screens.includes("desk.results"));
  assert.ok(screens.includes("desk.plan"));
  assert.equal(COPY["desk.block"].blockedCard.text, "Cheapest. Arrives first. 20 cases ready. Blocked: contains latex.");
  assert.equal(COPY["desk.plan"].aloneSummary.text, "A alone: day 9. C alone: day 10. Together: day 15.");
});
