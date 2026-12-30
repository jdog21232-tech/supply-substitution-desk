// Units and money unit tests from plan section 3.2.
//
// Expected API (shared/units.mjs):
//
//   casesToEaches(cases, eachesPerBox, boxesPerCase) -> integer eaches
//     eachesPerCase is eachesPerBox * boxesPerCase, calculated by the desk.
//     cases, eachesPerBox and boxesPerCase must be whole numbers >= 0.
//     Bad counts throw.
//
//   formatCostPerEach(priceCentsPerCase, eachesPerCase) -> "$0.0920"
//     Display uses four decimal places. priceCentsPerCase is whole cents.
//
//   compareCostPerEach(left, right) -> negative if left is cheaper, 0 if
//     equal, positive if left is more expensive.
//     left and right are { priceCentsPerCase, eachesPerBox, boxesPerCase }.
//     Compare with whole-number cross-multiplication, never rounded values.
//
//   requireWholeCount(value) -> value
//     Throws for -1, 1.5, "5", NaN and other non-whole counts.
//
// Default npm test skips these cases while shared/units.mjs is absent.
// CORE_TESTS_STRICT=1 makes a missing module fail.

import assert from "node:assert/strict";
import test from "node:test";
import { itemById, loadSampleData } from "./core-fixtures.mjs";
import { loadPlannedModule } from "./core-load.mjs";

const UNITS_EXPORTS = [
  "casesToEaches",
  "formatCostPerEach",
  "compareCostPerEach",
  "requireWholeCount",
];

async function unitsApi(t) {
  return loadPlannedModule(t, "shared/units.mjs", UNITS_EXPORTS);
}

test("units_case_to_eaches", async (t) => {
  const units = await unitsApi(t);
  if (!units) return;
  assert.equal(units.casesToEaches(5, 100, 10), 5000);
  assert.equal(units.casesToEaches(3, 200, 10), 6000);
});

test("units_dollars_use_thousands_separators", async (t) => {
  const units = await loadPlannedModule(t, "shared/units.mjs", ["formatDollarsFromCents"]);
  if (!units) return;
  assert.equal(units.formatDollarsFromCents(103000), "$1,030.00");
  assert.equal(units.formatDollarsFromCents(67200), "$672.00");
  assert.equal(units.formatDollarsFromCents(35800), "$358.00");
  assert.equal(units.formatDollarsFromCents(8400), "$84.00");
});

test("units_cost_per_each_display", async (t) => {
  const units = await unitsApi(t);
  if (!units) return;
  assert.equal(units.formatCostPerEach(9200, 1000), "$0.0920");
  assert.equal(units.formatCostPerEach(19000, 2000), "$0.0950");
  assert.equal(units.formatCostPerEach(5800, 1000), "$0.0580");
});

test("units_compare_cost_exact", async (t) => {
  const units = await unitsApi(t);
  if (!units) return;
  const { catalogs } = await loadSampleData();
  const itemA = itemById(catalogs, "A-101");
  const itemC = itemById(catalogs, "C-101");
  assert.ok(units.compareCostPerEach(itemA, itemC) < 0);
});

test("units_reject_bad_counts", async (t) => {
  const units = await unitsApi(t);
  if (!units) return;
  // TODO: section 3.2 lists -1, 1.5, "5", NaN but does not name the argument.
  // This test rejects each value as a case count through requireWholeCount
  // and through casesToEaches.
  for (const bad of [-1, 1.5, "5", NaN]) {
    assert.throws(() => units.requireWholeCount(bad));
    assert.throws(() => units.casesToEaches(bad, 100, 10));
  }
});
