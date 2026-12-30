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
  assert.equal(html.includes("[missing copy: consent screen heading]"), false);
  assert.ok(html.includes('id="consent-heading"'));
  assert.ok(screens.includes('COPY["desk.consent"].heading'));
  assert.ok(screens.includes("headingL"));
  assert.equal(COPY["desk.consent"].heading.text, "Before we contact suppliers");
  assert.equal(COPY["desk.block"].headingL.text, "Exam gloves, size L");
  assert.ok(screens.includes("desk.block"));
  assert.ok(screens.includes("desk.shortage"));
  assert.ok(screens.includes("desk.results"));
  assert.ok(screens.includes("desk.plan"));
  assert.equal(COPY["desk.block"].blockedCard.text, "Cheapest. Arrives first. 20 cases ready. Blocked: contains latex.");
  assert.equal(COPY["desk.plan"].aloneSummary.text, "A alone: day 9. C alone: day 10. Together: day 15.");
});

test("size L shows Restock on day 10 and size M shows Restock on day 12", async () => {
  const screens = await readFile(path.join(ROOT, "dist", "desk", "screens.js"), "utf8");
  assert.equal(COPY["desk.block"].daysLeft.text, "4 days left. Restock on day 12.");
  assert.equal(COPY["desk.block"].daysLeftL.text, "4 days left. Restock on day 10.");
  assert.ok(COPY["desk.block"].daysLeft.text.includes("Restock on day 12"));
  assert.ok(COPY["desk.block"].daysLeftL.text.includes("Restock on day 10"));
  assert.ok(screens.includes('DeskScreens.size === "L" ? block.daysLeftL : block.daysLeft'));
  assert.ok(Object.isFrozen(COPY["desk.block"].daysLeftL));
});
