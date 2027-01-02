// T21 screen copy checks for the assembled desk page.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { COPY, SAMPLE_LINE } from "../shared/copy.mjs";
const { QuoteStore } = await distImport("desk/quotes.js");
import {
  loadSampleData,
  requestFromPreset,
  scenarioFromPreset,
} from "./core-fixtures.mjs";
import { distImport } from "./support/dist.mjs";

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
  assert.ok(html.includes('id="screen-holds"'));
  assert.ok(html.includes('id="walkthrough-bar"'));
  assert.ok(html.includes('id="walkthrough-stepper"'));
  assert.match(html, /href="styles\.css\?v=[0-9a-f]{12}"/);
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
  assert.equal(
    COPY["desk.assistant"].optionalNote.text,
    "Optional. The desk, walkthrough and plan all work without a key. Add your own AI provider key only if you want to chat with the desk.",
  );
  assert.ok(html.includes(COPY["desk.assistant"].optionalNote.text));
  assert.equal(COPY["desk.assistant"].optionalNote.text.includes("missing copy"), false);
  assert.equal(html.includes("missing copy"), false);
  for (const site of ["supplier-a", "supplier-b", "supplier-c"]) {
    const supplierHtml = await readFile(path.join(ROOT, "dist", site, "index.html"), "utf8");
    assert.equal(supplierHtml.includes("missing copy"), false);
  }
});

test("size L shows Restock on day 10 and size M shows Restock on day 12", async () => {
  const screens = await readFile(path.join(ROOT, "dist", "desk", "screens.js"), "utf8");
  assert.equal(COPY["desk.block"].daysLeft.text, "4 days left. Restock on day 12.");
  assert.equal(COPY["desk.block"].daysLeftL.text, "4 days left. Restock on day 10.");
  assert.ok(COPY["desk.block"].daysLeft.text.includes("Restock on day 12"));
  assert.ok(COPY["desk.block"].daysLeftL.text.includes("Restock on day 10"));
  assert.ok(screens.includes("daysLeftValue"));
  assert.ok(Object.isFrozen(COPY["desk.block"].daysLeftL));
});

const SIZE_M = {
  category: "exam_glove",
  latex: "not_made_with_latex",
  sterility: "non_sterile",
  singleUse: "yes",
  material: "nitrile",
  grade: "medical_exam",
  powder: "powder_free",
  size: "M",
};

async function sampleQuote(supplierId, args) {
  const catalog = JSON.parse(await readFile(path.join(ROOT, "data", "suppliers", supplierId + ".json"), "utf8"));
  const { quoteBySpec } = await import("../shared/quote.mjs");
  return quoteBySpec(args, catalog, { today: "2026-12-30", now: new Date("2026-12-30T12:00:00Z") });
}

function decodeHtml(text) {
  return String(text)
    .replaceAll("&quot;", '"')
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

function planHeadlineFromHtml(html) {
  const match = String(html).match(/id="plan-headline"[^>]*>([^<]*)</);
  return match ? decodeHtml(match[1]) : "";
}

function installPlanDocument() {
  const planRoot = { innerHTML: "" };
  globalThis.document = {
    querySelector(selector) {
      if (selector === "#screen-plan") return planRoot;
      return null;
    },
  };
  return planRoot;
}

async function renderPlanHeadline(store) {
  const { scenarios } = await loadSampleData();
  const { DeskScreens } = await distImport("desk/screens.js");
  const { SiteActions } = await distImport("desk/site-actions.js");
  const request = requestFromPreset(scenarios.presets.M);
  const scenario = scenarioFromPreset(scenarios.presets.M);
  const planRoot = installPlanDocument();
  DeskScreens.session = {
    store,
    request,
    scenario,
    savedAnswers: false,
  };
  SiteActions.store = store;
  SiteActions.request = request;
  SiteActions.scenario = scenario;
  SiteActions.spec = { ...SIZE_M };
  DeskScreens.renderPlan();
  return {
    headline: planHeadlineFromHtml(planRoot.innerHTML),
    comparison: SiteActions.readComparison(),
  };
}

test("plan screen headline equals get_comparison planSummary for the demo plan", async () => {
  const store = new QuoteStore();
  store.keep("a", await sampleQuote("a", SIZE_M), SIZE_M);
  store.keep("c", await sampleQuote("c", SIZE_M), SIZE_M);
  const { headline, comparison } = await renderPlanHeadline(store);
  assert.equal(
    comparison.planSummary,
    "Hold A-101 x 5 cases at Supplier A and C-101 x 3 cases at Supplier C. This covers through day 15. Total cost $1,030.00.",
  );
  assert.equal(headline, comparison.planSummary);
});

test("plan screen headline equals get_comparison planSummary when there is no plan", async () => {
  const store = new QuoteStore();
  const { headline, comparison } = await renderPlanHeadline(store);
  assert.equal(comparison.plan.lines.length, 0);
  assert.equal(
    comparison.planSummary,
    "No plan reaches the target. Items that passed the spec check cannot cover the gap.",
  );
  assert.equal(headline, comparison.planSummary);
});
