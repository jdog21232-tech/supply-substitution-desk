// Bridge and supplier home checks for T17 quote_by_spec.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { COPY } from "../shared/copy.mjs";
import {
  quoteBySpec,
  quoteFieldsByCategoryText,
  quoteInputSchema,
  quoteRequiredFields,
  requireQuoteArgs,
} from "../shared/quote.mjs";
import { allRequestSpecs, buildQuoteArgs } from "../shared/request.mjs";
import { ALLOWED_VALUES, CATEGORY_FIELDS } from "../shared/spec-fields.mjs";
import { formatCostPerEach, casesToEaches } from "../shared/units.mjs";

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

async function readJson(relative) {
  return JSON.parse(await readFile(path.join(ROOT, relative), "utf8"));
}

test("bridge_quote_schema_lists_every_spec_field_and_requires_the_shared_ones", () => {
  const schema = quoteInputSchema();
  assert.equal(schema.additionalProperties, false);
  // The schema covers all 14 spec fields across the five categories.
  assert.deepEqual(Object.keys(schema.properties), [
    "category", "latex", "sterility", "singleUse", "material", "grade", "powder", "size",
    "contents", "preservative", "level", "fastener", "fluidResistant", "adhesiveBorder",
  ]);
  // Only the fields every category has are required by the schema, because
  // the site runtime supports one flat required list. The handler then
  // requires the full field list of the category that was sent.
  assert.deepEqual(schema.required, ["category", "latex", "size"]);
  assert.deepEqual(quoteRequiredFields(), ["category", "latex", "size"]);
  for (const field of Object.keys(schema.properties)) {
    assert.deepEqual(schema.properties[field].enum, ALLOWED_VALUES[field], field);
  }
  // The description lists each category's own fields, in the order
  // shared/spec-fields.mjs gives them.
  assert.equal(
    quoteFieldsByCategoryText(),
    "exam_glove: category, latex, sterility, singleUse, material, grade, powder, size. "
      + "iv_start_kit: category, sterility, latex, singleUse, contents, size. "
      + "saline_flush: category, size, sterility, latex, singleUse, preservative. "
      + "surgical_mask: category, level, fastener, fluidResistant, latex, size. "
      + "wound_dressing: category, material, size, sterility, adhesiveBorder, latex.",
  );
  assert.ok(schema.description.includes(quoteFieldsByCategoryText()));
});

test("bridge_quote_schema_is_accepted_by_the_site_runtime_and_fits_every_request", async () => {
  // The runtime throws at registration on a schema keyword it does not
  // support, which takes the quote action away. Check the real checker.
  const runtime = await import("../vendor/agentify-website/runtime/actions.js");
  const schema = quoteInputSchema();
  assert.doesNotThrow(() => runtime.checkSchema(schema));
  const counts = {};
  for (const category of Object.keys(CATEGORY_FIELDS)) {
    const specs = allRequestSpecs(category);
    counts[category] = specs.length;
    for (const spec of specs) {
      const args = buildQuoteArgs(spec);
      assert.doesNotThrow(() => runtime.validateData(schema, args), JSON.stringify(args));
      assert.deepEqual(requireQuoteArgs(args), args);
    }
  }
  assert.deepEqual(counts, { exam_glove: 640, iv_start_kit: 8, saline_flush: 16, surgical_mask: 24, wound_dressing: 16 });
});

test("bridge_quote_rejects_a_partial_or_mixed_category_request", async () => {
  const runtime = await import("../vendor/agentify-website/runtime/actions.js");
  const schema = quoteInputSchema();
  // A glove request with only the three shared fields passes the flat schema
  // and is then refused by the handler, naming the first missing field.
  const partial = { category: "exam_glove", latex: "not_made_with_latex", size: "M" };
  assert.doesNotThrow(() => runtime.validateData(schema, partial));
  assert.throws(() => requireQuoteArgs(partial), { message: "Missing arguments.sterility." });
  // The schema itself refuses a request without a shared field.
  assert.throws(() => runtime.validateData(schema, { category: "exam_glove", size: "M" }), { message: "Missing arguments.latex." });
  // The schema refuses a value that is not in the field's list.
  assert.throws(() => runtime.validateData(schema, { ...SIZE_M, size: "XXL" }), { message: "Invalid arguments.size." });
  // A field from another category is refused.
  assert.throws(() => requireQuoteArgs({ ...SIZE_M, preservative: "preservative_free" }), { message: "Unexpected arguments.preservative." });
  // A value from another category is refused.
  assert.throws(() => requireQuoteArgs({ ...SIZE_M, size: "10_ml" }), /size/);
  assert.throws(() => requireQuoteArgs({ ...SIZE_M, material: "foam" }), /material/);
});

test("bridge_rejects_extra_field", () => {
  assert.throws(
    () => requireQuoteArgs({ ...SIZE_M, usage: 1000 }),
    (error) => {
      assert.equal(error.message, "Unexpected arguments.usage.");
      return true;
    },
  );
});

test("bridge_quote_returns_category_and_size_including_non_matching", async () => {
  const catalog = await readJson("data/suppliers/a.json");
  const answer = quoteBySpec(SIZE_M, catalog, {
    today: "2026-12-30",
    now: new Date("2026-12-30T12:00:00.000Z"),
  });
  assert.equal(answer.supplierId, "a");
  assert.equal(answer.quotedAt, "2026-12-30T12:00:00.000Z");
  assert.deepEqual(answer.items.map((item) => item.itemId), ["A-101", "A-102"]);
  const blocked = answer.items.find((item) => item.itemId === "A-102");
  assert.equal(blocked.spec.latex, "not_stated");
  assert.equal(blocked.arrivalDays, 2);
  assert.equal(blocked.arrivalDate, "2027-01-01");
  assert.equal(Object.hasOwn(answer, "stub"), false);
});

test("bridge_quote_size_l_omits_other_sizes", async () => {
  const catalog = await readJson("data/suppliers/b.json");
  const answer = quoteBySpec({ ...SIZE_M, size: "L" }, catalog, {
    today: "2026-12-30",
    now: new Date("2026-12-30T12:00:00.000Z"),
  });
  assert.deepEqual(answer.items.map((item) => item.itemId), ["B-201"]);
});

test("supplier_home_pages_show_catalog_copy_and_cost_per_each", async () => {
  const html = await readFile(path.join(ROOT, "sites", "supplier", "index.html"), "utf8");
  const site = await readFile(path.join(ROOT, "sites", "supplier", "site.js"), "utf8");
  const bridge = await readFile(path.join(ROOT, "sites", "supplier", "bridge", "bridge-actions.js"), "utf8");
  assert.match(html, /%%SAMPLE_LINE%%/);
  assert.match(html, /catalog-root/);
  assert.match(site, /formatCostPerEach/);
  assert.match(site, /COPY\["supplier.common"\]/);
  assert.match(bridge, /quote_by_spec/);
  assert.match(bridge, /callerOrigins: BridgeActions.EVERY_SITE/);
  assert.equal(bridge.includes("hold_item"), false);
  assert.equal(COPY["supplier.a"].sampleLine.text.includes("Sample data."), true);
  for (const [letter, itemId, price, box, boxes, expected] of [
    ["a", "A-101", 9200, 100, 10, "$0.0920"],
    ["b", "B-101", 5800, 100, 10, "$0.0580"],
    ["c", "C-101", 19000, 200, 10, "$0.0950"],
  ]) {
    const catalog = await readJson(path.join("data", "suppliers", letter + ".json"));
    assert.equal(catalog.items.some((item) => item.itemId === itemId), true);
    assert.equal(formatCostPerEach(price, casesToEaches(1, box, boxes)), expected);
  }
});
