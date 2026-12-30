// Coverage unit tests from plan section 3.2.
//
// Expected API (shared/coverage.mjs):
//
//   coverSupply({ onHandEaches, dailyUseEaches, deliveries }) -> { reach, gap }
//     deliveries: [{ arrivalDays, eaches }, ...]
//     Start with reach = onHandEaches / dailyUseEaches.
//     Process deliveries in arrival order. usable = arrivalDays + 1.
//     If usable > reach, add usable - reach to gap and set reach = usable.
//     Then add eaches / dailyUseEaches to reach.
//     dailyUseEaches of 0 throws Error "Daily use must be more than 0".
//
//   displayReachDay(reach) -> "day N"
//     N is reach rounded down to a whole day.
//
// Unless a row says otherwise, on hand is 4000 and daily use is 1000.
// Default npm test skips these cases while shared/coverage.mjs is absent.
// CORE_TESTS_STRICT=1 makes a missing module fail.

import assert from "node:assert/strict";
import test from "node:test";
import { loadPlannedModule } from "./core-load.mjs";

const COVERAGE_EXPORTS = ["coverSupply", "displayReachDay"];

async function coverageApi(t) {
  return loadPlannedModule(t, "shared/coverage.mjs", COVERAGE_EXPORTS);
}

function sizeM(overrides = {}) {
  return {
    onHandEaches: 4000,
    dailyUseEaches: 1000,
    deliveries: [],
    ...overrides,
  };
}

test("coverage_no_delivery", async (t) => {
  const coverage = await coverageApi(t);
  if (!coverage) return;
  const result = coverage.coverSupply(sizeM());
  assert.equal(result.reach, 4);
  assert.equal(result.gap, 0);
});

test("coverage_supplier_a_alone", async (t) => {
  const coverage = await coverageApi(t);
  if (!coverage) return;
  const result = coverage.coverSupply(sizeM({
    deliveries: [{ arrivalDays: 2, eaches: 5000 }],
  }));
  assert.equal(result.reach, 9);
  assert.equal(result.gap, 0);
});

test("coverage_supplier_c_alone", async (t) => {
  const coverage = await coverageApi(t);
  if (!coverage) return;
  const result = coverage.coverSupply(sizeM({
    deliveries: [{ arrivalDays: 3, eaches: 6000 }],
  }));
  assert.equal(result.reach, 10);
  assert.equal(result.gap, 0);
});

test("coverage_a_and_c_together", async (t) => {
  const coverage = await coverageApi(t);
  if (!coverage) return;
  const result = coverage.coverSupply(sizeM({
    deliveries: [
      { arrivalDays: 2, eaches: 5000 },
      { arrivalDays: 3, eaches: 6000 },
    ],
  }));
  assert.equal(result.reach, 15);
  assert.equal(result.gap, 0);
});

test("coverage_order_does_not_matter", async (t) => {
  const coverage = await coverageApi(t);
  if (!coverage) return;
  const result = coverage.coverSupply(sizeM({
    deliveries: [
      { arrivalDays: 3, eaches: 6000 },
      { arrivalDays: 2, eaches: 5000 },
    ],
  }));
  assert.equal(result.reach, 15);
  assert.equal(result.gap, 0);
});

test("coverage_arrival_day_before_runout_ok", async (t) => {
  const coverage = await coverageApi(t);
  if (!coverage) return;
  const result = coverage.coverSupply(sizeM({
    deliveries: [{ arrivalDays: 3, eaches: 5000 }],
  }));
  assert.equal(result.reach, 9);
  assert.equal(result.gap, 0);
});

test("coverage_arrival_on_runout_day_leaves_gap", async (t) => {
  const coverage = await coverageApi(t);
  if (!coverage) return;
  const result = coverage.coverSupply(sizeM({
    deliveries: [{ arrivalDays: 4, eaches: 5000 }],
  }));
  assert.equal(result.reach, 10);
  assert.equal(result.gap, 1);
});

test("coverage_fractional_runout", async (t) => {
  const coverage = await coverageApi(t);
  if (!coverage) return;
  const result = coverage.coverSupply(sizeM({
    onHandEaches: 4500,
    deliveries: [{ arrivalDays: 4, eaches: 5000 }],
  }));
  assert.equal(result.reach, 10);
  assert.equal(result.gap, 0.5);
});

test("coverage_nothing_on_hand", async (t) => {
  const coverage = await coverageApi(t);
  if (!coverage) return;
  const result = coverage.coverSupply(sizeM({
    onHandEaches: 0,
    deliveries: [{ arrivalDays: 2, eaches: 5000 }],
  }));
  assert.equal(result.reach, 8);
  assert.equal(result.gap, 3);
});

test("coverage_gap_before_second_delivery", async (t) => {
  const coverage = await coverageApi(t);
  if (!coverage) return;
  const result = coverage.coverSupply(sizeM({
    deliveries: [
      { arrivalDays: 2, eaches: 5000 },
      { arrivalDays: 10, eaches: 6000 },
    ],
  }));
  assert.equal(result.reach, 17);
  assert.equal(result.gap, 2);
});

test("coverage_late_supplier_size_l", async (t) => {
  const coverage = await coverageApi(t);
  if (!coverage) return;
  const result = coverage.coverSupply({
    onHandEaches: 2000,
    dailyUseEaches: 500,
    deliveries: [{ arrivalDays: 6, eaches: 9000 }],
  });
  assert.equal(result.reach, 25);
  assert.equal(result.gap, 3);
});

test("coverage_display_rounds_down", async (t) => {
  const coverage = await coverageApi(t);
  if (!coverage) return;
  assert.equal(coverage.displayReachDay(8.8), "day 8");
});

test("coverage_zero_daily_use_refused", async (t) => {
  const coverage = await coverageApi(t);
  if (!coverage) return;
  assert.throws(
    () => coverage.coverSupply(sizeM({ dailyUseEaches: 0 })),
    (error) => {
      assert.equal(error.message, "Daily use must be more than 0");
      return true;
    },
  );
});

test("coverage_rejects_bad_on_hand", async (t) => {
  const coverage = await coverageApi(t);
  if (!coverage) return;
  for (const bad of [undefined, null, "4000", -1, 1.5, NaN]) {
    assert.throws(() => coverage.coverSupply(sizeM({ onHandEaches: bad })));
  }
});

test("coverage_rejects_bad_arrival_days", async (t) => {
  const coverage = await coverageApi(t);
  if (!coverage) return;
  for (const bad of [undefined, null, "2", -1, 2.5, NaN]) {
    assert.throws(() => coverage.coverSupply(sizeM({
      deliveries: [{ arrivalDays: bad, eaches: 5000 }],
    })));
  }
});
