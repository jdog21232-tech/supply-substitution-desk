import assert from "node:assert/strict";
import test from "node:test";
import { COPY, countEntry } from "../shared/copy.mjs";

test("final bar and scenario copy matches the approved strings", () => {
  assert.equal(COPY["desk.bars"].ruleDays.text, "3 days left or fewer is Critical.");
  assert.equal(COPY["supplier.common"].ruleDays.text, "3 days left or fewer is Critical.");
  assert.equal(COPY["desk.bars"].ruleCritical.text, "Covering less than 40% of the target is Critical.");
  assert.equal(COPY["supplier.common"].ruleCritical.text, "Covering less than 40% of the target is Critical.");
  assert.equal(COPY["desk.bars"].ruleLow.text, "Covering less than 70% of the target is Low.");
  assert.equal(COPY["supplier.common"].ruleLow.text, "Covering less than 70% of the target is Low.");
  assert.equal(
    COPY["desk.scenarios"].maskBlocked.text,
    "Sample Supplier B lists a mask that does not say whether it contains latex. The spec check blocks it.",
  );
  assert.equal(COPY["supplier.common"].casesLeft.text, "{n} cases left");
  assert.equal(COPY["desk.bars"].daysLeftValueOne.text, "1 day left");
  assert.equal(COPY["desk.scenarios"].daysLeftLineOne.text, "1 day left. Restock on day {day}.");
  assert.equal(COPY["supplier.common"].casesLeftOne.text, "1 case left");
});

test("singular day and case copy is selected when n is 1", () => {
  const bars = COPY["desk.bars"];
  const scenarios = COPY["desk.scenarios"];
  const supplier = COPY["supplier.common"];
  assert.equal(countEntry(bars.daysLeftValue, bars.daysLeftValueOne, 1).text, "1 day left");
  assert.equal(countEntry(bars.daysLeftValue, bars.daysLeftValueOne, 4).text, "{n} days left");
  assert.equal(countEntry(scenarios.daysLeftLine, scenarios.daysLeftLineOne, 1).text, "1 day left. Restock on day {day}.");
  assert.equal(countEntry(scenarios.daysLeftLine, scenarios.daysLeftLineOne, 2).text, "{n} days left. Restock on day {day}.");
  assert.equal(countEntry(supplier.casesLeft, supplier.casesLeftOne, 1).text, "1 case left");
  assert.equal(countEntry(supplier.casesLeft, supplier.casesLeftOne, 5).text, "{n} cases left");
});
