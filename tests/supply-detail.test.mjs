import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { productDetail, supplierRows } from "../shared/supply-detail.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function catalogs() {
  const out = {};
  for (const letter of ["a", "b", "c"]) {
    out[letter] = JSON.parse(await readFile(path.join(ROOT, "data", "suppliers", letter + ".json"), "utf8"));
  }
  return out;
}

function gloveRequest(scenarios) {
  const preset = scenarios.presets.M;
  return {
    spec: preset.regularItem.spec,
    color: preset.regularItem.color,
    eachesPerBox: preset.regularItem.eachesPerBox,
    boxesPerCase: preset.regularItem.boxesPerCase,
    name: preset.regularItem.name,
    dailyUseEaches: preset.dailyUseEaches,
  };
}

test("glove product detail uses catalog pack size and the listed alternate", async () => {
  const scenarios = JSON.parse(await readFile(path.join(ROOT, "data", "scenarios.json"), "utf8"));
  const detail = productDetail(gloveRequest(scenarios), await catalogs());
  assert.equal(detail.name, "Blue nitrile exam glove, size M");
  assert.equal(detail.itemId, "A-101");
  assert.equal(detail.eachesPerBox, 100);
  assert.equal(detail.boxesPerCase, 10);
  assert.equal(detail.dailyUseEaches, 1000);
  assert.equal(detail.alternateId, "A-101");
  assert.equal(detail.alternateName, "Blue nitrile exam glove, size M");
});

test("glove supplier rows keep catalog stock, arrival, and price", async () => {
  const scenarios = JSON.parse(await readFile(path.join(ROOT, "data", "scenarios.json"), "utf8"));
  const rows = supplierRows(gloveRequest(scenarios), await catalogs());
  const byId = Object.fromEntries(rows.map((row) => [row.itemId, row]));
  assert.equal(byId["A-101"].casesAvailable, 5);
  assert.equal(byId["A-101"].arrivalDays, 2);
  assert.equal(byId["A-101"].priceCentsPerCase, 9200);
  assert.equal(byId["A-101"].blocked, false);
  assert.equal(byId["C-101"].casesAvailable, 3);
  assert.equal(byId["C-101"].priceCentsPerCase, 19000);
  assert.equal(byId["B-101"].blocked, true);
  assert.match(byId["B-101"].blockReason, /contains latex/);
  assert.equal(byId["A-102"].blocked, true);
  assert.match(byId["A-102"].blockReason, /not stated/);
  assert.equal(rows.some((row) => row.itemId === "A-201"), false);
});
