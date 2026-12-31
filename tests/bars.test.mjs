import assert from "node:assert/strict";
import test from "node:test";
import { BAR_THRESHOLDS, barStatus, meterMarkup, stockMeterMarkup } from "../shared/bars.mjs";

test("bar thresholds mark critical, low, and ok from the documented cuts", () => {
  assert.equal(BAR_THRESHOLDS.daysCritical, 3);
  assert.equal(BAR_THRESHOLDS.coverageCritical, 0.4);
  assert.equal(BAR_THRESHOLDS.coverageLow, 0.7);
  assert.equal(barStatus(3, 15, { daysLeft: true }), "critical");
  assert.equal(barStatus(4, 15, { daysLeft: true }), "critical");
  assert.equal(barStatus(8, 15), "low");
  assert.equal(barStatus(12, 15), "ok");
  assert.equal(barStatus(15, 15), "ok");
  assert.equal(barStatus(0, 12), "critical");
});

test("bar markup shows the value, a status word, and an aria-label", () => {
  const html = meterMarkup({
    label: "On hand",
    valueText: "4 days left",
    status: "critical",
    statusText: "Critical",
    ariaLabel: "4 days left. Critical",
    start: 0,
    end: 4,
    target: 15,
    whyLabel: "Why critical?",
    detail: { bar: "This bar: On hand.", value: "4 days left. Target: day 15.", target: "", rule: "Under 40% of the target is Critical." },
  });
  assert.match(html, /4 days left/);
  assert.match(html, />Critical</);
  assert.match(html, /aria-label="4 days left. Critical"/);
  assert.match(html, /bar-critical/);
  assert.match(html, /aria-label="Why critical\?"/);
  assert.match(html, />Why\?</);
  assert.match(html, /data-why="1"/);
  assert.equal(html.includes("bar-critical") && !html.includes("Critical"), false);

  const stock = stockMeterMarkup({
    valueText: "5 left",
    status: "low",
    statusText: "Low",
    ariaLabel: "5 left. Low",
    ratio: 5 / 12,
  });
  assert.match(stock, /5 left/);
  assert.match(stock, />Low</);
  assert.match(stock, /aria-label="5 left. Low"/);
});
