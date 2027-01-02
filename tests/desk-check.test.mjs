// An independent check of the desk. It does not use shared/day.mjs, the walk in
// shared/coverage.mjs or the planner in shared/plan.mjs. For every item, every
// day and both choices it works out stock, empty days, reach, the pick, the
// order and the cost from the data files, then reads the same off the page.
// It uses the desk's spec check and contract list to know what may be ordered.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";

import { isOnContract } from "../shared/contracts.mjs";
import { gateItem } from "../shared/gate.mjs";
import { findChrome, launchBrowser } from "./support/browser.mjs";
import { startSites } from "./support/sites.mjs";

const skip = findChrome() ? false : "Chrome is not installed";
const json = async (file) => JSON.parse(await readFile(new URL("../" + file, import.meta.url), "utf8"));

async function samples() {
  const scenarios = await json("data/scenarios.json");
  const internal = await json("data/internal-sites.json");
  const catalogs = [];
  for (const letter of ["a", "b", "c"]) {
    const catalog = await json(`data/suppliers/${letter}.json`);
    catalogs.push(...(catalog.items || catalog).map((row) => ({ ...row, supplierId: letter })));
  }
  // Size L is the second size of the glove sample, with the same sites.
  return [...scenarios.examples, { id: "glovesl", preset: "L" }].map((example) => {
    const source = example.preset ? scenarios.presets[example.preset] : example;
    const item = example.preset ? source.regularItem : example;
    const request = { spec: item.spec, color: item.color, eachesPerBox: item.eachesPerBox, boxesPerCase: item.boxesPerCase };
    return {
      id: example.id,
      onHand: source.onHandEaches,
      use: source.dailyUseEaches,
      target: source.restockDay + source.safetyMarginDays,
      perCase: item.eachesPerBox * item.boxesPerCase,
      items: catalogs.filter((row) => row.casesAvailable > 0 && row.spec?.category === item.spec.category && gateItem(request, row).result !== "blocked"),
      sites: internal.scenarios[example.id === "glovesl" ? "gloves" : example.id] || [],
    };
  });
}

// Walk one set of deliveries from the order day. An order that arrives A days
// after it is placed first supplies on day A + 2, so its time in days is A + 1.
function walk(stock, use, left, deliveries) {
  let covered = stock / use;
  const emptyDays = [];
  const empty = (from, to) => {
    for (let d = Math.floor(from) + 1; d <= Math.min(Math.floor(to), left); d += 1) emptyDays.push(d);
  };
  for (const { arrival, eaches } of [...deliveries].sort((a, b) => a.arrival - b.arrival)) {
    if (arrival + 1 > covered) {
      empty(covered, arrival + 1);
      covered = arrival + 1;
    }
    covered += eaches / use;
  }
  empty(covered, left);
  return { empty: emptyDays, reach: Math.floor(covered), reached: Math.floor(covered) >= left };
}

const better = (a, b, keys) => {
  for (const key of keys) if (a[key] !== b[key]) return a[key] < b[key];
  return false;
};

// The best supplier order of one or two suppliers placed on the day.
function supplierOrder(sample, stock, left) {
  const line = (item, cases) => ({
    id: item.itemId, cases, arrival: item.arrivalDays,
    eaches: cases * item.eachesPerBox * item.boxesPerCase,
    cents: cases * item.priceCentsPerCase,
    off: isOnContract(item.itemId) ? 0 : cases,
  });
  const rows = [];
  const consider = (lines) => {
    const got = walk(stock, sample.use, left, lines);
    rows.push({
      lines, ...got, days: got.empty.length, short: -got.reach,
      off: lines.reduce((sum, l) => sum + l.off, 0),
      cases: lines.reduce((sum, l) => sum + l.cases, 0),
      cents: lines.reduce((sum, l) => sum + l.cents, 0),
    });
  };
  sample.items.forEach((a, index) => {
    for (let c = 1; c <= a.casesAvailable; c += 1) {
      consider([line(a, c)]);
      for (const b of sample.items.slice(index + 1)) {
        if (b.supplierId === a.supplierId) continue;
        for (let k = 1; k <= b.casesAvailable; k += 1) consider([line(a, c), line(b, k)]);
      }
    }
  });
  // Some days without stock cannot be avoided once a day has passed. A full
  // order leaves no more than those and reaches the target.
  const fewest = Math.min(...rows.map((row) => row.days));
  let single = null;
  let split = null;
  let short = null;
  for (const row of rows) {
    if (row.reached && row.days === fewest) {
      if (row.lines.length === 1 && (!single || better(row, single, ["off", "cases", "cents"]))) single = row;
      if (row.lines.length === 2 && (!split || better(row, split, ["off", "cents", "cases"]))) split = row;
    } else if (!short || better(row, short, ["days", "short", "off", "cents", "cases"])) short = row;
  }
  if (single && (!split || single.off <= split.off)) return single;
  return split || short;
}

function expected(sample, day, choice) {
  const stock = Math.max(0, sample.onHand - day * sample.use);
  const left = Math.max(0, sample.target - day);
  const behind = [];
  for (let d = Math.floor(sample.onHand / sample.use) + 1; d <= Math.min(day, sample.target); d += 1) behind.push(d);
  const nothing = walk(stock, sample.use, left, []);
  const result = (pick, got, order) => ({
    stock, pick,
    // With nothing left and nothing coming, reach stays where stock ended.
    reach: got.reach > 0 ? day + got.reach : Math.min(day, Math.floor(sample.onHand / sample.use)),
    empty: [...behind, ...got.empty.map((d) => day + d)],
    cents: order.cents,
    lines: order.lines,
    transfer: order.transfer,
  });
  const none = { cents: 0, lines: [], transfer: 0 };
  if (choice === "none") return result("no-action", nothing, none);
  if (nothing.reach >= left) return result("not-needed", nothing, none);
  const ways = [];
  const supplier = supplierOrder(sample, stock, left);
  if (supplier && supplier.days < nothing.empty.length) ways.push({ pick: "supplier", got: supplier, cents: supplier.cents });
  const moves = sample.sites.map((site) => {
    const arrival = Math.max(1, Math.ceil(site.transferHours / 24));
    const got = walk(stock, sample.use, left, [{ arrival, eaches: site.cases * sample.perCase }]);
    return { pick: "transfer", got, cents: 0, cases: site.cases, arrival, days: got.empty.length, missed: got.reached ? 0 : 1, short: -got.reach };
  }).sort((a, b) => a.days - b.days || a.missed - b.missed || a.short - b.short || a.arrival - b.arrival);
  if (moves.length && moves[0].days < nothing.empty.length) ways.push(moves[0]);
  ways.sort((a, b) => a.got.empty.length - b.got.empty.length || Number(b.got.reached) - Number(a.got.reached) || a.cents - b.cents);
  const best = ways[0];
  if (!best) return result("none", nothing, none);
  if (best.pick === "transfer") return result("transfer", best.got, { cents: 0, lines: [], transfer: best.cases });
  return result("supplier", best.got, { cents: best.cents, lines: supplier.lines.map((l) => `${l.id} ${l.cases}`).sort(), transfer: 0 });
}

const read = `(() => {
  const text = (selector) => document.querySelector(selector)?.textContent.replace(/\\s+/g, ' ').trim() ?? '';
  const said = text('.trend-outcome span').split(': ')[1] || '';
  const label = text('#day-pick');
  return {
    stock: Number(text('#day-stock').split(' ')[0].replace(/,/g, '')),
    reach: Number(text('#dash-stats .stat:nth-child(2) .tile-number b').replace(/\\D/g, '')),
    empty: [...said.matchAll(/(\\d+)(?: to (\\d+))?/g)].flatMap((run) => {
      const first = Number(run[1]);
      return Array.from({ length: Number(run[2] || run[1]) - first + 1 }, (_, i) => first + i);
    }),
    cost: text('#dash-small .small-line b'),
    pick: label.startsWith('No action') ? 'no-action' : label.includes('supplier order.') ? 'supplier'
      : label.includes('in-house transfer.') ? 'transfer' : label.includes('no order needed') ? 'not-needed'
      : label.includes('would not save') || label.includes('saves a day') ? 'none' : label,
    lines: [...document.querySelectorAll('#screen-block [data-order]')].map((row) => row.dataset.order),
    cases: [...document.querySelectorAll('#screen-plan [data-plan-line]')].map((row) => Number(row.dataset.cases)).sort(),
    transfer: Number(document.querySelector('#screen-plan [data-plan-move]')?.dataset.cases ?? 0),
  };
})()`;

let sites = null;
let browser = null;
before(async () => {
  if (skip) return;
  sites = await startSites();
  browser = await launchBrowser();
});
after(async () => {
  if (browser) await browser.close();
  if (sites) sites.stop();
});

test("independent check: every item, day and choice matches the page", { skip }, async (t) => {
  if (!browser) return t.skip("Chrome is installed but did not start");
  const page = await browser.newPage(sites.desk);
  const wrong = [];
  let checked = 0;
  try {
    await page.waitFor("document.querySelector('[data-supplier-card]') && document.querySelector('#plan-headline')");
    for (const sample of await samples()) {
      await page.evaluate(`(() => {
        const select = (id, value) => { const box = document.querySelector(id); box.value = value; box.dispatchEvent(new Event('change', { bubbles: true })); };
        if ('${sample.id}' === 'glovesl') { select('#scenario-picker', 'gloves'); document.querySelector('#size-l').click(); }
        else select('#scenario-picker', '${sample.id}');
      })()`);
      for (const choice of ["best", "none"]) {
        await page.evaluate(`document.querySelector('[data-choice=${choice}]').click()`);
        for (let day = 0; day <= sample.target; day += 1) {
          await page.evaluate(`(() => { const bar = document.querySelector('#day-range'); bar.value = '${day}'; bar.dispatchEvent(new Event('input', { bubbles: true })); })()`);
          await page.waitFor(`document.querySelector('#day-label').textContent === '${day ? "After day " + day : "Today"}'`);
          const shown = await page.evaluate(read);
          const want = expected(sample, day, choice);
          const got = {
            stock: shown.stock, reach: shown.reach, empty: shown.empty, pick: shown.pick,
            cents: Math.round(Number(shown.cost.replace(/[$,]/g, "")) * 100),
          };
          const mine = { stock: want.stock, reach: want.reach, empty: want.empty, pick: want.pick, cents: want.cents };
          // The sections below keep showing the plan under No action.
          if (choice === "best") {
            got.lines = [...shown.lines].sort();
            got.transfer = shown.transfer;
            mine.lines = want.lines.map((line) => line.split(" ")[0]);
            mine.transfer = want.transfer;
            got.cases = shown.cases;
            mine.cases = want.lines.map((line) => Number(line.split(" ")[1])).sort();
          }
          checked += 1;
          try {
            assert.deepEqual(got, mine);
          } catch {
            wrong.push({ where: `${sample.id} ${choice} day ${day}`, page: JSON.stringify(got), check: JSON.stringify(mine) });
          }
        }
        await page.evaluate("document.querySelector('#day-today').click()");
      }
    }
    t.diagnostic(`${checked} item, day and choice views checked`);
    assert.deepEqual(wrong.slice(0, 12), [], `${wrong.length} of ${checked} views differ`);
  } finally {
    await page.close();
  }
});
