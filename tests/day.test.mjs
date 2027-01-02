// The picture of one selected day, checked for every sample item and every day
// against a walk written here, not with the planner's own code.
//
// The walk uses the desk's delivery rule: an order placed on day N whose
// arrival is A days later first supplies day N + A + 2. Nothing arrives that
// was not ordered.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { deskDay } from "../shared/day.mjs";
import { withContracts } from "../shared/contracts.mjs";
import { buildSupplyPlan } from "../shared/plan.mjs";
import { quoteBySpec } from "../shared/quote.mjs";
import { supplierRows } from "../shared/supply-detail.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const json = async (file) => JSON.parse(await readFile(path.join(ROOT, file), "utf8"));
const LETTERS = ["a", "b", "c"];

async function samples() {
  const scenarios = await json("data/scenarios.json");
  const internal = await json("data/internal-sites.json");
  const catalogs = {};
  for (const letter of LETTERS) catalogs[letter] = await json(`data/suppliers/${letter}.json`);
  return scenarios.examples.map((example) => {
    const source = example.preset ? scenarios.presets[example.preset] : example;
    const item = example.preset ? source.regularItem : example;
    const request = { spec: item.spec, color: item.color, eachesPerBox: item.eachesPerBox, boxesPerCase: item.boxesPerCase };
    return {
      id: example.id,
      request,
      scenario: { ...source, targetDay: source.restockDay + source.safetyMarginDays },
      items: LETTERS.flatMap((letter) => quoteBySpec(request.spec, catalogs[letter]).items.map((row) => ({ ...row, supplierId: letter }))),
      sites: internal.scenarios[example.id] || [],
      listed: supplierRows({ ...request, dailyUseEaches: source.dailyUseEaches }, catalogs)
        .map((row) => ({ ...row, supplierId: row.itemId[0].toLowerCase() })),
    };
  });
}

// Stock at the end of the selected day.
const stockAfter = (s, day) => Math.max(0, s.onHandEaches - day * s.dailyUseEaches);

// Whole days from day + 1 to the target with no stock, for one set of orders
// placed on the day. A day that stock only partly covers counts as empty unless
// what comes in next fills it. lead 2 is the desk's delivery rule.
function emptyAhead(s, day, orders, lead = 2) {
  let covered = stockAfter(s, day) / s.dailyUseEaches; // covered through day + covered
  let empty = 0;
  let reached = Math.min(Math.floor(covered), s.targetDay - day);
  for (const order of [...orders].sort((a, b) => a.arrival - b.arrival)) {
    const first = order.arrival + lead - 1; // days before this one come from older stock
    if (first > covered) {
      empty += Math.max(0, Math.min(first, s.targetDay - day) - reached);
      reached = Math.max(reached, Math.min(first, s.targetDay - day));
      covered = first;
    }
    covered += order.eaches / s.dailyUseEaches;
    reached = Math.max(reached, Math.min(Math.floor(covered), s.targetDay - day));
  }
  return empty + Math.max(0, s.targetDay - day - reached);
}

// Every order of one or two suppliers, and the one with no lines.
function everyOrder(items) {
  const line = (item, cases) => ({ item, cases, arrival: item.arrivalDays, eaches: cases * item.eachesPerBox * item.boxesPerCase, cents: cases * item.priceCentsPerCase });
  const all = [[]];
  items.forEach((a, index) => {
    for (let c = 1; c <= a.casesAvailable; c += 1) {
      all.push([line(a, c)]);
      for (const b of items.slice(index + 1)) {
        if (b.supplierId === a.supplierId) continue;
        for (let k = 1; k <= b.casesAvailable; k += 1) all.push([line(a, c), line(b, k)]);
      }
    }
  });
  return all;
}

const linesOf = (picture, items) => picture.lines.map((row) => {
  const item = items.find((entry) => entry.itemId === row.itemId);
  return { arrival: item.arrivalDays, eaches: row.cases * item.eachesPerBox * item.boxesPerCase };
});

// An order is only made of items the desk's own spec check passes.
const passingOnly = (sample) => sample.items.filter((item) => sample.listed.some((row) => row.itemId === item.itemId && !row.blocked));

test("every item, every day: stock, fewest days without stock and the sums agree", async () => {
  for (const sample of await samples()) {
    const { scenario } = sample;
    const usable = passingOnly(sample);
    const orders = everyOrder(usable);
    const today = deskDay({ ...sample, day: 0 });
    for (let day = 0; day <= scenario.targetDay; day += 1) {
      const where = `${sample.id} day ${day}`;
      const picture = deskDay({ ...sample, day });
      assert.equal(picture.stock, stockAfter(scenario, day), where);
      const nothing = emptyAhead(scenario, day, []);
      const fewest = Math.min(...orders.map((order) => emptyAhead(scenario, day, order)));
      const moves = sample.sites.map((site) => emptyAhead(scenario, day, [{
        arrival: Math.max(1, Math.ceil(site.transferHours / 24)),
        eaches: site.cases * sample.request.eachesPerBox * sample.request.boxesPerCase,
      }]));
      const move = Math.min(...moves);
      const best = Math.min(fewest, move);
      // The pick leaves the fewest days without stock of either way.
      if (!picture.needed) assert.equal(picture.pick, "not-needed", where);
      else if (best === nothing) assert.deepEqual([picture.pick, picture.lines, picture.move, picture.noHelp], ["none", [], null, true], where);
      else {
        assert.equal(picture.emptyAhead, best, where);
        if (move < fewest) assert.equal(picture.pick, "transfer", where);
        if (fewest < move) assert.equal(picture.pick, "supplier", where);
        if (picture.pick === "supplier") assert.equal(emptyAhead(scenario, day, linesOf(picture, usable)), fewest, where);
      }
      assert.equal(picture.totalCents, picture.lines.reduce((sum, row) => sum + row.totalCents, 0), where);
      assert.equal(picture.cases, picture.move ? picture.move.cases : picture.lines.reduce((sum, row) => sum + row.cases, 0), where);
      assert.ok(picture.lines.every((row) => row.orderDay === day && row.arrivalDay === day + row.arrivalDays), where);
      assert.equal(picture.emptyDays, picture.emptyBehind + picture.emptyAhead, where);
      assert.equal(picture.emptyRuns.reduce((sum, [first, last]) => sum + last - first + 1, 0), picture.emptyDays, where);
      assert.equal(picture.view.plan.reachDay, picture.reachDay, where);
      assert.deepEqual(picture.vsToday, {
        emptyDays: picture.emptyDays - today.emptyDays,
        totalCents: picture.totalCents - today.totalCents,
        cases: picture.cases - today.cases,
        reachDay: picture.reachDay - today.reachDay,
      }, where);
      // The day line covers days 1 to the end of the chart with no hole or overlap.
      assert.equal(picture.planSpans.reduce((next, span) => (assert.equal(span.start, next, where), span.end + 1), 1), picture.view.lastDay + 1, where);
    }
  }
});

test("saline: neither way ever saves a whole day, so every day says so", async () => {
  const sample = (await samples()).find((row) => row.id === "saline");
  for (let day = 0; day < sample.scenario.targetDay; day += 1) {
    const picture = deskDay({ ...sample, day });
    assert.deepEqual([picture.pick, picture.lines, picture.move], ["none", [], null], `day ${day}`);
  }
});

test("the in-house transfer is picked only where the walk says it does as well or better", async () => {
  const picked = {};
  for (const sample of await samples()) {
    for (let day = 0; day <= sample.scenario.targetDay; day += 1) {
      if (deskDay({ ...sample, day }).pick === "transfer") (picked[sample.id] ??= []).push(day);
    }
  }
  assert.deepEqual(picked, { gloves: [11, 12], masks: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], wound: [8, 9, 10] });
});

test("day 0 is today's plan, and a later day leaves what it was given alone", async () => {
  for (const sample of await samples()) {
    const plan = buildSupplyPlan({ request: sample.request, scenario: sample.scenario, items: withContracts(sample.items) });
    const before = JSON.stringify(sample);
    const today = deskDay({ ...sample, day: 0 });
    if (today.pick === "supplier") {
      assert.deepEqual(today.lines.map((row) => [row.itemId, row.cases]), plan.lines.map((row) => [row.itemId, row.cases]), sample.id);
      assert.equal(today.totalCents, plan.totalCents, sample.id);
    } else {
      assert.deepEqual([today.lines, today.totalCents], [[], 0], sample.id);
    }
    deskDay({ ...sample, day: 8 });
    assert.deepEqual(deskDay({ ...sample, day: 0 }), today, sample.id);
    assert.equal(JSON.stringify(sample), before, sample.id);
  }
});

test("gloves by hand: the plan on the days the report names", async () => {
  const sample = (await samples()).find((row) => row.id === "gloves");
  const at = (day) => {
    const p = deskDay({ ...sample, day });
    return [p.stock, p.lines.map((row) => `${row.itemId} x ${row.cases}`).join(", "), p.totalCents, p.emptyBehind, p.emptyAhead, p.reachDay];
  };
  assert.deepEqual(at(0), [4000, "A-101 x 5, C-101 x 3", 103000, 0, 0, 15]);
  assert.deepEqual(at(2), [2000, "A-101 x 4, C-101 x 3", 93800, 0, 1, 15]);
  assert.deepEqual(at(8), [0, "A-101 x 4", 36800, 4, 3, 15]);
  assert.deepEqual(at(11), [0, "", 0, 7, 2, 15]);
  assert.deepEqual(at(13), [0, "", 0, 9, 2, 4]);
});

test("the timeline's line and the stock figures leave the same days empty, every item and day", async () => {
  const runsToDays = (runs) => runs.flatMap(([first, last]) => Array.from({ length: last - first + 1 }, (_, i) => first + i));
  for (const s of await samples()) {
    for (let day = 0; day <= s.scenario.targetDay; day += 1) {
      const pic = deskDay({ ...s, day });
      // The figures list empty days up to the target or the reach; the line
      // runs to the end of the chart.
      const end = Math.min(pic.view.lastDay, Math.max(pic.targetDay, pic.reachDay));
      const gaps = pic.planSpans.filter((span) => span.kind === "gap").map((span) => [span.start, span.end]);
      assert.deepEqual(runsToDays(gaps).filter((d) => d <= end), runsToDays(pic.view.plan.out).filter((d) => d <= end), `${s.id} day ${day}`);
    }
  }
});

test("a supplier is late when waiting for it alone leaves a day without stock", async () => {
  const gloves = (await samples()).find((s) => s.id === "gloves");
  const state = (day, itemId) => deskDay({ ...gloves, day }).suppliers.find((row) => row.itemId === itemId).state;
  assert.equal(state(0, "A-101"), "in-time");
  assert.equal(state(2, "A-101"), "late");
});
