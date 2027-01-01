// Exact values for the dashboard arithmetic in shared/dashboard.mjs.
// Every expected number is worked out by hand in the comment beside it.
// Rule: a delivery that arrives on day N is usable from day N + 1.

import assert from "node:assert/strict";
import test from "node:test";
import { coverSupply } from "../shared/coverage.mjs";
import {
  casesForEaches,
  coverageFigures,
  coveragePercent,
  gaugeSegments,
  peakStock,
  searchEntries,
  specCounts,
  stockByDay, watchGroups } from "../shared/dashboard.mjs";
import { buildSupplyPlan } from "../shared/plan.mjs";
import { supplierRows } from "../shared/supply-detail.mjs";
import { loadSampleData } from "./core-fixtures.mjs";

const eaches = (series) => series.map((row) => row.eaches);

// Gloves, size M: 4,000 on hand, 1,000 a day, restock 12 + margin 3 = 15.
const GLOVES = { onHandEaches: 4000, dailyUseEaches: 1000, restockDay: 12, targetDay: 15 };
// A-101: 5 cases x 1,000 = 5,000, arrives day 2, usable day 3.
// C-101: 3 cases x 2,000 = 6,000, arrives day 3, usable day 4.
const A101 = { label: "A-101", arrivalDays: 2, eaches: 5000 };
const C101 = { label: "C-101", arrivalDays: 3, eaches: 6000 };

test("dashboard: glove stock with no action, day by day", () => {
  // 4,000 less 1,000 a day: 0 after day 4, and it stays 0.
  assert.deepEqual(
    eaches(stockByDay({ ...GLOVES, deliveries: [], days: 15 })),
    [4000, 3000, 2000, 1000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  );
});

test("dashboard: glove stock with the plan, day by day", () => {
  const series = stockByDay({ ...GLOVES, deliveries: [A101, C101], days: 15 });
  // Day 3: 2,000 - 1,000 + 5,000 = 6,000. Day 4: 6,000 - 1,000 + 6,000 =
  // 11,000. Then 11 days at 1,000 a day: 0 after day 15.
  assert.deepEqual(
    eaches(series),
    [4000, 3000, 2000, 6000, 11000, 10000, 9000, 8000, 7000, 6000, 5000, 4000, 3000, 2000, 1000, 0],
  );
  assert.deepEqual(series[3], { day: 3, eaches: 6000, received: ["A-101"] });
  assert.deepEqual(series[4], { day: 4, eaches: 11000, received: ["C-101"] });
  assert.deepEqual(peakStock(series), { day: 4, eaches: 11000, received: ["C-101"] });
});

test("dashboard: a late delivery leaves days at 0, and part days are kept", () => {
  // 1,500 on hand: 500 after day 1, then 0. 3,000 arrives day 3, usable day
  // 4: 3,000 after day 4, 2,000, 1,000, 0 after day 7.
  const input = { onHandEaches: 1500, dailyUseEaches: 1000, deliveries: [{ arrivalDays: 3, eaches: 3000, label: "X" }] };
  assert.deepEqual(eaches(stockByDay({ ...input, days: 8 })), [1500, 500, 0, 0, 3000, 2000, 1000, 0, 0]);
  // The same walk as coverSupply: reach 4 + 3 = 7, gap 4 - 1.5 = 2.5.
  assert.deepEqual(coverSupply(input), { reach: 7, gap: 2.5 });
  assert.throws(() => stockByDay({ onHandEaches: 1, dailyUseEaches: 0, deliveries: [], days: 2 }), /Daily use must be more than 0/);
});

test("dashboard: coverage figures for no action, the plan and the transfer", () => {
  const none = coverageFigures({ scenario: GLOVES, deliveries: [] });
  // 4 of 15 days: 26.67%, shown as 27%. Restock 12 - 4 = 8 days later.
  assert.equal(none.daysLeft, 4);
  assert.equal(none.reachDay, 4);
  assert.equal(none.daysAdded, 0);
  assert.equal(none.coveredDays, 4);
  assert.equal(none.percent, 27);
  assert.equal(none.shortDays, 11);
  assert.equal(none.daysBeforeRestock, 8);
  const plan = coverageFigures({ scenario: GLOVES, deliveries: [A101, C101] });
  // 4 + 5 + 6 = day 15, which is 11 days more.
  assert.equal(plan.reachDay, 15);
  assert.equal(plan.daysAdded, 11);
  assert.equal(plan.shortDays, 0);
  // Central Warehouse: 2 cases x 1,000 = 2,000, arrives day 1. 4 + 2 = day 6.
  const transfer = coverageFigures({ scenario: GLOVES, deliveries: [{ label: "T", arrivalDays: 1, eaches: 2000 }] });
  assert.equal(transfer.reachDay, 6);
  assert.equal(transfer.daysAdded, 2);
  assert.equal(transfer.shortDays, 9);
  assert.deepEqual(eaches(transfer.series), [4000, 3000, 4000, 3000, 2000, 1000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
});

test("dashboard: gauge percent and segments never overstate or hide coverage", () => {
  // 4 / 15 = 26.67 -> 27. 27 segments x 0.2667 = 7.2 -> 7.
  assert.equal(coveragePercent(4, 15), 27);
  assert.equal(gaugeSegments(4, 15, 27), 7);
  // 14 / 15 = 93.33 -> 93. 27 x 0.9333 = 25.2 -> 25.
  assert.equal(coveragePercent(14, 15), 93);
  assert.equal(gaugeSegments(14, 15, 27), 25);
  // 2 / 23 = 8.70 -> 9. 27 x 0.087 = 2.35 -> 2.
  assert.equal(coveragePercent(2, 23), 9);
  assert.equal(gaugeSegments(2, 23, 27), 2);
  // 199 / 200 = 99.5, which rounds to 100 but is not covered: 99 and 26.
  assert.equal(coveragePercent(199, 200), 99);
  assert.equal(gaugeSegments(199, 200, 27), 26);
  // 1 / 1,000 rounds to 0 but is not nothing: 1 and 1.
  assert.equal(coveragePercent(1, 1000), 1);
  assert.equal(gaugeSegments(1, 1000, 27), 1);
  for (const [covered, target, percent, segments] of [[15, 15, 100, 27], [20, 15, 100, 27], [0, 15, 0, 0], [4, 0, 0, 0]]) {
    assert.equal(coveragePercent(covered, target), percent);
    assert.equal(gaugeSegments(covered, target, 27), segments);
  }
});

test("dashboard: cartons drawn for the stock on the shelf", () => {
  assert.equal(casesForEaches(4000, 1000), 4);
  assert.equal(casesForEaches(11000, 1000), 11);
  // A part case is one carton on the shelf.
  assert.equal(casesForEaches(4001, 1000), 5);
  assert.equal(casesForEaches(0, 1000), 0);
  // IV kits: 14,000 / (50 x 10) = 28, the most the shelf can show.
  assert.equal(casesForEaches(14000, 500), 28);
  assert.throws(() => casesForEaches(1, 0), /Eaches per case must be more than 0/);
});

test("dashboard: every sample scenario, from the real catalogs", async () => {
  const { scenarios, catalogs } = await loadSampleData();
  const byLetter = { a: catalogs[0], b: catalogs[1], c: catalogs[2] };
  const items = catalogs.flatMap((catalog) => catalog.items.map((item) => ({ ...item, supplierId: catalog.supplierId })));
  const preset = (key) => ({ ...scenarios.presets[key], ...scenarios.presets[key].regularItem });
  const example = (id) => scenarios.examples.find((row) => row.id === id);
  const expected = [
    // id, source, days left, percent, plan reach, added, short, passed, blocked
    // M: 4 + 5 + 6 = 15. A-102 (latex not stated) and B-101 (latex) blocked.
    ["M", preset("M"), 4, 27, 15, 11, 0, 2, ["A-102", "B-101"]],
    // L: 2,000 / 500 = 4. 4 / 13 = 30.77. C-201 3 cases x 2,000 = 12 days.
    ["L", preset("L"), 4, 31, 16, 12, 0, 2, ["B-201"]],
    // IV: 14,000 / 1,000 = 14. A-301 2 x 500 = 1 day.
    ["iv", example("iv"), 14, 93, 15, 1, 0, 2, ["B-301"]],
    // Saline: 2 of 23. Nothing lands in time: 23 - 2 = 21 short.
    ["saline", example("saline"), 2, 9, 2, 0, 21, 2, ["B-401"]],
    // Masks: day 8 of 15, 53.33. A-501 4 cases = 8 days, day 16.
    ["masks", example("masks"), 8, 53, 16, 8, 0, 2, ["B-501"]],
    // Dressings: 3 of 13 = 23.08. 6 + 4 days more = day 13.
    ["wound", example("wound"), 3, 23, 13, 10, 0, 2, ["B-601"]],
  ];
  for (const [id, source, daysLeft, percent, reach, added, short, passed, blocked] of expected) {
    const scenario = {
      onHandEaches: source.onHandEaches,
      dailyUseEaches: source.dailyUseEaches,
      restockDay: source.restockDay,
      safetyMarginDays: source.safetyMarginDays,
      targetDay: source.restockDay + source.safetyMarginDays,
    };
    const request = { spec: source.spec, color: source.color, eachesPerBox: source.eachesPerBox, boxesPerCase: source.boxesPerCase };
    const plan = buildSupplyPlan({ request, scenario, items });
    const deliveries = plan.lines.map((line) => {
      const item = items.find((row) => row.itemId === line.itemId);
      return { label: line.itemId, arrivalDays: item.arrivalDays, eaches: line.cases * item.eachesPerBox * item.boxesPerCase };
    });
    const none = coverageFigures({ scenario, deliveries: [] });
    const after = coverageFigures({ scenario, deliveries });
    assert.equal(none.daysLeft, daysLeft, id);
    assert.equal(none.percent, percent, id);
    assert.equal(after.reachDay, reach, id);
    assert.equal(after.reachDay, Math.floor(plan.reach), id);
    assert.equal(after.daysAdded, added, id);
    assert.equal(after.shortDays, short, id);
    const spec = specCounts(supplierRows(request, byLetter));
    assert.deepEqual(spec, { listed: passed + blocked.length, passed, blocked: blocked.length, blockedItems: blocked }, id);
  }
});

test("dashboard: search matches every word in any order", () => {
  const entries = [{ text: "Exam gloves, size M H-101" }, { text: "Exam gloves, size L H-201" }, { text: "Surgical masks H-501" }];
  assert.deepEqual(searchEntries(entries, "GLOVES exam"), [entries[0], entries[1]]);
  assert.deepEqual(searchEntries(entries, "h-201"), [entries[1]]);
  assert.deepEqual(searchEntries(entries, "  "), entries);
  assert.deepEqual(searchEntries(entries, "gloves masks"), []);
});

test("the status list shows at most two items each, keeps its order, and always includes the current item", () => {
  const item = (id, status, current = false) => ({ id, status, daysLeft: 2, current });
  const rows = [item("gloves", "critical", true), item("iv", "ok"), item("saline", "critical"), item("masks", "low"), item("wound", "critical")];
  const ids = (items) => watchGroups(items).map((group) => [group.status, group.total, group.items.map((row) => row.id)]);
  assert.deepEqual(ids(rows), [["critical", 3, ["gloves", "saline"]], ["low", 1, ["masks"]], ["ok", 1, ["iv"]]]);
  assert.deepEqual(ids(rows.map((row) => ({ ...row, current: row.id === "wound" })))[0], ["critical", 3, ["gloves", "wound"]]);
  assert.deepEqual(ids([])[0], ["critical", 0, []]);
});
