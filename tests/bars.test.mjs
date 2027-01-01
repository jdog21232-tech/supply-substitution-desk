import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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

test("status flips exactly at the 40%, 70% and 3 day cuts", () => {
  assert.equal(barStatus(39.9, 100), "critical");
  assert.equal(barStatus(40, 100), "low");
  assert.equal(barStatus(69.9, 100), "low");
  assert.equal(barStatus(70, 100), "ok");
  assert.equal(barStatus(3, 4, { daysLeft: true }), "critical");
  assert.equal(barStatus(3.1, 4, { daysLeft: true }), "ok");
});

test("green, yellow and red bars stand out 3:1 from their track and card in light and dark", () => {
  const luminance = (hex) => [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  for (const [site, track, card] of [["desk", "--line", "--card"], ["supplier", "--jg-border", "--jg-solid"]]) {
    const css = readFileSync(new URL(`../sites/${site}/index.html`, import.meta.url), "utf8");
    const blocks = [...css.matchAll(/\{([^{}]*--st-ok:[^{}]*)\}/g)].map((match) => match[1]);
    assert.equal(blocks.length, 3, `${site}: light, system dark and chosen dark (or the reverse)`);
    for (const block of blocks) {
      const read = (name) => block.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1];
      // Yellow is carried by its edge: plain yellow on white is too faint.
      for (const color of ["--st-ok", "--st-low-edge", "--st-bad"]) {
        for (const surface of [track, card]) {
          const ratio = contrast(read(color), read(surface));
          assert.ok(ratio >= 3, `${site}: ${color} on ${surface} is ${ratio.toFixed(2)}:1`);
        }
      }
    }
    for (const [status, token] of [["ok", "--st-ok"], ["low", "--st-low"], ["critical", "--st-bad"]]) {
      const rules = [...css.matchAll(new RegExp(`\\.timeline-bar\\.bar-${status} \\{([^}]*)\\}`, "g"))];
      assert.match(rules.at(-1)[1], new RegExp(`background: var\\(${token}\\)`), `${site}: ${status}`);
    }
  }
});
