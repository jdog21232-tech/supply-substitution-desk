// Gate unit tests from plan section 3.2.
//
// Expected API (shared/gate.mjs):
//
//   gateItem(request, item) -> {
//     result: "meets_all_listed_specs" | "nonclinical_differences" | "blocked",
//     reasons: [{ field, text }, ...],
//     nonclinical: [string, ...],
//     review: "Send to clinical review." | null
//   }
//
// request: { spec, color, eachesPerBox, boxesPerCase }
//   spec holds the eight clinical fields from shared/spec-fields.mjs.
// item: catalog item with itemId, spec, color, eachesPerBox, boxesPerCase,
//   and the other catalog fields. supplierId may be present.
//
// Rules (section 3.1): compare all eight clinical fields. A different value,
// not_stated, missing, or unknown value blocks. Nonclinical color or
// eachesPerBox differences do not block. Reasons list every block in this
// order: latex, sterility, singleUse, material, grade, powder, size,
// category, pack size. Missing or zero pack size uses "Pack size not stated".
// Every blocked item includes "Send to clinical review."
//
// Default npm test skips these cases while shared/gate.mjs is absent.
// CORE_TESTS_STRICT=1 makes a missing module fail.

import assert from "node:assert/strict";
import test from "node:test";
import { CLINICAL_FIELDS } from "../shared/spec-fields.mjs";
import {
  allReasonText,
  clone,
  itemById,
  loadSampleData,
  reasonField,
  requestFromPreset,
} from "./core-fixtures.mjs";
import { loadPlannedModule } from "./core-load.mjs";

const GATE_EXPORTS = ["gateItem"];

async function gateApi(t) {
  return loadPlannedModule(t, "shared/gate.mjs", GATE_EXPORTS);
}

function changedClinicalValue(field, current) {
  const replacements = {
    category: "not_a_listed_category",
    latex: "contains_latex",
    sterility: "sterile",
    singleUse: "no",
    material: "vinyl",
    grade: "general_purpose",
    powder: "powdered",
    size: "L",
  };
  const next = replacements[field];
  assert.notEqual(next, current, field + " replacement must differ");
  return next;
}

test("gate_meets_all_listed_specs", async (t) => {
  const gate = await gateApi(t);
  if (!gate) return;
  const { scenarios, catalogs } = await loadSampleData();
  const request = requestFromPreset(scenarios.presets.M);
  const result = gate.gateItem(request, itemById(catalogs, "A-101"));
  assert.equal(result.result, "meets_all_listed_specs");
  assert.deepEqual(result.reasons, []);
});

test("gate_nonclinical_differences_listed", async (t) => {
  const gate = await gateApi(t);
  if (!gate) return;
  const { scenarios, catalogs } = await loadSampleData();
  const request = requestFromPreset(scenarios.presets.M);
  const result = gate.gateItem(request, itemById(catalogs, "C-101"));
  assert.equal(result.result, "nonclinical_differences");
  const listed = (result.nonclinical || []).join(" | ");
  assert.match(listed, /color white not blue/);
  assert.match(listed, /box of 200 not 100/);
});

test("gate_blocks_contains_latex_first", async (t) => {
  const gate = await gateApi(t);
  if (!gate) return;
  const { scenarios, catalogs } = await loadSampleData();
  const request = requestFromPreset(scenarios.presets.M);
  const result = gate.gateItem(request, itemById(catalogs, "B-101"));
  assert.equal(result.result, "blocked");
  assert.equal(reasonField(result.reasons[0]), "latex");
  assert.equal(reasonField(result.reasons[1]), "material");
  assert.equal(result.reasons.length, 2);
  assert.equal(result.review, "Send to clinical review.");
});

test("gate_blocks_latex_not_stated", async (t) => {
  const gate = await gateApi(t);
  if (!gate) return;
  const { scenarios, catalogs } = await loadSampleData();
  const request = requestFromPreset(scenarios.presets.M);
  const result = gate.gateItem(request, itemById(catalogs, "A-102"));
  assert.equal(result.result, "blocked");
  assert.match(allReasonText(result), /Latex: not stated/);
  assert.equal(result.review, "Send to clinical review.");
});

test("gate_blocks_powder_not_stated", async (t) => {
  const gate = await gateApi(t);
  if (!gate) return;
  const { scenarios, catalogs } = await loadSampleData();
  const request = requestFromPreset(scenarios.presets.L);
  const result = gate.gateItem(request, itemById(catalogs, "B-201"));
  assert.equal(result.result, "blocked");
  assert.match(allReasonText(result), /Powder: not stated/);
  assert.equal(result.review, "Send to clinical review.");
});

test("gate_blocks_each_field_when_missing", async (t) => {
  const gate = await gateApi(t);
  if (!gate) return;
  const { scenarios, catalogs } = await loadSampleData();
  const request = requestFromPreset(scenarios.presets.M);
  const base = itemById(catalogs, "A-101");
  for (const field of CLINICAL_FIELDS) {
    const item = clone(base);
    delete item.spec[field];
    const result = gate.gateItem(request, item);
    assert.equal(result.result, "blocked", field + " missing");
  }
});

test("gate_blocks_each_field_when_different", async (t) => {
  const gate = await gateApi(t);
  if (!gate) return;
  const { scenarios, catalogs } = await loadSampleData();
  const request = requestFromPreset(scenarios.presets.M);
  const base = itemById(catalogs, "A-101");
  // TODO: section 3.2 does not name the replacement value for each field.
  // category has only one allowed value in section 2.1, so this case uses
  // "not_a_listed_category". Other fields use a different allowed value.
  for (const field of CLINICAL_FIELDS) {
    const item = clone(base);
    item.spec[field] = changedClinicalValue(field, item.spec[field]);
    const result = gate.gateItem(request, item);
    assert.equal(result.result, "blocked", field + " different");
  }
});

test("gate_blocks_unknown_value", async (t) => {
  const gate = await gateApi(t);
  if (!gate) return;
  const { scenarios, catalogs } = await loadSampleData();
  const request = requestFromPreset(scenarios.presets.M);
  const item = itemById(catalogs, "A-101");
  item.spec.latex = "probably fine";
  const result = gate.gateItem(request, item);
  assert.equal(result.result, "blocked");
  // TODO: the table says the unknown value is treated as not stated, but it
  // does not quote the reason string. This test requires a not-stated latex
  // reason, matching "Latex: not stated".
  assert.match(allReasonText(result), /not stated/i);
  assert.equal(reasonField(result.reasons[0]), "latex");
});

test("gate_blocks_missing_pack_size", async (t) => {
  const gate = await gateApi(t);
  if (!gate) return;
  const { scenarios, catalogs } = await loadSampleData();
  const request = requestFromPreset(scenarios.presets.M);
  const item = itemById(catalogs, "A-101");
  item.eachesPerBox = 0;
  const result = gate.gateItem(request, item);
  assert.equal(result.result, "blocked");
  // TODO: the table quotes "Pack size not stated". shared/copy.mjs uses
  // "Pack size not stated." with a final period. This test accepts either.
  assert.match(allReasonText(result), /Pack size not stated/);
});

test("gate_color_not_stated_is_nonclinical", async (t) => {
  const gate = await gateApi(t);
  if (!gate) return;
  const { scenarios, catalogs } = await loadSampleData();
  const request = requestFromPreset(scenarios.presets.M);
  const item = itemById(catalogs, "A-101");
  item.color = "not_stated";
  const result = gate.gateItem(request, item);
  assert.equal(result.result, "nonclinical_differences");
});
