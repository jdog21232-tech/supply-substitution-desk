import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { CONTRACTS, DISCONTINUED, changeRows, contractFirst, isOnContract, withContracts } from "../shared/contracts.mjs";
import { buildSupplyPlan, rankCatalogItems } from "../shared/plan.mjs";

async function allItems() {
  const items = [];
  for (const letter of ["a", "b", "c"]) {
    const catalog = JSON.parse(await readFile(new URL(`../data/suppliers/${letter}.json`, import.meta.url), "utf8"));
    items.push(...catalog.items.map((item) => ({ ...item, supplierId: letter })));
  }
  return items;
}

const scenarioFor = (onHandEaches) => ({ onHandEaches, dailyUseEaches: 500, restockDay: 10, safetyMarginDays: 3, targetDay: 13 });

test("every contract and replacement points at a listed item, and contract prices are under list", async () => {
  const items = await allItems();
  const byId = new Map(items.map((item) => [item.itemId, item]));
  for (const [itemId, deal] of Object.entries(CONTRACTS)) {
    assert.ok(byId.has(itemId), itemId);
    assert.ok(deal.listPriceCents > byId.get(itemId).priceCentsPerCase, itemId);
  }
  for (const row of DISCONTINUED) {
    assert.equal(byId.has(row.oldItem), false, row.oldItem);
    if (row.newItem) assert.ok(byId.has(row.newItem), row.newItem);
  }
});

test("a contract item that arrives in time ranks over a cheaper one off contract", async () => {
  const items = await allItems();
  const request = { spec: items.find((item) => item.itemId === "A-601").spec };
  const rank = (list, onHand = 2000) => rankCatalogItems({ request, scenario: scenarioFor(onHand), items: list }).ranked.map((row) => row.itemId);
  assert.deepEqual(rank(items), ["A-601", "C-601"]);
  assert.deepEqual(rank(withContracts(items)), ["C-601", "A-601"]);
  // With 3 days on hand C-601 arrives too late, so the contract does not help it.
  assert.deepEqual(rank(withContracts(items), 1500), ["A-601", "C-601"]);
});

test("a contract never gets an item past the spec check", async () => {
  const items = withContracts(await allItems());
  assert.equal(isOnContract("B-101"), true);
  const request = { spec: items.find((item) => item.itemId === "A-101").spec };
  const scenario = { onHandEaches: 4000, dailyUseEaches: 1000, restockDay: 12, safetyMarginDays: 3, targetDay: 15 };
  assert.ok(rankCatalogItems({ request, scenario, items }).blocked.some((row) => row.itemId === "B-101"));
  assert.equal(buildSupplyPlan({ request, scenario, items }).lines.some((line) => line.itemId === "B-101"), false);
});

test("item changes put contract paths first and point to a contract choice when the new item is off contract", async () => {
  const rows = changeRows(await allItems());
  assert.deepEqual(rows.map((row) => row.oldItem), ["H-091", "H-291", "H-591", "H-391", "H-191", "H-491"]);
  assert.deepEqual(rows.map((row) => row.places), [3, 2, 2, 0, 3, 2]);
  const large = rows.find((row) => row.oldItem === "H-191");
  assert.equal(large.onContract, false);
  assert.equal(large.betterItem, "A-201");
  assert.equal(rows.find((row) => row.oldItem === "H-491").next, null);
});

test("contract items come first and keep their order", () => {
  assert.deepEqual(contractFirst([{ itemId: "A-102" }, { itemId: "A-201" }, { itemId: "A-101" }]).map((item) => item.itemId), ["A-201", "A-101", "A-102"]);
});
