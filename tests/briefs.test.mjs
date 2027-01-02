import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { groupBriefs } from "../shared/briefs.mjs";

const base = { daysLeft: 4, status: "critical", rows: [{ blocked: true, arrivalDays: 9 }, { blocked: false, arrivalDays: 2 }, { blocked: false, arrivalDays: 6 }], answered: false, hasPlan: true, shortDays: 0, changes: [] };
const flags = (group) => group.flags.map((flag) => [flag.level, flag.key, flag.n]);

test("critical stock is red, blocked and late items are yellow", () => {
  assert.deepEqual(flags(groupBriefs(base).item), [["critical", "stock", 4], ["low", "blocked", 1], ["low", "late", 1]]);
  assert.deepEqual(flags(groupBriefs({ ...base, status: "ok", rows: [] }).item), []);
});

test("a plan with no supplier answer is on hold, a short plan is red", () => {
  assert.deepEqual([flags(groupBriefs(base).plan), groupBriefs(base).plan.next], [[["low", "held", 1]], "ask"]);
  const answered = groupBriefs({ ...base, answered: true, shortDays: 3, unanswered: 1 }).plan;
  assert.deepEqual([flags(answered), answered.next], [[["critical", "short", 3], ["low", "unanswered", 1]], "reviewPlan"]);
});

test("a discontinued item with no replacement comes first", () => {
  const changes = [{ oldItem: "H-1", next: "A-1", places: 2 }, { oldItem: "H-2", next: null, places: 1 }, { oldItem: "H-3", next: "A-3", places: 0 }];
  const brief = groupBriefs({ ...base, changes }).changes;
  assert.deepEqual([flags(brief), brief.next, brief.item], [[["critical", "noReplacement", 1], ["low", "cleanup", 1]], "choose", "H-2"]);
  assert.equal(groupBriefs({ ...base, changes: [changes[2]] }).changes.next, "none");
});

test("stock bars on cards use the three status colors, never plain ink", () => {
  // The desk lists supplier items without a bar, so only their own sites have one.
  for (const site of ["supplier"]) {
    const html = readFileSync(new URL(`../sites/${site}/index.html`, import.meta.url), "utf8");
    assert.match(html, /\.mini-bar span\.bar-low \{ background: var\(--st-low\)/);
    assert.match(html, /\.mini-bar span\.bar-critical \{ background: var\(--st-bad\)/);
    assert.doesNotMatch(html, /\.mini-bar span[^}]*var\(--(jg-)?ink\)/);
  }
});

test("the next step for an item with no replacement goes to that row", () => {
  const change = { oldItem: "H-2", next: null, places: 1 };
  assert.match(groupBriefs({ ...base, changes: [change] }).changes.to, /tr\[data-level="critical"\]/);
});
