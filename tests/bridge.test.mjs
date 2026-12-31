// Bridge and supplier home checks for T17 quote_by_spec.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { COPY } from "../shared/copy.mjs";
import { quoteBySpec, quoteInputSchema, requireQuoteArgs } from "../shared/quote.mjs";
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

test("bridge_quote_schema_takes_exactly_eight_fields", () => {
  const schema = quoteInputSchema();
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(schema.required, ["category", "size"]);
  for (const field of ["latex", "sterility", "singleUse", "material", "grade", "powder", "contents", "preservative", "level", "fastener", "fluidResistant", "adhesiveBorder"]) {
    assert.ok(schema.properties[field], field);
  }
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
