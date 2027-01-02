// Request, consent and raw-quote checks for T18.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { COPY } from "../shared/copy.mjs";
import { requireQuoteArgs } from "../shared/quote.mjs";
import {
  allRequestSpecs,
  buildQuoteArgs,
  buildRequestText,
  requestTextMatches,
} from "../shared/request.mjs";
const { quoteCardModel } = await distImport("desk/consent.js");
const { askSupplier, codeBuiltArgs, wrapRegistry } = await distImport("desk/registry.js");
const { QuoteStore, quoteShapeOk } = await distImport("desk/quotes.js");
import {
  loadSampleData,
  requestFromPreset,
  scenarioFromPreset,
} from "./core-fixtures.mjs";
import { distImport } from "./support/dist.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const SIZE_M = {
  category: "exam_glove",
  latex: "not_made_with_latex",
  sterility: "non_sterile",
  singleUse: "yes",
  material: "nitrile",
  grade: "medical_exam",
  powder: "powder_free",
  size: "M",
};

const DEMO_REQUEST =
  "Exam glove: nitrile, no latex, non-sterile, single use, size M, powder-free, medical exam grade. Specs only, no quantity.";

function copyText(entry) {
  return entry.text;
}

async function sampleQuote(supplierId, args) {
  const catalog = JSON.parse(await readFile(path.join(ROOT, "data", "suppliers", supplierId + ".json"), "utf8"));
  const { quoteBySpec } = await import("../shared/quote.mjs");
  return quoteBySpec(args, catalog, { today: "2026-12-30", now: new Date("2026-12-30T12:00:00Z") });
}

test("request_text_exact", () => {
  const text = buildRequestText(SIZE_M);
  assert.equal(text, DEMO_REQUEST);
  assert.equal(text.length, 121);
  assert.equal(copyText(COPY["desk.consent"].requestText), DEMO_REQUEST);
});

test("request_text_under_140", () => {
  // Glove requests: 4 materials x 5 glove sizes x 2 x 2 x 2 x 2 x 2
  // (latex, sterility, single use, grade, powder) = 640. Sizes that belong
  // to other categories (std, 10 ml, 10 cm) are not glove requests.
  const specs = allRequestSpecs();
  assert.equal(specs.length, 640);
  let longest = 0;
  for (const spec of specs) {
    const text = buildRequestText(spec);
    longest = Math.max(longest, text.length);
    assert.ok(text.length <= 140, text);
  }
  // The longest glove request uses the longest word of each field.
  const longestText = "Exam glove: chloroprene, contains latex, non-sterile, no single use, size XS, powder-free, medical exam grade. Specs only, no quantity.";
  assert.equal(longestText.length, 135);
  assert.equal(longest, 135);
});

test("request_has_no_private_numbers", () => {
  const text = buildRequestText(SIZE_M);
  const args = buildQuoteArgs(SIZE_M);
  const blob = text + JSON.stringify(args);
  for (const secret of ["4321", "987", "76.54", "4000", "1000", "8400"]) {
    assert.equal(blob.includes(secret), false, secret);
  }
  assert.deepEqual(Object.keys(args).sort(), Object.keys(SIZE_M).sort());
});

test("bridge_rejects_extra_field", () => {
  assert.throws(
    () => requireQuoteArgs({ ...SIZE_M, usage: 1000 }),
    /Unexpected arguments\.usage/,
  );
});

test("bridge_arguments_come_from_code", async () => {
  const store = new QuoteStore();
  let received = null;
  const result = await askSupplier({
    supplierId: "a",
    host: "sample-supplier-a.onrender.com",
    spec: SIZE_M,
    proposed: { request: DEMO_REQUEST, size: "L" },
    mode: "ai",
    store,
    show: async (card) => {
      assert.equal(card.requestText, DEMO_REQUEST);
      return "allow";
    },
    callQuote: async (_id, args) => {
      received = args;
      return sampleQuote("a", args);
    },
  });
  assert.equal(result.contacted, true);
  assert.deepEqual(received, SIZE_M);
  assert.equal(received.size, "M");
  assert.equal(codeBuiltArgs(SIZE_M).size, "M");
});

test("raw_quote_kept_not_retold", async () => {
  const { scenarios } = await loadSampleData();
  const store = new QuoteStore();
  const raw = await sampleQuote("a", SIZE_M);
  store.keep("a", raw, SIZE_M);
  const aiRetelling = { casesAvailable: 50, text: "Supplier A has 50 cases" };
  const decisions = store.decisions({
    request: requestFromPreset(scenarios.presets.M),
    scenario: scenarioFromPreset(scenarios.presets.M),
  });
  const kept = store.rawQuote("a").items.find((item) => item.itemId === "A-101");
  assert.equal(kept.casesAvailable, 5);
  assert.notEqual(kept.casesAvailable, aiRetelling.casesAvailable);
  const ranked = decisions.ranked.ranked.find((item) => item.itemId === "A-101");
  assert.ok(ranked);
  assert.equal(store.rawQuote("a").items.find((item) => item.itemId === "A-101").casesAvailable, 5);
});

test("consent_mismatch_never_contacts", async () => {
  const store = new QuoteStore();
  let contacted = false;
  const changed = DEMO_REQUEST.replace("size M", "size L");
  const card = quoteCardModel({
    supplierId: "a",
    host: "sample-supplier-a.onrender.com",
    requestText: changed,
    approvedText: DEMO_REQUEST,
    mode: "ai",
  });
  assert.equal(card.kind, "held-back");
  assert.equal(card.title, copyText(COPY["desk.consent"].heldBackTitle));
  assert.deepEqual(card.buttons.map((button) => button.id), ["decline"]);
  const result = await askSupplier({
    supplierId: "a",
    host: "sample-supplier-a.onrender.com",
    spec: SIZE_M,
    proposed: changed,
    mode: "ai",
    store,
    show: async (shown) => {
      assert.deepEqual(shown.buttons.map((button) => button.id), ["decline"]);
      return "allow";
    },
    callQuote: async () => {
      contacted = true;
      return sampleQuote("a", SIZE_M);
    },
  });
  assert.equal(result.decision, "decline");
  assert.equal(result.contacted, false);
  assert.equal(contacted, false);
  assert.equal(requestTextMatches(changed, SIZE_M), false);
});

test("consent_asked_every_time", async () => {
  const cards = [];
  const show = async (card) => {
    cards.push(card);
    assert.equal(card.buttons.some((button) => /always/i.test(button.label) || button.id === "always"), false);
    return "allow";
  };
  const store = new QuoteStore();
  for (let i = 0; i < 2; i += 1) {
    await askSupplier({
      supplierId: "a",
      host: "sample-supplier-a.onrender.com",
      spec: SIZE_M,
      proposed: DEMO_REQUEST,
      mode: "ai",
      store,
      show,
      callQuote: async (_id, args) => sampleQuote("a", args),
    });
  }
  assert.equal(cards.length, 2);
  assert.equal(cards[0].buttons.some((button) => button.id === "always"), false);
});

test("consent_same_card_both_modes", () => {
  const ai = quoteCardModel({
    supplierId: "a",
    host: "sample-supplier-a.onrender.com",
    requestText: DEMO_REQUEST,
    approvedText: DEMO_REQUEST,
    mode: "ai",
  });
  const nokey = quoteCardModel({
    supplierId: "a",
    host: "sample-supplier-a.onrender.com",
    requestText: DEMO_REQUEST,
    approvedText: DEMO_REQUEST,
    mode: "nokey",
  });
  assert.equal(ai.title, nokey.title);
  assert.equal(ai.host, nokey.host);
  assert.equal(ai.requestText, nokey.requestText);
  assert.deepEqual(ai.buttons, nokey.buttons);
  assert.equal(ai.title, "Contact Supplier A on your behalf?");
  assert.deepEqual(ai.buttons.map((button) => button.label), ["Allow", "Skip"]);
});

test("consent_decline_shows_not_asked", async () => {
  const { scenarios } = await loadSampleData();
  const store = new QuoteStore();
  for (const supplierId of ["a", "b"]) {
    await askSupplier({
      supplierId,
      host: "sample-supplier-" + supplierId + ".onrender.com",
      spec: SIZE_M,
      proposed: DEMO_REQUEST,
      mode: "nokey",
      store,
      show: async () => "allow",
      callQuote: async (_id, args) => sampleQuote(supplierId, args),
    });
  }
  await askSupplier({
    supplierId: "c",
    host: "sample-supplier-c.onrender.com",
    spec: SIZE_M,
    proposed: DEMO_REQUEST,
    mode: "nokey",
    store,
    show: async () => "decline",
    callQuote: async () => {
      throw new Error("Supplier C must not be contacted");
    },
  });
  const decisions = store.decisions({
    request: requestFromPreset(scenarios.presets.M),
    scenario: scenarioFromPreset(scenarios.presets.M),
  });
  assert.equal(decisions.suppliers.c.message, copyText(COPY["desk.consent"].declined));
  assert.equal(store.rawQuote("c"), null);
  assert.ok(decisions.plan.lines.length > 0);
  assert.equal(decisions.plan.lines.some((line) => line.supplierId === "c"), false);
});

test("quote_bad_shape_refused", async () => {
  const { scenarios } = await loadSampleData();
  const store = new QuoteStore();
  const raw = await sampleQuote("a", SIZE_M);
  const broken = structuredClone(raw);
  delete broken.items[0].casesAvailable;
  assert.equal(quoteShapeOk(broken), false);
  store.keep("a", broken, SIZE_M);
  assert.equal(store.supplierState("a").message, copyText(COPY["desk.results"].badQuote));
  const decisions = store.decisions({
    request: requestFromPreset(scenarios.presets.M),
    scenario: scenarioFromPreset(scenarios.presets.M),
  });
  assert.equal(decisions.ranked.ranked.some((item) => item.itemId === "A-101"), false);
  assert.equal(store.usableItems().length, 0);
});

test("assistant_state_hides_private_numbers", async () => {
  const { SiteActions } = await distImport("desk/site-actions.js");
  const store = new QuoteStore();
  store.keep("a", await sampleQuote("a", SIZE_M), SIZE_M);
  SiteActions.store = store;
  SiteActions.spec = { ...SIZE_M };
  const state = SiteActions.readDeskState();
  const comparison = SiteActions.readComparison();
  const blob = JSON.stringify(state) + JSON.stringify(comparison);
  for (const secret of ["4000", "1000", "8400", "onHand", "dailyUse", "daysLeft", "usualPrice", "4 days"]) {
    assert.equal(blob.includes(secret), false, secret);
  }
});

async function demoComparison() {
  const { SiteActions } = await distImport("desk/site-actions.js");
  const store = new QuoteStore();
  store.keep("a", await sampleQuote("a", SIZE_M), SIZE_M);
  store.keep("c", await sampleQuote("c", SIZE_M), SIZE_M);
  SiteActions.store = store;
  SiteActions.spec = { ...SIZE_M };
  SiteActions.scenario = {
    onHandEaches: 4000,
    dailyUseEaches: 1000,
    restockDay: 12,
    safetyMarginDays: 3,
    targetDay: 15,
    usualPriceCentsPerCase: 8400,
  };
  return SiteActions.readComparison();
}

test("planSummary matches the section 2.6 demo plan numbers", async () => {
  const comparison = await demoComparison();
  assert.equal(
    comparison.planSummary,
    "Hold A-101 x 5 cases at Supplier A and C-101 x 3 cases at Supplier C. This covers through day 15. Total cost $1,030.00.",
  );
  assert.equal(comparison.plan.lines[0].itemId, "A-101");
  assert.equal(comparison.plan.lines[0].cases, 5);
  assert.equal(comparison.plan.lines[1].itemId, "C-101");
  assert.equal(comparison.plan.lines[1].cases, 3);
  assert.equal(comparison.plan.reach, 15);
  assert.equal(comparison.plan.totalCents, 103000);
});

test("planSummary is derived from the plan object", async () => {
  const { buildPlanSummary } = await distImport("desk/site-actions.js");
  const first = buildPlanSummary({
    lines: [
      { itemId: "A-101", supplierId: "a", cases: 5 },
      { itemId: "C-101", supplierId: "c", cases: 3 },
    ],
    totalCents: 103000,
    reach: 15,
    gap: 0,
    message: null,
  });
  const changed = buildPlanSummary({
    lines: [{ itemId: "A-101", supplierId: "a", cases: 4 }],
    totalCents: 36800,
    reach: 12,
    gap: 0,
    message: null,
  });
  assert.equal(
    first,
    "Hold A-101 x 5 cases at Supplier A and C-101 x 3 cases at Supplier C. This covers through day 15. Total cost $1,030.00.",
  );
  assert.equal(changed, "Hold A-101 x 4 cases at Supplier A. This covers through day 12. Total cost $368.00.");
  assert.notEqual(first, changed);
  assert.equal(
    buildPlanSummary({ lines: [], totalCents: 0, reach: 4, gap: 11, message: "Short of the target by 11 days" }),
    "No plan reaches the target. Items that passed the spec check cannot cover the gap.",
  );
});

test("planSummary contains no private desk numbers", async () => {
  const comparison = await demoComparison();
  const text = comparison.planSummary;
  for (const secret of ["4000", "1000", "8400", "on hand", "On hand", "daily use", "days left", "usual price", "Usual price"]) {
    assert.equal(text.includes(secret), false, secret);
  }
});

test("supplier network asks for request, not requestText", async () => {
  const network = JSON.parse(await readFile(path.join(ROOT, "dist", "supplier-a", "supplier_a.network.json"), "utf8"));
  const front = network.tools.find((tool) => tool.name === "supplier_a_assistant");
  const request = front.function.parameters.properties.request;
  assert.equal(front.function.parameters.required.includes("request"), true);
  assert.equal(Object.hasOwn(front.function.parameters.properties, "requestText"), false);
  assert.match(request.description, /argument name is request, not requestText/);
  assert.match(request.description, /plain string/);
  assert.match(front.instructions, /argument name is request, not requestText/);
  assert.match(front.function.description, /argument name is request, not requestText/);
  const { argsToText } = await import("../vendor/agentify-website/runtime/runner.js");
  const plain = "Exam glove: nitrile, no latex, non-sterile, single use, size M, powder-free, medical exam grade. Specs only, no quantity.";
  assert.equal(argsToText({ request: plain }), plain);
  assert.notEqual(argsToText({ requestText: plain }), plain);
});

test("privacy_log_matches_calls", async () => {
  const store = new QuoteStore();
  await askSupplier({
    supplierId: "a",
    host: "sample-supplier-a.onrender.com",
    spec: SIZE_M,
    proposed: DEMO_REQUEST,
    mode: "nokey",
    store,
    show: async () => "allow",
    callQuote: async (_id, args) => sampleQuote("a", args),
  });
  await askSupplier({
    supplierId: "c",
    host: "sample-supplier-c.onrender.com",
    spec: SIZE_M,
    proposed: DEMO_REQUEST,
    mode: "nokey",
    store,
    show: async () => "decline",
    callQuote: async () => {
      throw new Error("declined supplier must not be contacted");
    },
  });
  const rows = store.privacyRows();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].supplierId, "a");
  assert.equal(rows[0].received, copyText(COPY["desk.privacy"].specsOnly));
  assert.equal(store.supplierState("c").status, "declined");
  assert.equal(rows.some((row) => row.supplierId === "c"), false);
});

test("registry_wrapper_replaces_quote_arguments", async () => {
  const store = new QuoteStore();
  const registry = {
    entries: new Map(),
    register(scope, definition, execute = definition.execute) {
      const ref = scope.base + "#" + definition.name;
      this.entries.set(ref, { ...definition, execute, base: scope.base });
      return ref;
    },
  };
  wrapRegistry(registry, {
    getSpec: () => SIZE_M,
    store,
  });
  let received = null;
  registry.register({ base: "https://sample-supplier-a.onrender.com/" }, {
    name: "quote_by_spec",
    execute: async (args) => {
      received = args;
      return sampleQuote("a", args);
    },
  });
  const entry = [...registry.entries.values()][0];
  const answer = await entry.execute({ ...SIZE_M, size: "L", usage: 1000 });
  assert.deepEqual(received, SIZE_M);
  assert.equal(answer.items.find((item) => item.itemId === "A-101").casesAvailable, 5);
  assert.equal(store.rawQuote("a").items.find((item) => item.itemId === "A-101").casesAvailable, 5);
});

test("build_supplier_request ignores a stray requestText and returns the code-built text", async () => {
  const { SiteActions } = await distImport("desk/site-actions.js");
  const { validateData } = await import("../vendor/agentify-website/runtime/actions.js");
  SiteActions.spec = { ...SIZE_M };
  const action = SiteActions.buildSupplierRequestAction();
  const stray = {
    requestText: "Please quote exam gloves and include a quantity.",
  };
  validateData(action.inputSchema, stray);
  const built = action.execute(stray);
  assert.equal(built.requestText, DEMO_REQUEST);
  assert.equal(built.requestText, buildRequestText(SIZE_M));
  assert.notEqual(built.requestText, stray.requestText);
  assert.deepEqual(built.spec, SIZE_M);
});

test("consent mismatch holds back a 93 percent similar requestText object", async () => {
  const store = new QuoteStore();
  let contacted = false;
  const wrapped = JSON.stringify({ requestText: DEMO_REQUEST });
  const card = quoteCardModel({
    supplierId: "a",
    host: "sample-supplier-a.onrender.com",
    requestText: wrapped,
    approvedText: DEMO_REQUEST,
    mode: "ai",
  });
  assert.equal(requestTextMatches(wrapped, SIZE_M), false);
  assert.equal(card.kind, "held-back");
  assert.deepEqual(card.buttons.map((button) => button.id), ["decline"]);
  const result = await askSupplier({
    supplierId: "a",
    host: "sample-supplier-a.onrender.com",
    spec: SIZE_M,
    proposed: wrapped,
    mode: "ai",
    store,
    show: async (shown) => {
      assert.equal(shown.kind, "held-back");
      return "allow";
    },
    callQuote: async () => {
      contacted = true;
      return sampleQuote("a", SIZE_M);
    },
  });
  assert.equal(result.decision, "decline");
  assert.equal(result.contacted, false);
  assert.equal(contacted, false);
});
