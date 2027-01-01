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
    itemNumber: preset.regularItem.itemNumber,
    dailyUseEaches: preset.dailyUseEaches,
  };
}

test("glove product detail uses catalog pack size and the listed alternate", async () => {
  const scenarios = JSON.parse(await readFile(path.join(ROOT, "data", "scenarios.json"), "utf8"));
  const detail = productDetail(gloveRequest(scenarios), await catalogs());
  assert.equal(detail.name, "Blue nitrile exam glove, size M");
  assert.equal(detail.itemId, "H-101");
  assert.equal(detail.eachesPerBox, 100);
  assert.equal(detail.boxesPerCase, 10);
  assert.equal(detail.dailyUseEaches, 1000);
  assert.deepEqual(detail.alternates.map((item) => item.itemId), ["A-101", "C-101"]);
  assert.equal(detail.alternates.some((item) => item.itemId === detail.itemId), false);
});

test("each scenario product uses its hospital item number and passing supplier alternates", async () => {
  const scenarios = JSON.parse(await readFile(path.join(ROOT, "data", "scenarios.json"), "utf8"));
  const sampleCatalogs = await catalogs();
  const expected = {
    gloves: { itemNumber: "H-101", alternates: ["A-101", "C-101"] },
    iv: { itemNumber: "H-301", alternates: ["A-301", "C-301"] },
    saline: { itemNumber: "H-401", alternates: ["A-401", "C-401"] },
    masks: { itemNumber: "H-501", alternates: ["A-501", "C-501"] },
    wound: { itemNumber: "H-601", alternates: ["A-601", "C-601"] },
  };
  for (const example of scenarios.examples) {
    const preset = example.id === "gloves" ? scenarios.presets.M : example;
    const request = example.id === "gloves"
      ? gloveRequest(scenarios)
      : {
        spec: example.spec,
        color: example.color,
        eachesPerBox: example.eachesPerBox,
        boxesPerCase: example.boxesPerCase,
        name: example.name,
        itemNumber: example.itemNumber,
        dailyUseEaches: example.dailyUseEaches,
      };
    const detail = productDetail(request, sampleCatalogs);
    assert.equal(detail.itemId, expected[example.id].itemNumber, example.id);
    assert.deepEqual(detail.alternates.map((item) => item.itemId), expected[example.id].alternates, example.id);
    assert.equal(detail.alternates.some((item) => item.itemId === detail.itemId), false);
    assert.equal(detail.name, example.id === "gloves" ? preset.regularItem.name : example.name);
  }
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
