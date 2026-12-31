import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  ALLOWED_VALUES,
  CLINICAL_FIELDS,
  SAMPLE_LINE,
  fieldsFor,
  supplierValueAllowed,
} from "../shared/spec-fields.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const EXPECTED_TABLE = `| Size M | Adds | Reaches | Gap | Reaches day 15 |
|---|---|---|---|---|
| No action | 0 | day 4 |  | no |
| Supplier A alone, 5 cases | 5 days | day 9 | none | no |
| Supplier C alone, 3 cases | 6 days | day 10 | none | no |
| A and C together | 11 days | day 15 | none | yes |
| Supplier B, 20 cases | 20 days | day 24 | none | not offered, blocked |
`;

test("spec fields list the eight clinical fields and allowed values", () => {
  assert.deepEqual(CLINICAL_FIELDS, [
    "category",
    "latex",
    "sterility",
    "singleUse",
    "material",
    "grade",
    "powder",
    "size",
  ]);
  assert.deepEqual(ALLOWED_VALUES.size, ["XS", "S", "M", "L", "XL", "std", "10_ml", "10_cm"]);
  assert.equal(supplierValueAllowed("latex", "not_stated"), true);
  assert.equal(supplierValueAllowed("category", "not_stated"), false);
});

test("sample catalogs and scenarios use the fixed sample line and allowed specs", async () => {
  const files = [
    "data/scenarios.json",
    "data/suppliers/a.json",
    "data/suppliers/b.json",
    "data/suppliers/c.json",
  ];
  for (const file of files) {
    const data = JSON.parse(await readFile(path.join(ROOT, file), "utf8"));
    assert.equal(data.sampleLine, SAMPLE_LINE);
  }
  for (const letter of ["a", "b", "c"]) {
    const catalog = JSON.parse(await readFile(path.join(ROOT, "data", "suppliers", `${letter}.json`), "utf8"));
    for (const item of catalog.items) {
      for (const field of fieldsFor(item.spec.category)) {
        assert.equal(supplierValueAllowed(field, item.spec[field]), true, `${item.itemId} ${field}`);
      }
    }
  }
});

test("demo-numbers prints the section 2.6 table", () => {
  const output = execFileSync(process.execPath, [path.join(ROOT, "tools", "demo-numbers.mjs")], {
    cwd: ROOT,
    encoding: "utf8",
  });
  assert.equal(output, EXPECTED_TABLE);
});
