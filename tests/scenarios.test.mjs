import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { quoteBySpec } from "../shared/quote.mjs";
const { QuoteStore } = await distImport("desk/quotes.js");
import { barStatus } from "../shared/bars.mjs";
import { distImport } from "./support/dist.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_PLAN =
  "Hold A-101 x 5 cases at Supplier A and C-101 x 3 cases at Supplier C. This covers through day 15. Total cost $1,030.00.";

async function load() {
  const scenarios = JSON.parse(await readFile(path.join(ROOT, "data", "scenarios.json"), "utf8"));
  const catalogs = {};
  for (const letter of ["a", "b", "c"]) {
    catalogs[letter] = JSON.parse(await readFile(path.join(ROOT, "data", "suppliers", letter + ".json"), "utf8"));
  }
  return { scenarios, catalogs };
}

function requestFrom(scenarios, example) {
  if (example.id === "gloves") {
    const preset = scenarios.presets.M;
    return {
      spec: preset.regularItem.spec,
      color: preset.regularItem.color,
      eachesPerBox: preset.regularItem.eachesPerBox,
      boxesPerCase: preset.regularItem.boxesPerCase,
    };
  }
  return {
    spec: example.spec,
    color: example.color,
    eachesPerBox: example.eachesPerBox,
    boxesPerCase: example.boxesPerCase,
  };
}

function scenarioFrom(scenarios, example) {
  const src = example.id === "gloves" ? scenarios.presets.M : example;
  return {
    onHandEaches: src.onHandEaches,
    dailyUseEaches: src.dailyUseEaches,
    restockDay: src.restockDay,
    safetyMarginDays: src.safetyMarginDays,
    targetDay: src.restockDay + src.safetyMarginDays,
    usualPriceCentsPerCase: src.usualPriceCentsPerCase,
  };
}

async function planFor(exampleId) {
  const { scenarios, catalogs } = await load();
  const example = scenarios.examples.find((item) => item.id === exampleId);
  const request = requestFrom(scenarios, example);
  const scenario = scenarioFrom(scenarios, example);
  const store = new QuoteStore();
  for (const letter of ["a", "b", "c"]) {
    const quote = quoteBySpec(request.spec, catalogs[letter], {
      today: "2026-12-31",
      now: new Date("2026-12-31T12:00:00Z"),
    });
    store.keep(letter, quote, request.spec);
  }
  const decisions = store.decisions({ request, scenario });
  const { planSummary } = await import("../shared/plan.mjs").then(async (plan) => {
    const summary = plan.planSummary
      ? plan.planSummary(decisions.plan, scenario)
      : null;
    return { summary };
  });
  return { decisions, scenario, planSummary };
}

test("default glove scenario plan stays the same", async () => {
  const { scenarios, catalogs } = await load();
  const example = scenarios.examples.find((item) => item.id === "gloves");
  const request = requestFrom(scenarios, example);
  const scenario = scenarioFrom(scenarios, example);
  const store = new QuoteStore();
  for (const letter of ["a", "b", "c"]) {
    store.keep(letter, quoteBySpec(request.spec, catalogs[letter], {
      today: "2026-12-31",
      now: new Date("2026-12-31T12:00:00Z"),
    }), request.spec);
  }
  const { SiteActions } = await distImport("desk/site-actions.js");
  SiteActions.store = store;
  SiteActions.request = request;
  SiteActions.scenario = scenario;
  SiteActions.spec = request.spec;
  assert.equal(SiteActions.readComparison().planSummary, DEFAULT_PLAN);
});

test("each sample scenario produces a plan or the no-plan line", async () => {
  const { SiteActions } = await distImport("desk/site-actions.js");
  const { scenarios, catalogs } = await load();
  const expected = {
    gloves: "plan",
    iv: "plan",
    saline: "none",
    masks: "plan",
    wound: "plan",
  };
  for (const example of scenarios.examples) {
    const request = requestFrom(scenarios, example);
    const scenario = scenarioFrom(scenarios, example);
    const store = new QuoteStore();
    for (const letter of ["a", "b", "c"]) {
      store.keep(letter, quoteBySpec(request.spec, catalogs[letter], {
        today: "2026-12-31",
        now: new Date("2026-12-31T12:00:00Z"),
      }), request.spec);
    }
    SiteActions.store = store;
    SiteActions.request = request;
    SiteActions.scenario = scenario;
    SiteActions.spec = request.spec;
    const summary = SiteActions.readComparison().planSummary;
    if (expected[example.id] === "none") {
      assert.equal(summary, "No plan reaches the target. Items that passed the spec check cannot cover the gap.");
    } else {
      assert.match(summary, /^Hold /);
      assert.equal(summary.includes("No plan reaches the target"), false);
    }
  }
  const masks = scenarios.examples.find((item) => item.id === "masks");
  const maskScenario = scenarioFrom(scenarios, masks);
  assert.equal(barStatus(maskScenario.onHandEaches / maskScenario.dailyUseEaches, maskScenario.targetDay, { daysLeft: true }), "low");
  const iv = scenarios.examples.find((item) => item.id === "iv");
  const ivScenario = scenarioFrom(scenarios, iv);
  assert.equal(barStatus(ivScenario.onHandEaches / ivScenario.dailyUseEaches, ivScenario.targetDay, { daysLeft: true }), "ok");
});
