// The picture of one selected day, checked for every sample item and every day
// against a walk written here, not with the planner's own code.
//
// The walk uses the desk's delivery rule: an order placed on day N whose
// arrival is A days later first supplies day N + A + 2. The restock works the
// same way for the plan's purposes: the plan never counts one still to come.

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

// Stock at the end of the selected day: use first, then the restock.
function stockAfter(s, day) {
  let stock = s.onHandEaches;
  for (let d = 1; d <= day; d += 1) {
    stock = Math.max(0, stock - s.dailyUseEaches) + (d === s.restockDay + 1 ? s.restockEaches : 0);
  }
  return stock;
}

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

// claude/work/MC-31/answer_key.txt: fewest empty days ahead, day 0 onwards.
const KEY = {
  gloves: [0, 0, 0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 0, 0, 0],
  iv: Array(16).fill(0),
  masks: [0, 0, 0, 0, 0, 0, 0, 1, 2, 2, 2, 2, 2, 0, 0, 0],
  wound: [0, 0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 0, 0, 0],
};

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
      const got = emptyAhead(scenario, day, linesOf(picture, usable));
      assert.equal(picture.planEmptyAhead, got, where);
      assert.equal(got, fewest, where);
      // An order saves a whole day or there is none.
      if (fewest === nothing && picture.needed) assert.deepEqual([picture.lines, picture.noHelp], [[], true], where);
      assert.equal(picture.totalCents, picture.lines.reduce((sum, row) => sum + row.totalCents, 0), where);
      assert.equal(picture.cases, picture.lines.reduce((sum, row) => sum + row.cases, 0), where);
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
      // The day line covers days 1 to the target with no hole or overlap.
      assert.equal(picture.spans.reduce((next, span) => (assert.equal(span.start, next, where), span.end + 1), 1), scenario.targetDay + 1, where);
    }
  }
});

test("saline: no order ever saves a whole day, so every day says so", async () => {
  const sample = (await samples()).find((row) => row.id === "saline");
  for (let day = 0; day < sample.scenario.restockDay + 1; day += 1) {
    const picture = deskDay({ ...sample, day });
    assert.deepEqual([picture.lines, picture.noHelp], [[], true], `day ${day}`);
  }
});

// The answer key counts a delivery one day sooner than the desk does. Under
// that one difference the walk above gives the key exactly.
test("the answer key matches the walk with a delivery usable one day sooner", async () => {
  for (const sample of await samples()) {
    if (sample.id === "saline") continue;
    const orders = everyOrder(passingOnly(sample));
    assert.deepEqual(
      KEY[sample.id].map((_, day) => Math.min(...orders.map((order) => emptyAhead(sample.scenario, day, order, 1)))),
      KEY[sample.id],
      sample.id,
    );
  }
});

test("day 0 is today's plan, and a later day leaves what it was given alone", async () => {
  for (const sample of await samples()) {
    const plan = buildSupplyPlan({ request: sample.request, scenario: sample.scenario, items: withContracts(sample.items) });
    const before = JSON.stringify(sample);
    const today = deskDay({ ...sample, day: 0 });
    assert.deepEqual(today.lines.map((row) => [row.itemId, row.cases]), plan.lines.map((row) => [row.itemId, row.cases]), sample.id);
    assert.equal(today.totalCents, plan.totalCents, sample.id);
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
  assert.deepEqual(at(13), [14000, "", 0, 9, 0, 27]);
});

test("the timeline's line and the stock figures leave the same days empty, every item and day", async () => {
  const runsToDays = (runs) => runs.flatMap(([first, last]) => Array.from({ length: last - first + 1 }, (_, i) => first + i));
  for (const s of await samples()) {
    for (let day = 0; day <= s.scenario.targetDay; day += 1) {
      const pic = deskDay({ ...s, day });
      const gaps = pic.planSpans.filter((span) => span.kind === "gap").map((span) => [span.start, span.end]);
      assert.deepEqual(runsToDays(gaps), runsToDays(pic.view.plan.out), `${s.id} day ${day}`);
    }
  }
});

test("a supplier is late when waiting for it alone leaves a day without stock", async () => {
  const gloves = (await samples()).find((s) => s.id === "gloves");
  const state = (day, itemId) => deskDay({ ...gloves, day }).suppliers.find((row) => row.itemId === itemId).state;
  assert.equal(state(0, "A-101"), "in-time");
  assert.equal(state(2, "A-101"), "late");
});
