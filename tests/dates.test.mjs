// Date unit tests from plan section 3.2.
//
// Expected API (shared/dates.mjs):
//
//   dayNumberFromDates(today, arrival) -> integer
//     today and arrival are calendar dates as "YYYY-MM-DD".
//     Day 0 is today. The result is the arrival date minus today in whole
//     calendar days. Use calendar dates, not local elapsed hours, so a
//     clock change cannot shift the count.
//
// Default npm test skips these cases while shared/dates.mjs is absent.
// CORE_TESTS_STRICT=1 makes a missing module fail.

import assert from "node:assert/strict";
import test from "node:test";
import { loadPlannedModule } from "./core-load.mjs";

async function datesApi(t) {
  return loadPlannedModule(t, "shared/dates.mjs", ["dayNumberFromDates"]);
}

test("dates_arrival_to_day_number", async (t) => {
  const dates = await datesApi(t);
  if (!dates) return;
  assert.equal(dates.dayNumberFromDates("2026-12-30", "2027-01-02"), 3);
});

test("dates_across_clock_change", async (t) => {
  const dates = await datesApi(t);
  if (!dates) return;
  assert.equal(dates.dayNumberFromDates("2027-03-13", "2027-03-15"), 2);
});
