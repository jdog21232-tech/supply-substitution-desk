// Checks for the review fixes that can be tested without a browser:
// request wording per category, escaping, the consent step, the cost
// comparison, and the removed dead code. The page behavior is in
// browser-flow.test.mjs.

import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { meterMarkup, stockMeterMarkup } from "../shared/bars.mjs";
import { planCostDelta } from "../shared/plan-cost.mjs";
import {
  allRequestSpecs,
  buildRequestText,
  requestSpecAllowed,
  requestTextMatches,
} from "../shared/request.mjs";
import { requestValueAllowed, requestValuesFor } from "../shared/spec-fields.mjs";
import { distImport } from "./support/dist.mjs";
const { consentStep, quoteCardModel } = await distImport("desk/consent.js");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const GLOVE = {
  category: "exam_glove",
  latex: "not_made_with_latex",
  sterility: "non_sterile",
  singleUse: "yes",
  material: "nitrile",
  grade: "medical_exam",
  powder: "powder_free",
  size: "M",
};
const SALINE = {
  category: "saline_flush",
  latex: "not_made_with_latex",
  sterility: "sterile",
  singleUse: "yes",
  preservative: "preservative_free",
  size: "10_ml",
};

async function scenarioSpec(id) {
  const scenarios = JSON.parse(await readFile(path.join(ROOT, "data/scenarios.json"), "utf8"));
  return scenarios.examples.find((item) => item.id === id).spec;
}

test("glove request values are scoped to gloves, and each category has its own", () => {
  assert.deepEqual(requestValuesFor("exam_glove", "size"), ["XS", "S", "M", "L", "XL"]);
  assert.deepEqual(requestValuesFor("exam_glove", "material"), ["nitrile", "vinyl", "chloroprene", "latex"]);
  assert.deepEqual(requestValuesFor("iv_start_kit", "size"), ["std"]);
  assert.deepEqual(requestValuesFor("saline_flush", "size"), ["10_ml"]);
  assert.deepEqual(requestValuesFor("surgical_mask", "size"), ["std"]);
  assert.deepEqual(requestValuesFor("wound_dressing", "size"), ["10_cm"]);
  assert.deepEqual(requestValuesFor("wound_dressing", "material"), ["plastic", "foam"]);
  assert.equal(requestValueAllowed("size", "10_ml", "exam_glove"), false);
  assert.equal(requestValueAllowed("size", "10_ml", "saline_flush"), true);
  assert.equal(requestValueAllowed("material", "foam", "exam_glove"), false);
  assert.equal(requestSpecAllowed({ ...GLOVE, size: "10_ml" }), false);
  assert.equal(requestSpecAllowed({ ...GLOVE, material: "foam" }), false);
  assert.equal(requestSpecAllowed({ ...GLOVE, size: "std" }), false);
  assert.equal(requestSpecAllowed(GLOVE), true);
  assert.equal(requestSpecAllowed({ ...GLOVE, category: "unknown_thing" }), false);
  // Request counts by hand:
  // gloves 4 materials x 5 sizes x 2^5 two-way fields = 640
  // IV kits: latex 2 x sterility 2 x single use 2 x contents 1 x size 1 = 8
  // saline: latex 2 x sterility 2 x single use 2 x preservative 2 x size 1 = 16
  // masks: latex 2 x level 3 x fastener 2 x fluid resistant 2 x size 1 = 24
  // dressings: latex 2 x sterility 2 x material 2 x border 2 x size 1 = 16
  assert.equal(allRequestSpecs("exam_glove").length, 640);
  assert.equal(allRequestSpecs("iv_start_kit").length, 8);
  assert.equal(allRequestSpecs("saline_flush").length, 16);
  assert.equal(allRequestSpecs("surgical_mask").length, 24);
  assert.equal(allRequestSpecs("wound_dressing").length, 16);
  assert.equal(allRequestSpecs("unknown_thing").length, 0);
  for (const spec of allRequestSpecs("exam_glove")) {
    assert.ok(["XS", "S", "M", "L", "XL"].includes(spec.size), spec.size);
    assert.ok(["nitrile", "vinyl", "chloroprene", "latex"].includes(spec.material), spec.material);
  }
});

test("request text for every category says what the spec says and stays under 140", async () => {
  // The five sample requests, word for word.
  assert.equal(
    buildRequestText(GLOVE),
    "Exam glove: nitrile, no latex, non-sterile, single use, size M, powder-free, medical exam grade. Specs only, no quantity.",
  );
  assert.equal(
    buildRequestText(await scenarioSpec("saline")),
    "Saline: 10 ml, sterile, no latex, single use, preservative-free. Specs only, no quantity.",
  );
  assert.equal(
    buildRequestText(await scenarioSpec("iv")),
    "IV kit: sterile, no latex, single use, tourniquet dressing gauze, size standard. Specs only, no quantity.",
  );
  assert.equal(
    buildRequestText(await scenarioSpec("masks")),
    "Mask: level 1, ear loops, fluid resistant, no latex, size standard. Specs only, no quantity.",
  );
  assert.equal(
    buildRequestText(await scenarioSpec("wound")),
    "Dressing: foam, 10 cm, sterile, adhesive border, no latex. Specs only, no quantity.",
  );
  // A spec that differs from the sample must read differently. Before the
  // fix the saline text always said sterile, single use, preservative-free.
  assert.equal(
    buildRequestText({ ...SALINE, sterility: "non_sterile", singleUse: "no" }),
    "Saline: 10 ml, non-sterile, no latex, no single use, preservative-free. Specs only, no quantity.",
  );
  assert.notEqual(buildRequestText({ ...SALINE, sterility: "non_sterile" }), buildRequestText(SALINE));
  assert.equal(requestTextMatches(buildRequestText(SALINE), { ...SALINE, sterility: "non_sterile" }), false);
  // Every allowed request of every category has its own text, under the limit.
  for (const category of ["exam_glove", "iv_start_kit", "saline_flush", "surgical_mask", "wound_dressing"]) {
    const specs = allRequestSpecs(category);
    const texts = new Set();
    for (const spec of specs) {
      const text = buildRequestText(spec);
      assert.ok(text.length <= 140, text);
      assert.equal(text.includes("undefined"), false, text);
      texts.add(text);
    }
    assert.equal(texts.size, specs.length, category);
  }
});

test("bar markup escapes catalog text", () => {
  const nasty = 'Glove <b>M</b> & "more"';
  const html = meterMarkup({
    label: nasty,
    value: 5,
    target: 10,
    valueText: nasty,
    ariaLabel: nasty,
    statusText: nasty,
  });
  assert.equal(html.includes("<b>M</b>"), false);
  assert.ok(html.includes("Glove &lt;b&gt;M&lt;/b&gt; &amp; &quot;more&quot;"));
  const stock = stockMeterMarkup({ value: 5, target: 10, valueText: nasty, ariaLabel: nasty, label: nasty });
  assert.equal(stock.includes("<b>M</b>"), false);
  assert.ok(stock.includes("Glove &lt;b&gt;M&lt;/b&gt; &amp; &quot;more&quot;"));
});

test("supplier item cards escape catalog text", async () => {
  const { CatalogPage } = await distImport("supplier-a/site.js");
  const { COPY } = await import("../shared/copy.mjs");
  const html = CatalogPage.cardHtml({
    itemId: "X-<i>1</i>",
    name: "Glove <b>M</b> & more",
    casesAvailable: 2,
    priceCentsPerCase: 9200,
    arrivalDays: 2,
    eachesPerBox: 100,
    boxesPerCase: 10,
    spec: { category: "exam_glove", size: "M", latex: "not_made_with_latex" },
  }, COPY["supplier.common"], 4);
  assert.equal(html.includes("<b>M</b>"), false);
  assert.equal(html.includes("<i>1</i>"), false);
  assert.ok(html.includes("Glove &lt;b&gt;M&lt;/b&gt; &amp; more"));
  assert.ok(html.includes("X-&lt;i&gt;1&lt;/i&gt;"));
  // 9,200 cents / 1,000 gloves = 9.2 cents each.
  assert.ok(html.includes("$92.00</span> per case") && html.includes("$0.0920 each"));
});

test("supplier page mounts the spec table with the cards", async () => {
  const source = await readFile(path.join(ROOT, "sites/supplier/site.js"), "utf8");
  assert.ok(/root\.replaceChildren\(.*cards, tableWrap\);/.test(source));
  assert.equal(source.includes("root.replaceChildren(cards);"), false);
  assert.ok(source.includes('th.scope = "col";'));
});

test("consent step is the supplier's own place, not a shared counter", () => {
  assert.deepEqual(consentStep("a"), { n: 1, total: 3 });
  assert.deepEqual(consentStep("b"), { n: 2, total: 3 });
  assert.deepEqual(consentStep("c"), { n: 3, total: 3 });
  assert.equal(consentStep("z"), null);
  assert.equal(consentStep(undefined), null);
  const text = buildRequestText(GLOVE);
  for (const [supplierId, n] of [["a", 1], ["b", 2], ["c", 3]]) {
    const card = quoteCardModel({ supplierId, host: "example.test", requestText: text, approvedText: text, mode: "ai" });
    assert.deepEqual(card.step, { n, total: 3 });
  }
});

test("cost comparison says more, less, same or nothing", () => {
  const plan = (lines, totalCents) => ({ lines, totalCents });
  // 3 cases at a usual $10.00 = $30.00.
  // Plan $35.00: $5.00 more.
  assert.deepEqual(planCostDelta(plan([{ cases: 3 }], 3500), 1000), {
    cases: 3, totalCents: 3500, usualCents: 3000, deltaCents: 500, direction: "more",
  });
  // Plan $18.00: $12.00 less. The amount shown is 1,200 cents, never -1,200.
  assert.deepEqual(planCostDelta(plan([{ cases: 3 }], 1800), 1000), {
    cases: 3, totalCents: 1800, usualCents: 3000, deltaCents: -1200, direction: "less",
  });
  // Plan $30.00: the same.
  assert.deepEqual(planCostDelta(plan([{ cases: 1 }, { cases: 2 }], 3000), 1000), {
    cases: 3, totalCents: 3000, usualCents: 3000, deltaCents: 0, direction: "same",
  });
  // No lines: nothing to compare.
  assert.deepEqual(planCostDelta(plan([], 0), 1000), {
    cases: 0, totalCents: 0, usualCents: 0, deltaCents: 0, direction: "none",
  });
});

test("dead code named in the review is gone", async () => {
  assert.equal(existsSync(path.join(ROOT, "shared/brand.css")), false);
  assert.equal(existsSync(path.join(ROOT, "shared/hero.js")), false);
  for (const site of ["desk", "supplier-a", "supplier-b", "supplier-c"]) {
    assert.equal(existsSync(path.join(ROOT, "dist", site, "shared/brand.css")), false, site);
    assert.equal(existsSync(path.join(ROOT, "dist", site, "shared/hero.js")), false, site);
  }
  const screens = await readFile(path.join(ROOT, "sites/desk/screens.js"), "utf8");
  for (const gone of [
    "CLINICAL_FIELDS",
    "existingHeading",
    "const reuse",
    "usageValue",
    "inHouseCard",
    "timelineBar(",
    "consentIndex",
    'role="button"',
    "session.store = DeskScreens.session.store",
  ]) {
    assert.equal(screens.includes(gone), false, gone);
  }
  assert.equal(/<div[^>]*\bhidden\b[^>]*>\s*\$\{[^}]*timeline/i.test(screens), false);
  const consent = await readFile(path.join(ROOT, "sites/desk/consent.js"), "utf8");
  assert.equal(consent.includes("supplierLabelFromTitle"), false);
  assert.equal(consent.includes("DeskConsentStep"), false);
  const site = await readFile(path.join(ROOT, "sites/desk/site.js"), "utf8");
  assert.equal(site.includes("DeskConsentStep"), false);
  assert.equal(site.includes("focusConsentCard"), false);
  for (const page of ["sites/desk/index.html", "sites/supplier/index.html"]) {
    const html = await readFile(path.join(ROOT, page), "utf8");
    assert.equal(/\.hero\b|\.iso-|iso-spin/.test(html), false, page);
  }
});
