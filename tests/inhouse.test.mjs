import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { coverSupply } from "../shared/coverage.mjs";
import { casesToEaches } from "../shared/units.mjs";
import { inHouseCover, transferArrivalDays } from "../shared/inhouse.mjs";
import { distImport } from "./support/dist.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_PLAN =
  "Hold A-101 x 5 cases at Supplier A and C-101 x 3 cases at Supplier C. This covers through day 15. Total cost $1,030.00.";

async function load() {
  const scenarios = JSON.parse(await readFile(path.join(ROOT, "data", "scenarios.json"), "utf8"));
  const internal = JSON.parse(await readFile(path.join(ROOT, "data", "internal-sites.json"), "utf8"));
  return { scenarios, internal };
}

function gloveScenario(scenarios) {
  const preset = scenarios.presets.M;
  return {
    onHandEaches: preset.onHandEaches,
    dailyUseEaches: preset.dailyUseEaches,
    targetDay: preset.targetDay,
    eachesPerBox: preset.regularItem.eachesPerBox,
    boxesPerCase: preset.regularItem.boxesPerCase,
  };
}

test("internal sites are fictional sample rows for every scenario", async () => {
  const { scenarios, internal } = await load();
  assert.equal(internal.sampleLine.startsWith("Sample data."), true);
  for (const example of scenarios.examples) {
    const sites = internal.scenarios[example.id];
    assert.ok(sites.length >= 3 && sites.length <= 4, example.id);
    for (const site of sites) {
      assert.match(site.nameKey, /^[a-zA-Z]+$/);
      assert.equal(Number.isInteger(site.cases) && site.cases > 0, true);
      assert.equal(Number.isInteger(site.transferHours) && site.transferHours > 0, true);
      assert.equal(Number.isInteger(site.distanceMiles) && site.distanceMiles > 0, true);
    }
  }
});

test("default glove in-house transfer does not cover the target", async () => {
  const { scenarios, internal } = await load();
  const scenario = gloveScenario(scenarios);
  const cover = inHouseCover({
    sites: internal.scenarios.gloves,
    scenario,
  });
  assert.equal(cover.coversTarget, false);
  assert.ok(cover.reachDay < scenario.targetDay);
  const site = internal.scenarios.gloves.find((row) => row.id === cover.siteId);
  const expected = coverSupply({
    onHandEaches: scenario.onHandEaches,
    dailyUseEaches: scenario.dailyUseEaches,
    deliveries: [{
      arrivalDays: transferArrivalDays(site.transferHours),
      eaches: casesToEaches(site.cases, scenario.eachesPerBox, scenario.boxesPerCase),
    }],
  });
  assert.equal(cover.reachDay, Math.floor(expected.reach));
});

test("one non-default scenario is covered by an in-house transfer", async () => {
  const { scenarios, internal } = await load();
  const masks = scenarios.examples.find((item) => item.id === "masks");
  const cover = inHouseCover({
    sites: internal.scenarios.masks,
    scenario: {
      onHandEaches: masks.onHandEaches,
      dailyUseEaches: masks.dailyUseEaches,
      targetDay: masks.restockDay + masks.safetyMarginDays,
      eachesPerBox: masks.eachesPerBox,
      boxesPerCase: masks.boxesPerCase,
    },
  });
  assert.equal(cover.coversTarget, true);
  assert.ok(cover.reachDay >= 15);
});

test("default glove plan summary stays byte-identical", async () => {
  const { quoteBySpec } = await import("../shared/quote.mjs");
  const { QuoteStore } = await distImport("desk/quotes.js");
  const { SiteActions } = await distImport("desk/site-actions.js");
  const scenarios = JSON.parse(await readFile(path.join(ROOT, "data", "scenarios.json"), "utf8"));
  const preset = scenarios.presets.M;
  const request = {
    spec: preset.regularItem.spec,
    color: preset.regularItem.color,
    eachesPerBox: preset.regularItem.eachesPerBox,
    boxesPerCase: preset.regularItem.boxesPerCase,
  };
  const store = new QuoteStore();
  for (const letter of ["a", "b", "c"]) {
    const catalog = JSON.parse(await readFile(path.join(ROOT, "data", "suppliers", letter + ".json"), "utf8"));
    store.keep(letter, quoteBySpec(request.spec, catalog, {
      today: "2026-12-31",
      now: new Date("2026-12-31T12:00:00Z"),
    }), request.spec);
  }
  SiteActions.store = store;
  SiteActions.request = request;
  SiteActions.scenario = {
    onHandEaches: preset.onHandEaches,
    dailyUseEaches: preset.dailyUseEaches,
    restockDay: preset.restockDay,
    safetyMarginDays: preset.safetyMarginDays,
    targetDay: preset.targetDay,
    usualPriceCentsPerCase: preset.usualPriceCentsPerCase,
  };
  SiteActions.spec = request.spec;
  assert.equal(SiteActions.readComparison().planSummary, DEFAULT_PLAN);
});
