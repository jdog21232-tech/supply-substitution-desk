// Ranking and plan unit tests from plan section 3.2.
//
// Expected API (shared/plan.mjs):
//
//   rankCatalogItems({ request, scenario, items }) -> {
//     ranked: [{ itemId, rank, ... }, ...],
//     blocked: [{ itemId, rank, ... }, ...]
//   }
//     Rank only items that pass the gate. Order: arrives in time, then
//     reaches the target with full stock, then lowest cost per each.
//     Ties: meets_all_listed_specs, then earlier arrival, then item ID.
//     Blocked items sit in blocked and never receive a rank (rank is null).
//
//   buildSupplyPlan({ request, scenario, items, holds }) -> {
//     lines: [{ itemId, supplierId, cases }, ...],
//     totalCents: integer,
//     reach: number,
//     gap: number,
//     message: string | null
//   }
//     Use only items that pass the gate. Prefer one supplier that reaches
//     the target with no gap, fewest cases, then lowest total cost. Only if
//     none can, try pairs of different suppliers and whole-case counts;
//     lowest total cost, then fewest cases. Never use three suppliers.
//     If no plan reaches the target, keep the gap-free plan with the longest
//     reach and set message to "Short of the target by 1 day" or
//     "Short of the target by N days".
//     holds: [{ itemId, cases, expired }]. An expired hold is removed and
//     the plan is recalculated. The desk does not ask that supplier again,
//     so that supplier's items are left out of the new plan.
//
// request and scenario match tests/core-fixtures.mjs.
// items are catalog items with supplierId attached.
// Money is whole cents. Display dollars in the table equal totalCents / 100.
//
// Default npm test skips these cases while shared/plan.mjs is absent.
// CORE_TESTS_STRICT=1 makes a missing module fail.

import assert from "node:assert/strict";
import test from "node:test";
import {
  clone,
  dollarsFromCents,
  itemById,
  itemsForSize,
  lineCases,
  loadSampleData,
  planLines,
  requestFromPreset,
  scenarioFromPreset,
} from "./core-fixtures.mjs";
import { loadPlannedModule } from "./core-load.mjs";

const PLAN_EXPORTS = ["rankCatalogItems", "buildSupplyPlan"];

async function planApi(t) {
  return loadPlannedModule(t, "shared/plan.mjs", PLAN_EXPORTS);
}

function rankedIds(result) {
  return result.ranked.map((entry) => entry.itemId);
}

function blockedIds(result) {
  return result.blocked.map((entry) => entry.itemId);
}

test("rank_demo_order", async (t) => {
  const plan = await planApi(t);
  if (!plan) return;
  const { scenarios, catalogs } = await loadSampleData();
  const result = plan.rankCatalogItems({
    request: requestFromPreset(scenarios.presets.M),
    scenario: scenarioFromPreset(scenarios.presets.M),
    items: itemsForSize(catalogs, "M"),
  });
  assert.deepEqual(rankedIds(result), ["A-101", "C-101"]);
  // TODO: section 3.1 does not name a sort for the blocked list. The table
  // lists B-101, A-102, so this test asserts that order.
  assert.deepEqual(blockedIds(result), ["B-101", "A-102"]);
});

test("rank_late_item_below_in_time", async (t) => {
  const plan = await planApi(t);
  if (!plan) return;
  const { scenarios, catalogs } = await loadSampleData();
  const result = plan.rankCatalogItems({
    request: requestFromPreset(scenarios.presets.L),
    scenario: scenarioFromPreset(scenarios.presets.L),
    items: itemsForSize(catalogs, "L"),
  });
  assert.deepEqual(rankedIds(result), ["C-201", "A-201"]);
});

test("rank_blocked_never_ranked", async (t) => {
  const plan = await planApi(t);
  if (!plan) return;
  const { scenarios, catalogs } = await loadSampleData();
  const items = itemsForSize(catalogs, "M").map((item) => {
    if (item.itemId !== "B-101") return item;
    return { ...item, priceCentsPerCase: 1 };
  });
  const result = plan.rankCatalogItems({
    request: requestFromPreset(scenarios.presets.M),
    scenario: scenarioFromPreset(scenarios.presets.M),
    items,
  });
  assert.equal(rankedIds(result).includes("B-101"), false);
  const blocked = result.blocked.find((entry) => entry.itemId === "B-101");
  assert.ok(blocked);
  assert.equal(blocked.rank, null);
});

test("rank_tie_prefers_all_specs", async (t) => {
  const plan = await planApi(t);
  if (!plan) return;
  const { scenarios, catalogs } = await loadSampleData();
  // TODO: the table says A-101 and C-101 at equal cost per each, but it does
  // not name the prices. C-101 is set to 18400 cents per case so both items
  // cost 9.2 cents per each (A-101 is 9200 cents / 1000 eaches; C-101 holds
  // 2000 eaches per case).
  const items = itemsForSize(catalogs, "M").map((item) => {
    if (item.itemId !== "C-101") return item;
    return { ...item, priceCentsPerCase: 18400 };
  });
  const result = plan.rankCatalogItems({
    request: requestFromPreset(scenarios.presets.M),
    scenario: scenarioFromPreset(scenarios.presets.M),
    items,
  });
  assert.equal(rankedIds(result)[0], "A-101");
  assert.equal(rankedIds(result)[1], "C-101");
});

test("plan_demo_split", async (t) => {
  const planApiModule = await planApi(t);
  if (!planApiModule) return;
  const { scenarios, catalogs } = await loadSampleData();
  const plan = planApiModule.buildSupplyPlan({
    request: requestFromPreset(scenarios.presets.M),
    scenario: scenarioFromPreset(scenarios.presets.M),
    items: itemsForSize(catalogs, "M"),
  });
  assert.equal(lineCases(plan, "A-101"), 5);
  assert.equal(lineCases(plan, "C-101"), 3);
  assert.equal(plan.totalCents, 103000);
  assert.equal(dollarsFromCents(plan.totalCents), "$1,030.00");
  assert.equal(Math.floor(plan.reach), 15);
});

test("plan_single_preferred_over_split", async (t) => {
  const planApiModule = await planApi(t);
  if (!planApiModule) return;
  const { scenarios, catalogs } = await loadSampleData();
  const plan = planApiModule.buildSupplyPlan({
    request: requestFromPreset(scenarios.presets.L),
    scenario: scenarioFromPreset(scenarios.presets.L),
    items: itemsForSize(catalogs, "L"),
  });
  assert.equal(lineCases(plan, "C-201"), 3);
  assert.equal(planLines(plan).length, 1);
  assert.equal(plan.totalCents, 57000);
  assert.equal(dollarsFromCents(plan.totalCents), "$570.00");
  assert.equal(Math.floor(plan.reach), 16);
});

test("plan_split_uses_fewest_dollars", async (t) => {
  const planApiModule = await planApi(t);
  if (!planApiModule) return;
  const { scenarios, catalogs } = await loadSampleData();
  const scenario = scenarioFromPreset(scenarios.presets.M);
  scenario.onHandEaches = 5000;
  const plan = planApiModule.buildSupplyPlan({
    request: requestFromPreset(scenarios.presets.M),
    scenario,
    items: itemsForSize(catalogs, "M"),
  });
  assert.equal(lineCases(plan, "A-101"), 4);
  assert.equal(lineCases(plan, "C-101"), 3);
  assert.equal(plan.totalCents, 93800);
  assert.equal(dollarsFromCents(plan.totalCents), "$938.00");
  assert.equal(Math.floor(plan.reach), 15);
});

test("plan_earlier_restock", async (t) => {
  const planApiModule = await planApi(t);
  if (!planApiModule) return;
  const { scenarios, catalogs } = await loadSampleData();
  const scenario = scenarioFromPreset(scenarios.presets.M);
  scenario.restockDay = 8;
  scenario.targetDay = 11;
  const plan = planApiModule.buildSupplyPlan({
    request: requestFromPreset(scenarios.presets.M),
    scenario,
    items: itemsForSize(catalogs, "M"),
  });
  assert.equal(lineCases(plan, "A-101"), 5);
  assert.equal(lineCases(plan, "C-101"), 1);
  assert.equal(plan.totalCents, 65000);
  assert.equal(dollarsFromCents(plan.totalCents), "$650.00");
  assert.equal(Math.floor(plan.reach), 11);
});

test("plan_falls_short", async (t) => {
  const planApiModule = await planApi(t);
  if (!planApiModule) return;
  const { scenarios, catalogs } = await loadSampleData();
  const scenario = scenarioFromPreset(scenarios.presets.M);
  scenario.onHandEaches = 3000;
  const plan = planApiModule.buildSupplyPlan({
    request: requestFromPreset(scenarios.presets.M),
    scenario,
    items: itemsForSize(catalogs, "M"),
  });
  assert.equal(lineCases(plan, "A-101"), 5);
  assert.equal(lineCases(plan, "C-101"), 3);
  assert.equal(Math.floor(plan.reach), 14);
  assert.equal(plan.message, "Short of the target by 1 day");
});

test("plan_never_uses_blocked", async (t) => {
  const planApiModule = await planApi(t);
  if (!planApiModule) return;
  const { scenarios, catalogs } = await loadSampleData();
  const items = itemsForSize(catalogs, "M").map((item) => {
    if (item.itemId === "A-101" || item.itemId === "C-101") {
      return { ...item, casesAvailable: 0 };
    }
    return item;
  });
  const plan = planApiModule.buildSupplyPlan({
    request: requestFromPreset(scenarios.presets.M),
    scenario: scenarioFromPreset(scenarios.presets.M),
    items,
  });
  assert.equal(planLines(plan).length, 0);
  assert.equal(lineCases(plan, "B-101"), 0);
});

test("plan_two_suppliers_must_differ", async (t) => {
  const planApiModule = await planApi(t);
  if (!planApiModule) return;
  const { scenarios, catalogs } = await loadSampleData();
  // TODO: the sample catalog has no second passing item from Supplier A.
  // This test adds A-199, a passing size M item from supplier A, sets C-101
  // stock to 0, and asserts the plan never lists A-101 and A-199 together.
  const secondFromA = clone(itemById(catalogs, "A-101"));
  secondFromA.itemId = "A-199";
  secondFromA.casesAvailable = 6;
  const items = itemsForSize(catalogs, "M").map((item) => {
    if (item.itemId === "C-101") {
      return { ...item, casesAvailable: 0 };
    }
    return item;
  });
  items.push(secondFromA);
  const plan = planApiModule.buildSupplyPlan({
    request: requestFromPreset(scenarios.presets.M),
    scenario: scenarioFromPreset(scenarios.presets.M),
    items,
  });
  const ids = planLines(plan).map((line) => line.itemId);
  assert.equal(ids.includes("A-101") && ids.includes("A-199"), false);
});

test("plan_hold_expiry_recalculates", async (t) => {
  const planApiModule = await planApi(t);
  if (!planApiModule) return;
  const { scenarios, catalogs } = await loadSampleData();
  // TODO: section 3.2 does not define the hold record. This test passes
  // holds: [{ itemId: "C-101", cases: 3, expired: true }] and expects the
  // desk to leave Supplier C out, matching "does not ask the supplier again".
  const plan = planApiModule.buildSupplyPlan({
    request: requestFromPreset(scenarios.presets.M),
    scenario: scenarioFromPreset(scenarios.presets.M),
    items: itemsForSize(catalogs, "M"),
    holds: [{ itemId: "C-101", cases: 3, expired: true }],
  });
  assert.equal(lineCases(plan, "A-101"), 5);
  assert.equal(lineCases(plan, "C-101"), 0);
  assert.equal(Math.floor(plan.reach), 9);
  assert.equal(plan.message, "Short of the target by 6 days");
});

test("plan_derives_target_from_restock_and_margin", async (t) => {
  const planApiModule = await planApi(t);
  if (!planApiModule) return;
  const { scenarios, catalogs } = await loadSampleData();
  const scenario = scenarioFromPreset(scenarios.presets.M);
  scenario.restockDay = 8;
  const plan = planApiModule.buildSupplyPlan({
    request: requestFromPreset(scenarios.presets.M),
    scenario,
    items: itemsForSize(catalogs, "M"),
  });
  assert.equal(lineCases(plan, "A-101"), 5);
  assert.equal(lineCases(plan, "C-101"), 1);
  assert.equal(plan.totalCents, 65000);
  assert.equal(Math.floor(plan.reach), 11);
});

test("plan_rejects_missing_restock_or_margin", async (t) => {
  const planApiModule = await planApi(t);
  if (!planApiModule) return;
  const { scenarios, catalogs } = await loadSampleData();
  const request = requestFromPreset(scenarios.presets.M);
  const items = itemsForSize(catalogs, "M");
  const missingRestock = scenarioFromPreset(scenarios.presets.M);
  delete missingRestock.restockDay;
  const missingMargin = scenarioFromPreset(scenarios.presets.M);
  delete missingMargin.safetyMarginDays;
  assert.throws(() => planApiModule.buildSupplyPlan({
    request,
    scenario: missingRestock,
    items,
  }));
  assert.throws(() => planApiModule.buildSupplyPlan({
    request,
    scenario: missingMargin,
    items,
  }));
  assert.throws(() => planApiModule.rankCatalogItems({
    request,
    scenario: missingRestock,
    items,
  }));
});

test("plan_on_hand_already_meets_target", async (t) => {
  const planApiModule = await planApi(t);
  if (!planApiModule) return;
  const { scenarios, catalogs } = await loadSampleData();
  const scenario = scenarioFromPreset(scenarios.presets.M);
  scenario.onHandEaches = 15000;
  const plan = planApiModule.buildSupplyPlan({
    request: requestFromPreset(scenarios.presets.M),
    scenario,
    items: itemsForSize(catalogs, "M"),
  });
  assert.equal(planLines(plan).length, 0);
  assert.equal(plan.totalCents, 0);
  assert.equal(plan.message, null);
  assert.equal(Math.floor(plan.reach), 15);
});

test("plan_rejects_bad_price", async (t) => {
  const planApiModule = await planApi(t);
  if (!planApiModule) return;
  const { scenarios, catalogs } = await loadSampleData();
  const items = itemsForSize(catalogs, "M").map((item) => {
    if (item.itemId !== "C-101") return item;
    const next = { ...item };
    delete next.priceCentsPerCase;
    return next;
  });
  assert.throws(() => planApiModule.buildSupplyPlan({
    request: requestFromPreset(scenarios.presets.M),
    scenario: scenarioFromPreset(scenarios.presets.M),
    items,
  }));
});

test("plan_zero_stock_not_ranked_in_time", async (t) => {
  const planApiModule = await planApi(t);
  if (!planApiModule) return;
  const { scenarios, catalogs } = await loadSampleData();
  const items = itemsForSize(catalogs, "M").map((item) => {
    if (item.itemId !== "A-101") return item;
    return { ...item, casesAvailable: 0 };
  });
  const result = planApiModule.rankCatalogItems({
    request: requestFromPreset(scenarios.presets.M),
    scenario: scenarioFromPreset(scenarios.presets.M),
    items,
  });
  const ranked = rankedIds(result);
  assert.equal(ranked[0], "C-101");
  assert.equal(ranked.includes("A-101") && ranked[0] === "A-101", false);
});

test("plan_one_supplier_does_not_combine_two_items", async (t) => {
  const planApiModule = await planApi(t);
  if (!planApiModule) return;
  const { scenarios, catalogs } = await loadSampleData();
  const secondFromA = clone(itemById(catalogs, "A-101"));
  secondFromA.itemId = "A-103";
  secondFromA.casesAvailable = 6;
  const items = [
    clone(itemById(catalogs, "A-101")),
    secondFromA,
  ];
  const plan = planApiModule.buildSupplyPlan({
    request: requestFromPreset(scenarios.presets.M),
    scenario: scenarioFromPreset(scenarios.presets.M),
    items,
  });
  const ids = planLines(plan).map((line) => line.itemId);
  assert.equal(ids.includes("A-101") && ids.includes("A-103"), false);
});

test("plan_duplicate_item_ids_across_suppliers", async (t) => {
  const planApiModule = await planApi(t);
  if (!planApiModule) return;
  const { scenarios, catalogs } = await loadSampleData();
  const items = itemsForSize(catalogs, "M").map((item) => {
    if (item.itemId !== "C-101") return item;
    return { ...item, itemId: "A-101" };
  });
  const plan = planApiModule.buildSupplyPlan({
    request: requestFromPreset(scenarios.presets.M),
    scenario: scenarioFromPreset(scenarios.presets.M),
    items,
  });
  const fromA = planLines(plan).find((line) => line.supplierId === "a");
  const fromC = planLines(plan).find((line) => line.supplierId === "c");
  assert.equal(fromA && fromA.cases, 5);
  assert.equal(fromC && fromC.cases, 3);
  assert.equal(plan.totalCents, 103000);
});

test("plan_rejects_string_cases_available", async (t) => {
  const planApiModule = await planApi(t);
  if (!planApiModule) return;
  const { scenarios, catalogs } = await loadSampleData();
  const items = itemsForSize(catalogs, "M").map((item) => {
    if (item.itemId !== "A-101") return item;
    return { ...item, casesAvailable: "5" };
  });
  assert.throws(() => planApiModule.buildSupplyPlan({
    request: requestFromPreset(scenarios.presets.M),
    scenario: scenarioFromPreset(scenarios.presets.M),
    items,
  }));
});
