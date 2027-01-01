// Exact-number tests for the desk math. Every expected value below was worked
// out by hand from data/scenarios.json, data/internal-sites.json and the three
// sample catalogs in data/suppliers/, and the working is written next to it.
// Nothing here is a snapshot of what the code printed.
//
// Rules used in the working (from shared/coverage.mjs and shared/plan.mjs):
//   eaches per case = eaches per box x boxes per case
//   days on hand    = on hand / daily use
//   target day      = restock day + safety margin
//   A delivery that arrives on day N is usable from day N + 1. If stock runs
//   out before that, the days in between are a gap and the plan is not used.
//   A plan must reach the target day with no gap. One supplier is tried
//   first: fewest cases, then lowest total. Then two suppliers: lowest total,
//   then fewest cases.
//   Plan total      = sum of cases x price per case, in whole cents
//   Same count at the usual price = total cases x usual price per case
//   Delta           = plan total - same count at the usual price
//   Day N on the day-by-day bar is the Nth day from today.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { COPY } from "../shared/copy.mjs";
import { coverSupply, coverageSpans } from "../shared/coverage.mjs";
import { planCostDelta } from "../shared/plan-cost.mjs";
import { quoteBySpec } from "../shared/quote.mjs";
import { casesToEaches, formatCostPerEach, formatDollarsFromCents } from "../shared/units.mjs";
import { barStatus } from "../shared/bars.mjs";
import { QuoteStore } from "../dist/desk/quotes.js";
import { buildPlanSummary } from "../dist/desk/site-actions.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const DEFAULT_GLOVE_SUMMARY =
  "Hold A-101 x 5 cases at Supplier A and C-101 x 3 cases at Supplier C. This covers through day 15. Total cost $1,030.00.";
const NO_PLAN =
  "No plan reaches the target. Items that passed the spec check cannot cover the gap.";

async function readJson(relative) {
  return JSON.parse(await readFile(path.join(ROOT, relative), "utf8"));
}

async function loadData() {
  const scenarios = await readJson("data/scenarios.json");
  const internal = await readJson("data/internal-sites.json");
  const catalogs = {};
  for (const letter of ["a", "b", "c"]) {
    catalogs[letter] = await readJson("data/suppliers/" + letter + ".json");
  }
  return { scenarios, internal, catalogs };
}

// Build the desk session for one sample scenario, with optional edits to the
// shortage numbers, exactly as the page does it.
function sessionFor(data, id, edits = {}) {
  const example = data.scenarios.examples.find((item) => item.id === id);
  const preset = id === "gloves" ? data.scenarios.presets.M : id === "glovesL" ? data.scenarios.presets.L : null;
  const source = preset || example;
  const item = preset ? preset.regularItem : example;
  const request = {
    spec: { ...item.spec },
    color: item.color,
    eachesPerBox: item.eachesPerBox,
    boxesPerCase: item.boxesPerCase,
  };
  const scenario = {
    onHandEaches: source.onHandEaches,
    dailyUseEaches: source.dailyUseEaches,
    restockDay: source.restockDay,
    safetyMarginDays: source.safetyMarginDays,
    usualPriceCentsPerCase: source.usualPriceCentsPerCase,
    ...edits,
  };
  scenario.targetDay = scenario.restockDay + scenario.safetyMarginDays;
  const store = new QuoteStore();
  for (const letter of ["a", "b", "c"]) {
    store.keep(letter, quoteBySpec(request.spec, data.catalogs[letter], {
      today: "2026-12-31",
      now: new Date("2026-12-31T12:00:00Z"),
    }), request.spec);
  }
  return { request, scenario, store, scenarioId: id === "glovesL" ? "gloves" : id };
}

function planFor(session) {
  return session.store.decisions({ request: session.request, scenario: session.scenario }).plan;
}

function decodeHtml(text) {
  return String(text)
    .replaceAll("&quot;", '"')
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

// Draw the plan screen the way the page does and read the numbers back out.
async function renderPlanScreen(data, session) {
  const { DeskScreens } = await import("../dist/desk/screens.js");
  const { SiteActions } = await import("../dist/desk/site-actions.js");
  const planRoot = { innerHTML: "" };
  globalThis.document = {
    querySelector(selector) {
      return selector === "#screen-plan" ? planRoot : null;
    },
  };
  DeskScreens.session = { ...session, spec: session.request.spec, savedAnswers: false };
  DeskScreens.scenarioId = session.scenarioId;
  DeskScreens.internal = data.internal;
  DeskScreens.examples = data.scenarios.examples;
  SiteActions.store = session.store;
  SiteActions.request = session.request;
  SiteActions.scenario = session.scenario;
  SiteActions.spec = session.request.spec;
  DeskScreens.renderPlan();
  const html = planRoot.innerHTML;
  const one = (pattern) => {
    const match = html.match(pattern);
    return match ? decodeHtml(match[1]) : null;
  };
  return {
    html,
    headline: one(/id="plan-headline"[^>]*>([^<]*)</),
    costLine: one(/id="plan-cost-line"[^>]*>([^<]*)</),
    bar: one(/<p class="sr-only">([^<]*)</),
    statCards: [...html.matchAll(/<span class="stat-label">([^<]*)<\/span><b>([^<]*)<\/b>/g)].map((m) => [m[1], m[2]]),
    holdButtons: [...html.matchAll(/<button type="button" id="(hold-[^"]*)" class="([^"]*)"( disabled)?>([^<]*)<\/button>/g)]
      .map((m) => ({ id: m[1], ghost: m[2] === "ghost", disabled: Boolean(m[3]), label: decodeHtml(m[4]) })),
    legend: one(/<p class="legend">(.*?)<\/p>/s),
  };
}

function spanRows(spans) {
  return spans.map((span) => [span.kind, span.start, span.end, span.delivery ? span.delivery.label : null]);
}

// ---------------------------------------------------------------------------
// Unit conversions and prices
// ---------------------------------------------------------------------------

test("math: eaches per case and cost per each for every sample item", async () => {
  const { catalogs } = await loadData();
  // [item, eaches per box x boxes per case = eaches per case,
  //  price in cents / eaches per case = cents per each, shown to 4 decimals]
  const expected = [
    // Gloves: 100 x 10 = 1,000. 9,200 / 1,000 = 9.2 cents.
    ["A-101", 1000, "$0.0920"],
    // 6,400 / 1,000 = 6.4 cents.
    ["A-102", 1000, "$0.0640"],
    // 8,800 / 1,000 = 8.8 cents.
    ["A-201", 1000, "$0.0880"],
    // IV kits: 50 x 10 = 500. 12,000 / 500 = 24 cents.
    ["A-301", 500, "$0.2400"],
    // Saline: 50 x 2 = 100. 4,000 / 100 = 40 cents.
    ["A-401", 100, "$0.4000"],
    // Masks: 100 x 10 = 1,000. 3,000 / 1,000 = 3 cents.
    ["A-501", 1000, "$0.0300"],
    // Dressings: 50 x 10 = 500. 8,000 / 500 = 16 cents.
    ["A-601", 500, "$0.1600"],
    // 5,800 / 1,000 = 5.8 cents.
    ["B-101", 1000, "$0.0580"],
    // 6,000 / 1,000 = 6 cents.
    ["B-201", 1000, "$0.0600"],
    // 9,000 / 500 = 18 cents.
    ["B-301", 500, "$0.1800"],
    // 3,500 / 100 = 35 cents.
    ["B-401", 100, "$0.3500"],
    // 2,500 / 1,000 = 2.5 cents.
    ["B-501", 1000, "$0.0250"],
    // 7,000 / 500 = 14 cents.
    ["B-601", 500, "$0.1400"],
    // White gloves: 200 x 10 = 2,000. 19,000 / 2,000 = 9.5 cents.
    ["C-101", 2000, "$0.0950"],
    ["C-201", 2000, "$0.0950"],
    // 15,000 / 500 = 30 cents.
    ["C-301", 500, "$0.3000"],
    // 4,500 / 100 = 45 cents.
    ["C-401", 100, "$0.4500"],
    // 3,200 / 1,000 = 3.2 cents.
    ["C-501", 1000, "$0.0320"],
    // 8,500 / 500 = 17 cents.
    ["C-601", 500, "$0.1700"],
  ];
  const items = new Map();
  for (const letter of ["a", "b", "c"]) {
    for (const item of catalogs[letter].items) items.set(item.itemId, item);
  }
  assert.equal(items.size, expected.length);
  for (const [itemId, eachesPerCase, costPerEach] of expected) {
    const item = items.get(itemId);
    assert.equal(casesToEaches(1, item.eachesPerBox, item.boxesPerCase), eachesPerCase, itemId);
    assert.equal(formatCostPerEach(item.priceCentsPerCase, eachesPerCase), costPerEach, itemId);
  }
  // Whole plan lines in eaches: 5 x 1,000 = 5,000 and 3 x 2,000 = 6,000.
  assert.equal(casesToEaches(5, 100, 10), 5000);
  assert.equal(casesToEaches(3, 200, 10), 6000);
  // 6 x 500 = 3,000 and 4 x 500 = 2,000 dressings. 1 x 100 = 100 syringes.
  assert.equal(casesToEaches(6, 50, 10), 3000);
  assert.equal(casesToEaches(4, 50, 10), 2000);
  assert.equal(casesToEaches(1, 50, 2), 100);
});

test("math: money is rounded to the cent and cost per each to four decimals", () => {
  // Whole cents in, two decimals out, thousands grouped.
  assert.equal(formatDollarsFromCents(103000), "$1,030.00");
  assert.equal(formatDollarsFromCents(82000), "$820.00");
  assert.equal(formatDollarsFromCents(5), "$0.05");
  assert.equal(formatDollarsFromCents(100), "$1.00");
  assert.equal(formatDollarsFromCents(0), "$0.00");
  assert.equal(formatDollarsFromCents(123456789), "$1,234,567.89");
  assert.equal(formatDollarsFromCents(-800), "-$8.00");
  // A fraction of a cent is refused, not rounded away.
  assert.throws(() => formatDollarsFromCents(1030.5), /whole cents/);
  // Cost per each is shown in ten-thousandths of a dollar.
  // 1,000 cents / 300 eaches = 3.3333... cents = 333.33 ten-thousandths, rounds down to 333.
  assert.equal(formatCostPerEach(1000, 300), "$0.0333");
  // 2,000 / 300 = 6.6666... cents = 666.67 ten-thousandths, rounds up to 667.
  assert.equal(formatCostPerEach(2000, 300), "$0.0667");
  // 1 cent / 200 eaches = 0.5 ten-thousandths. A half rounds up to 1.
  assert.equal(formatCostPerEach(1, 200), "$0.0001");
  // 19,000 cents / 2,000 eaches = 9.5 cents exactly = 950 ten-thousandths.
  assert.equal(formatCostPerEach(19000, 2000), "$0.0950");
  // $12.00 a case of 1 each is $12.0000.
  assert.equal(formatCostPerEach(1200, 1), "$12.0000");
});

// ---------------------------------------------------------------------------
// The five sample scenarios
// ---------------------------------------------------------------------------

test("math: default glove plan summary is byte-identical", async () => {
  const data = await loadData();
  const session = sessionFor(data, "gloves");
  const plan = planFor(session);
  assert.equal(
    buildPlanSummary(plan),
    "Hold A-101 x 5 cases at Supplier A and C-101 x 3 cases at Supplier C. This covers through day 15. Total cost $1,030.00.",
  );
  const screen = await renderPlanScreen(data, session);
  assert.equal(screen.headline, DEFAULT_GLOVE_SUMMARY);
  assert.equal(COPY["desk.plan"].planSummary.text, "Hold {lines}. This covers through day {day}. Total cost {total}.");
  assert.equal(COPY["desk.plan"].planSummaryLine.text, "{item} x {cases} cases at {supplier}");
  assert.equal(COPY["desk.plan"].planSummaryJoin.text, "{left} and {right}");
});

test("math: gloves size M, on hand 4,000: exact plan, total, delta and day bar", async () => {
  const data = await loadData();
  const session = sessionFor(data, "gloves");
  // On hand 4,000 / daily use 1,000 = 4 days. Target = 12 + 3 = day 15.
  assert.equal(session.scenario.onHandEaches / session.scenario.dailyUseEaches, 4);
  assert.equal(session.scenario.targetDay, 15);
  // 4 days left is more than 3, and 4 / 15 = 0.2667 is under 0.40: Critical.
  assert.equal(barStatus(4, 15, { daysLeft: true }), "critical");
  // A-101: 5 cases x 1,000 = 5,000 gloves = 5 days. Alone: 4 + 5 = day 9.
  // C-101: 3 cases x 2,000 = 6,000 gloves = 6 days. Alone: 4 + 6 = day 10.
  // Neither reaches 15 alone. Together: 4 + 5 + 6 = day 15, and that needs
  // every case of both (a + 2c >= 11 with a <= 5 and c <= 3 only at 5 and 3).
  assert.deepEqual(coverSupply({ onHandEaches: 4000, dailyUseEaches: 1000, deliveries: [{ arrivalDays: 2, eaches: 5000 }] }), { reach: 9, gap: 0 });
  assert.deepEqual(coverSupply({ onHandEaches: 4000, dailyUseEaches: 1000, deliveries: [{ arrivalDays: 3, eaches: 6000 }] }), { reach: 10, gap: 0 });
  const plan = planFor(session);
  assert.deepEqual(plan.lines, [
    { itemId: "A-101", supplierId: "a", cases: 5 },
    { itemId: "C-101", supplierId: "c", cases: 3 },
  ]);
  // Total: 5 x $92.00 + 3 x $190.00 = $460.00 + $570.00 = $1,030.00.
  assert.equal(plan.totalCents, 103000);
  assert.equal(plan.reach, 15);
  assert.equal(plan.gap, 0);
  assert.equal(plan.message, null);
  // Same count at the usual price: 8 cases x $84.00 = $672.00.
  // Delta: $1,030.00 - $672.00 = $358.00 more.
  assert.deepEqual(planCostDelta(plan, 8400), {
    cases: 8,
    totalCents: 103000,
    usualCents: 67200,
    deltaCents: 35800,
    direction: "more",
  });
  const screen = await renderPlanScreen(data, session);
  assert.equal(screen.headline, DEFAULT_GLOVE_SUMMARY);
  assert.deepEqual(screen.statCards, [
    ["Total cost", "$1,030.00"],
    ["Same count at the usual price", "$672.00"],
  ]);
  assert.equal(screen.costLine, "Costs $358.00 more than the usual price");
  // Days 1 to 4 on hand, A-101 for 5 days (5 to 9), C-101 for 6 days (10 to 15).
  assert.equal(screen.bar, "On hand, days 1 to 4 \u00b7 A-101, days 5 to 9 \u00b7 C-101, days 10 to 15");
  assert.deepEqual(screen.holdButtons, [
    { id: "hold-a", ghost: false, disabled: true, label: "Hold 5 cases at Supplier A" },
    { id: "hold-c", ghost: true, disabled: true, label: "Hold 3 cases at Supplier C" },
  ]);
});

test("math: gloves, on hand 1,000: the gap is days 2 and 3 exactly and no day is dropped", async () => {
  const data = await loadData();
  // On hand 1,000 / 1,000 = 1 day. A-101 arrives on day 2, so it is usable
  // from day 3. Stock is gone after day 1, so the gap is days 2 and 3, which
  // is 3 - 1 = 2 days. A-101 then covers 5 days: 4 to 8. C-101 arrives on
  // day 3 and is usable from day 4, before day 8 ends, so it follows with
  // 6 days: 9 to 14. Day 15 is left over.
  const deliveries = [
    { label: "A-101", arrivalDays: 2, eaches: casesToEaches(5, 100, 10) },
    { label: "C-101", arrivalDays: 3, eaches: casesToEaches(3, 200, 10) },
  ];
  const spans = coverageSpans({ onHandEaches: 1000, dailyUseEaches: 1000, deliveries, targetDay: 15 });
  assert.deepEqual(spanRows(spans), [
    ["onhand", 1, 1, null],
    ["gap", 2, 3, null],
    ["delivery", 4, 8, "A-101"],
    ["delivery", 9, 14, "C-101"],
    ["gap", 15, 15, null],
  ]);
  // Every day from 1 to 15 is in exactly one span.
  const days = spans.flatMap((span) => Array.from({ length: span.end - span.start + 1 }, (_, index) => span.start + index));
  assert.deepEqual(days, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  // The coverage module counts the same gap: 2 days, and reach 1 + 2 + 5 + 6 = 14.
  assert.deepEqual(coverSupply({ onHandEaches: 1000, dailyUseEaches: 1000, deliveries }), { reach: 14, gap: 2 });
  assert.equal(spans[1].end - spans[1].start + 1, 2);

  // On the page, a plan must have no gap, so with 1 day on hand there is no
  // plan: every delivery lands after stock runs out (usable day 3 and day 4).
  const session = sessionFor(data, "gloves", { onHandEaches: 1000 });
  const plan = planFor(session);
  assert.deepEqual(plan.lines, []);
  assert.equal(plan.totalCents, 0);
  assert.equal(plan.reach, 1);
  // Short by 15 - 1 = 14 days.
  assert.equal(plan.message, "Short of the target by 14 days");
  assert.equal(barStatus(1, 15, { daysLeft: true }), "critical");
  const screen = await renderPlanScreen(data, session);
  assert.equal(screen.headline, NO_PLAN);
  // No in-house site helps either: the soonest transfer arrives on day 1
  // and is usable from day 2, after the stock is gone.
  assert.equal(screen.bar, "On hand, days 1 to 1 \u00b7 Not covered, days 2 to 15");
  assert.equal(screen.costLine, null);
  assert.deepEqual(screen.holdButtons, []);
});

test("math: gloves, on hand 12,000: exact plan, total, delta and day bar", async () => {
  const data = await loadData();
  const session = sessionFor(data, "gloves", { onHandEaches: 12000 });
  // On hand 12,000 / 1,000 = 12 days. Target day 15, so 3 more days.
  // 12 / 15 = 0.80, which is at or over 0.70: OK.
  assert.equal(barStatus(12, 15, { daysLeft: true }), "ok");
  // One supplier is enough. A-101 needs 3 cases (12 + 3 = 15, $276.00).
  // C-101 needs 2 cases (12 + 2 x 2 = 16, $380.00). A-101 is on contract and
  // C-101 is not. Contract comes before fewest cases: A-101 x 3.
  const plan = planFor(session);
  assert.deepEqual(plan.lines, [{ itemId: "A-101", supplierId: "a", cases: 3 }]);
  assert.equal(plan.totalCents, 27600);
  assert.equal(plan.reach, 15);
  assert.equal(plan.gap, 0);
  assert.equal(plan.message, null);
  // Same count at the usual price: 3 x $84.00 = $252.00. Delta $24.00 more.
  assert.deepEqual(planCostDelta(plan, 8400), {
    cases: 3,
    totalCents: 27600,
    usualCents: 25200,
    deltaCents: 2400,
    direction: "more",
  });
  const screen = await renderPlanScreen(data, session);
  assert.equal(screen.headline, "Hold A-101 x 3 cases at Supplier A. This covers through day 15. Total cost $276.00.");
  assert.equal(screen.costLine, "Costs $24.00 more than the usual price");
  assert.equal(screen.bar, "On hand, days 1 to 12 \u00b7 A-101, days 13 to 15");
  assert.deepEqual(screen.holdButtons, [
    { id: "hold-a", ghost: false, disabled: true, label: "Hold 3 cases at Supplier A" },
  ]);
});

test("math: IV start kits: exact plan, total, delta and day bar", async () => {
  const data = await loadData();
  const session = sessionFor(data, "iv");
  // On hand 14,000 / 1,000 = 14 days. Target = 12 + 3 = day 15.
  // 14 / 15 = 0.9333: OK.
  assert.equal(session.scenario.targetDay, 15);
  assert.equal(barStatus(14, 15, { daysLeft: true }), "ok");
  // A case holds 50 x 10 = 500 kits = half a day. Two cases give 1 day.
  // A-301 x 2 = $240.00. C-301 x 2 = $300.00. Same case count, so the
  // lower total wins: A-301 x 2. B-301 contains latex and is blocked.
  const plan = planFor(session);
  assert.deepEqual(plan.lines, [{ itemId: "A-301", supplierId: "a", cases: 2 }]);
  assert.equal(plan.totalCents, 24000);
  assert.equal(plan.reach, 15);
  assert.equal(plan.gap, 0);
  // Same count at the usual price: 2 x $110.00 = $220.00. Delta $20.00 more.
  assert.deepEqual(planCostDelta(plan, 11000), {
    cases: 2,
    totalCents: 24000,
    usualCents: 22000,
    deltaCents: 2000,
    direction: "more",
  });
  const screen = await renderPlanScreen(data, session);
  assert.equal(screen.headline, "Hold A-301 x 2 cases at Supplier A. This covers through day 15. Total cost $240.00.");
  assert.deepEqual(screen.statCards, [
    ["Total cost", "$240.00"],
    ["Same count at the usual price", "$220.00"],
  ]);
  assert.equal(screen.costLine, "Costs $20.00 more than the usual price");
  assert.equal(screen.bar, "On hand, days 1 to 14 \u00b7 A-301, days 15 to 15");
  assert.deepEqual(screen.holdButtons, [
    { id: "hold-a", ghost: false, disabled: true, label: "Hold 2 cases at Supplier A" },
  ]);
});

test("math: a plan of 1 case says \"1 case\", not \"1 cases\"", async () => {
  const data = await loadData();
  // IV kits with 14,500 on hand: 14.5 days. One case of A-301 adds
  // 500 / 1,000 = 0.5 day, which is exactly day 15. Total 1 x $120.00.
  const session = sessionFor(data, "iv", { onHandEaches: 14500 });
  const plan = planFor(session);
  assert.deepEqual(plan.lines, [{ itemId: "A-301", supplierId: "a", cases: 1 }]);
  assert.equal(plan.totalCents, 12000);
  assert.equal(plan.reach, 15);
  // Same count at the usual price: 1 x $110.00. Delta $10.00 more.
  assert.deepEqual(planCostDelta(plan, 11000), {
    cases: 1,
    totalCents: 12000,
    usualCents: 11000,
    deltaCents: 1000,
    direction: "more",
  });
  const screen = await renderPlanScreen(data, session);
  assert.equal(screen.headline, "Hold A-301 x 1 case at Supplier A. This covers through day 15. Total cost $120.00.");
  assert.equal(screen.costLine, "Costs $10.00 more than the usual price");
  assert.deepEqual(screen.holdButtons, [
    { id: "hold-a", ghost: false, disabled: true, label: "Hold 1 case at Supplier A" },
  ]);
  assert.ok(screen.html.includes("<p>A-301 x 1 case</p>"));
  assert.equal(screen.html.includes("1 cases"), false);
  // 14.5 days on hand fills days 1 to 14. The half day left joins the
  // delivery on day 15.
  assert.equal(screen.bar, "On hand, days 1 to 14 \u00b7 A-301, days 15 to 15");
  assert.equal(COPY["desk.plan"].holdButtonOne.text, "Hold 1 case at {supplier}");
  assert.equal(COPY["desk.plan"].planCasesOne.text, "{item} x 1 case");
  assert.equal(COPY["desk.plan"].planSummaryLineOne.text, "{item} x 1 case at {supplier}");
});

test("math: saline flush syringes have no plan: $0.00, no delta line, no hold buttons", async () => {
  const data = await loadData();
  const session = sessionFor(data, "saline");
  // On hand 2,000 / 1,000 = 2 days. Target = 20 + 3 = day 23.
  // 2 days left is 3 or fewer: Critical.
  assert.equal(session.scenario.targetDay, 23);
  assert.equal(barStatus(2, 23, { daysLeft: true }), "critical");
  // A-401 arrives on day 4 (usable day 5) and C-401 on day 18 (usable day
  // 19). Both land after stock runs out on day 2, so there is a gap either
  // way (3 days and 17 days) and no plan. B-401 is not sterile and is blocked.
  assert.deepEqual(coverSupply({ onHandEaches: 2000, dailyUseEaches: 1000, deliveries: [{ arrivalDays: 4, eaches: 100 }] }), { reach: 5.1, gap: 3 });
  assert.equal(coverSupply({ onHandEaches: 2000, dailyUseEaches: 1000, deliveries: [{ arrivalDays: 18, eaches: 100 }] }).gap, 17);
  const plan = planFor(session);
  assert.deepEqual(plan.lines, []);
  assert.equal(plan.totalCents, 0);
  assert.equal(plan.reach, 2);
  assert.equal(plan.gap, 0);
  // Short by 23 - 2 = 21 days.
  assert.equal(plan.message, "Short of the target by 21 days");
  assert.deepEqual(planCostDelta(plan, 4000), {
    cases: 0,
    totalCents: 0,
    usualCents: 0,
    deltaCents: 0,
    direction: "none",
  });
  const screen = await renderPlanScreen(data, session);
  assert.equal(screen.headline, NO_PLAN);
  assert.deepEqual(screen.statCards, [
    ["Total cost", "$0.00"],
    ["Same count at the usual price", "$0.00"],
  ]);
  // Nothing to compare, so the page must not say "Costs $0.00 more".
  assert.equal(screen.costLine, null);
  assert.equal(screen.html.includes("more than the usual price"), false);
  assert.deepEqual(screen.holdButtons, []);
  assert.equal(screen.bar, "On hand, days 1 to 2 \u00b7 Not covered, days 3 to 23");
});

test("math: surgical masks: exact plan and a total equal to the usual price", async () => {
  const data = await loadData();
  const session = sessionFor(data, "masks");
  // On hand 4,000 / 500 = 8 days. Target = 12 + 3 = day 15.
  // 8 / 15 = 0.5333: under 0.70 and not under 0.40, so Low.
  assert.equal(session.scenario.onHandEaches / session.scenario.dailyUseEaches, 8);
  assert.equal(barStatus(8, 15, { daysLeft: true }), "low");
  // A case is 1,000 masks = 2 days. A-501 has 4 cases: 8 + 4 x 2 = day 16.
  // 3 cases would give day 14, short of 15. C-501 has only 3 cases: day 14.
  // So the plan is A-501 x 4 = 4 x $30.00 = $120.00.
  const plan = planFor(session);
  assert.deepEqual(plan.lines, [{ itemId: "A-501", supplierId: "a", cases: 4 }]);
  assert.equal(plan.totalCents, 12000);
  assert.equal(plan.reach, 16);
  assert.equal(plan.gap, 0);
  // Same count at the usual price: 4 x $30.00 = $120.00. Delta $0.00.
  assert.deepEqual(planCostDelta(plan, 3000), {
    cases: 4,
    totalCents: 12000,
    usualCents: 12000,
    deltaCents: 0,
    direction: "same",
  });
  const screen = await renderPlanScreen(data, session);
  assert.equal(screen.headline, "Hold A-501 x 4 cases at Supplier A. This covers through day 16. Total cost $120.00.");
  assert.equal(screen.costLine, "Costs the same as the usual price");
  assert.equal(screen.bar, "On hand, days 1 to 8 \u00b7 A-501, days 9 to 15");
  assert.deepEqual(screen.holdButtons, [
    { id: "hold-a", ghost: false, disabled: true, label: "Hold 4 cases at Supplier A" },
  ]);
});

test("math: a plan cheaper than the usual price says \"less\" with a positive amount", async () => {
  const data = await loadData();
  // No sample plan is cheaper than usual, so this one sets the usual mask
  // price to $32.00 a case. The plan is still A-501 x 4 = $120.00.
  // Same count at the usual price: 4 x $32.00 = $128.00.
  // Delta: $120.00 - $128.00 = -$8.00, shown as "$8.00 less".
  const session = sessionFor(data, "masks", { usualPriceCentsPerCase: 3200 });
  const plan = planFor(session);
  assert.deepEqual(plan.lines, [{ itemId: "A-501", supplierId: "a", cases: 4 }]);
  assert.deepEqual(planCostDelta(plan, 3200), {
    cases: 4,
    totalCents: 12000,
    usualCents: 12800,
    deltaCents: -800,
    direction: "less",
  });
  const screen = await renderPlanScreen(data, session);
  assert.deepEqual(screen.statCards, [
    ["Total cost", "$120.00"],
    ["Same count at the usual price", "$128.00"],
  ]);
  assert.equal(screen.costLine, "Costs $8.00 less than the usual price");
  assert.equal(screen.html.includes("$-"), false);
  assert.equal(screen.html.includes("-$"), false);
  assert.equal(COPY["desk.plan"].costsLess.text, "Costs {amount} less than the usual price");
  assert.equal(COPY["desk.plan"].costsSame.text, "Costs the same as the usual price");
  assert.equal(COPY["desk.plan"].costsMore.text, "Costs {amount} more than the usual price");
});

test("math: wound dressings: exact split plan, total, delta and day bar", async () => {
  const data = await loadData();
  const session = sessionFor(data, "wound");
  // On hand 1,500 / 500 = 3 days. Target = 10 + 3 = day 13.
  // 3 days left is 3 or fewer: Critical.
  assert.equal(session.scenario.targetDay, 13);
  assert.equal(barStatus(3, 13, { daysLeft: true }), "critical");
  // A case is 500 dressings = 1 day. A-601 has 6 cases: 3 + 6 = day 9, not
  // enough alone. C-601 alone arrives on day 3 (usable day 4), one day after
  // stock runs out, so alone it leaves a gap. Together: A-601 keeps stock
  // going, and 3 + a + c >= 13 needs a + c >= 10, which is only 6 and 4.
  assert.deepEqual(coverSupply({ onHandEaches: 1500, dailyUseEaches: 500, deliveries: [{ arrivalDays: 3, eaches: 2000 }] }), { reach: 8, gap: 1 });
  const plan = planFor(session);
  assert.deepEqual(plan.lines, [
    { itemId: "A-601", supplierId: "a", cases: 6 },
    { itemId: "C-601", supplierId: "c", cases: 4 },
  ]);
  // Total: 6 x $80.00 + 4 x $85.00 = $480.00 + $340.00 = $820.00.
  assert.equal(plan.totalCents, 82000);
  assert.equal(plan.reach, 13);
  assert.equal(plan.gap, 0);
  // Same count at the usual price: 10 x $75.00 = $750.00. Delta $70.00 more.
  assert.deepEqual(planCostDelta(plan, 7500), {
    cases: 10,
    totalCents: 82000,
    usualCents: 75000,
    deltaCents: 7000,
    direction: "more",
  });
  const screen = await renderPlanScreen(data, session);
  assert.equal(
    screen.headline,
    "Hold A-601 x 6 cases at Supplier A and C-601 x 4 cases at Supplier C. This covers through day 13. Total cost $820.00.",
  );
  assert.deepEqual(screen.statCards, [
    ["Total cost", "$820.00"],
    ["Same count at the usual price", "$750.00"],
  ]);
  assert.equal(screen.costLine, "Costs $70.00 more than the usual price");
  // Days 1 to 3 on hand, A-601 for 6 days (4 to 9), C-601 for 4 days (10 to 13).
  assert.equal(screen.bar, "On hand, days 1 to 3 \u00b7 A-601, days 4 to 9 \u00b7 C-601, days 10 to 13");
  assert.deepEqual(screen.holdButtons, [
    { id: "hold-a", ghost: false, disabled: true, label: "Hold 6 cases at Supplier A" },
    { id: "hold-c", ghost: true, disabled: true, label: "Hold 4 cases at Supplier C" },
  ]);
});

test("math: gloves size L: exact plan, total and delta", async () => {
  const data = await loadData();
  const session = sessionFor(data, "glovesL");
  // On hand 2,000 / 500 = 4 days. Target = 10 + 3 = day 13.
  assert.equal(session.scenario.targetDay, 13);
  // A-201 arrives on day 6 (usable day 7), after stock runs out on day 4.
  // C-201 arrives on day 2. A case is 2,000 gloves = 4 days, so
  // 4 + 4c >= 13 needs 3 cases: day 16. 3 x $190.00 = $570.00.
  // B-201 does not state powder and is blocked.
  // A-201 is on contract, C-201 is not. C-201 x 1 covers to day 8, then
  // A-201 x 3 (1,000 each, 2 days a case) covers to day 14. Only 1 case is
  // off contract. 3 x $88.00 + $190.00 = $454.00.
  const plan = planFor(session);
  assert.deepEqual(plan.lines, [{ itemId: "A-201", supplierId: "a", cases: 3 }, { itemId: "C-201", supplierId: "c", cases: 1 }]);
  assert.equal(plan.totalCents, 45400);
  assert.equal(plan.reach, 14);
  // Same count at the usual price: 4 x $84.00 = $336.00. Delta $118.00 more.
  assert.deepEqual(planCostDelta(plan, 8400), {
    cases: 4,
    totalCents: 45400,
    usualCents: 33600,
    deltaCents: 11800,
    direction: "more",
  });
  assert.equal(buildPlanSummary(plan), "Hold A-201 x 3 cases at Supplier A and C-201 x 1 case at Supplier C. This covers through day 14. Total cost $454.00.");
});

// ---------------------------------------------------------------------------
// Day bar rules
// ---------------------------------------------------------------------------

test("math: the day bar follows the supplier plan and shows a transfer only when there is no supplier line", async () => {
  const data = await loadData();
  // Masks with quotes: the headline plan is A-501 x 4, so the bar is on hand
  // then A-501. The in-house transfer is not stacked on top of it.
  const quoted = await renderPlanScreen(data, sessionFor(data, "masks"));
  assert.equal(quoted.bar, "On hand, days 1 to 8 \u00b7 A-501, days 9 to 15");
  assert.equal(quoted.legend.includes("In-house transfer"), false);
  // Masks before any quote: no supplier line. The North Campus site has
  // 4 cases x 1,000 = 4,000 masks = 8 days, 8 hours away, so it arrives on
  // day 1 and is usable from day 2, before day 8 ends: 8 + 8 = day 16.
  // The bar shows on hand 1 to 8 and the transfer 9 to 15.
  const unquoted = sessionFor(data, "masks");
  unquoted.store = new QuoteStore();
  const before = await renderPlanScreen(data, unquoted);
  assert.equal(before.headline, NO_PLAN);
  assert.equal(before.bar, "On hand, days 1 to 8 \u00b7 Transfer, days 9 to 15");
  assert.equal(before.legend.includes("In-house transfer"), true);
  // Default gloves before any quote: Central Warehouse has 2 cases x 1,000 =
  // 2,000 gloves = 2 days, 24 hours away (day 1, usable day 2): 4 + 2 = day 6.
  const gloves = sessionFor(data, "gloves");
  gloves.store = new QuoteStore();
  const glovesBefore = await renderPlanScreen(data, gloves);
  assert.equal(glovesBefore.bar, "On hand, days 1 to 4 \u00b7 Transfer, days 5 to 6 \u00b7 Not covered, days 7 to 15");
  assert.deepEqual(glovesBefore.holdButtons, []);
});

test("math: coverage spans handle part days, nothing on hand and a late second delivery", () => {
  // 4,500 on hand at 1,000 a day is 4.5 days: days 1 to 4 are full. The
  // delivery is usable from day 3, so it takes over on day 5 with no gap.
  // 4.5 + 5 = 9.5, so it runs through day 9. Day 10 is not covered.
  assert.deepEqual(
    spanRows(coverageSpans({
      onHandEaches: 4500,
      dailyUseEaches: 1000,
      deliveries: [{ label: "X", arrivalDays: 2, eaches: 5000 }],
      targetDay: 10,
    })),
    [["onhand", 1, 4, null], ["delivery", 5, 9, "X"], ["gap", 10, 10, null]],
  );
  // Nothing on hand: a delivery that arrives on day 2 is usable from day 3,
  // so days 1 to 3 are the gap (3 days) and it covers 4 to 8.
  assert.deepEqual(
    spanRows(coverageSpans({
      onHandEaches: 0,
      dailyUseEaches: 1000,
      deliveries: [{ label: "X", arrivalDays: 2, eaches: 5000 }],
      targetDay: 8,
    })),
    [["gap", 1, 3, null], ["delivery", 4, 8, "X"]],
  );
  assert.deepEqual(coverSupply({ onHandEaches: 0, dailyUseEaches: 1000, deliveries: [{ arrivalDays: 2, eaches: 5000 }] }), { reach: 8, gap: 3 });
  // A gap in the middle: 2 days on hand, first delivery (usable day 2) adds
  // 2 days to day 4, second arrives on day 6 (usable day 7), so days 5 to 7
  // are a gap of 3 days and it covers 8 to 10.
  const late = [
    { label: "X", arrivalDays: 1, eaches: 2000 },
    { label: "Y", arrivalDays: 6, eaches: 3000 },
  ];
  assert.deepEqual(
    spanRows(coverageSpans({ onHandEaches: 2000, dailyUseEaches: 1000, deliveries: late, targetDay: 12 })),
    [["onhand", 1, 2, null], ["delivery", 3, 4, "X"], ["gap", 5, 7, null], ["delivery", 8, 10, "Y"], ["gap", 11, 12, null]],
  );
  assert.deepEqual(coverSupply({ onHandEaches: 2000, dailyUseEaches: 1000, deliveries: late }), { reach: 10, gap: 3 });
  // Deliveries are taken in arrival order whatever order they are given in.
  assert.deepEqual(
    spanRows(coverageSpans({ onHandEaches: 2000, dailyUseEaches: 1000, deliveries: [late[1], late[0]], targetDay: 12 })),
    [["onhand", 1, 2, null], ["delivery", 3, 4, "X"], ["gap", 5, 7, null], ["delivery", 8, 10, "Y"], ["gap", 11, 12, null]],
  );
  assert.throws(() => coverageSpans({ onHandEaches: 1000, dailyUseEaches: 0, deliveries: [], targetDay: 5 }), /Daily use must be more than 0/);
});
