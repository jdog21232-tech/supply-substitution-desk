import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { COPY, countEntry } from "../shared/copy.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("singular transfer hour and mile copy is selected when the count is 1", async () => {
  const internal = COPY["desk.internal"];
  assert.equal(internal.transferHourOne.text, "Transfer in 1 hour");
  assert.equal(internal.distanceOne.text, "1 mile");
  assert.equal(countEntry(internal.transferHours, internal.transferHourOne, 1).text, "Transfer in 1 hour");
  assert.equal(countEntry(internal.transferHours, internal.transferHourOne, 6).text, "Transfer in {n} hours");
  assert.equal(countEntry(internal.distance, internal.distanceOne, 1).text, "1 mile");
  assert.equal(countEntry(internal.distance, internal.distanceOne, 8).text, "{n} miles");
  const screens = await readFile(path.join(ROOT, "sites", "desk", "screens.js"), "utf8");
  assert.match(screens, /hours === 1\) return copyText\(copy\.transferHourOne\)/);
  assert.match(screens, /countEntry\(copy\.distance, copy\.distanceOne, site\.distanceMiles\)/);
});
