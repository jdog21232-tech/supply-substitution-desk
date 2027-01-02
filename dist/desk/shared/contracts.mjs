;(globalThis.deskBuilds ??= new Map()).set("shared/contracts.mjs", "a69bef946a27");
// Sample contracts and sample discontinued items. Every value is made up.
// Pure module: no page or network access.

import { gateItem } from "./gate.mjs?v=a69bef946a27";

/** Listed items on a sample contract. The catalog price is the contract price. */
export const CONTRACTS = Object.freeze({
  "A-101": { number: "SC-1001", listPriceCents: 10400 },
  "A-201": { number: "SC-1001", listPriceCents: 9900 },
  "A-301": { number: "SC-1002", listPriceCents: 13600 },
  "A-401": { number: "SC-1002", listPriceCents: 4600 },
  "A-501": { number: "SC-1003", listPriceCents: 3500 },
  "B-101": { number: "SC-2001", listPriceCents: 6600 },
  "B-301": { number: "SC-2001", listPriceCents: 10200 },
  "C-601": { number: "SC-3001", listPriceCents: 9800 },
});

/**
 * Old items and where each one still shows up. usageEaches covers the last
 * 30 days, openPos counts open purchase orders, parPlaces counts par locations.
 */
export const DISCONTINUED = Object.freeze([
  { oldItem: "H-091", kind: "gloves", reason: "pack", newItem: "A-101", usageEaches: 2400, openPos: 2, parPlaces: 3 },
  { oldItem: "H-191", kind: "glovesL", reason: "maker", newItem: "C-201", usageEaches: 900, openPos: 1, parPlaces: 2 },
  { oldItem: "H-291", kind: "iv", reason: "contract", newItem: "A-301", usageEaches: 0, openPos: 1, parPlaces: 1 },
  { oldItem: "H-391", kind: "saline", reason: "maker", newItem: "A-401", usageEaches: 0, openPos: 0, parPlaces: 0 },
  { oldItem: "H-491", kind: "masks", reason: "maker", newItem: "", usageEaches: 600, openPos: 0, parPlaces: 2 },
  { oldItem: "H-591", kind: "wound", reason: "contract", newItem: "C-601", usageEaches: 150, openPos: 0, parPlaces: 1 },
]);

export function isOnContract(itemId) {
  return Object.hasOwn(CONTRACTS, itemId);
}

/**
 * Mark each item as on or off contract. Ranking and planning read onContract.
 *
 * :param items: Catalog items.
 * :return: Copies with onContract set.
 */
export function withContracts(items) {
  return items.map((item) => ({ ...item, onContract: isOnContract(item.itemId) }));
}

/** On-contract items first. Items keep their order inside each group. */
export function contractFirst(items) {
  return [...items].sort((a, b) => Number(isOnContract(b.itemId)) - Number(isOnContract(a.itemId)));
}

/** The discontinued item that a listed item replaces, or null. */
export function replacesItem(itemId) {
  return DISCONTINUED.find((row) => row.newItem === itemId) || null;
}

/**
 * Work out the replacement path and clean-up state of every old item.
 *
 * :param items: All listed items, as in the sample catalogs.
 * :return: Rows with the new item, whether it is on contract, an on-contract
 *   item that also passes the spec check when it is not, and where the old item
 *   is still used. On-contract paths come first, then most places left.
 */
export function changeRows(items) {
  const rows = DISCONTINUED.map((row) => {
    const next = items.find((item) => item.itemId === row.newItem) || null;
    const onContract = Boolean(next) && isOnContract(next.itemId);
    const better = next && !onContract
      ? items.find((item) => isOnContract(item.itemId)
        && item.spec.category === next.spec.category
        && item.spec.size === next.spec.size
        && gateItem({ spec: next.spec, color: next.color, eachesPerBox: next.eachesPerBox }, item).result !== "blocked")
      : null;
    const places = [row.usageEaches, row.openPos, row.parPlaces].filter((n) => n > 0).length;
    return { ...row, next, onContract, betterItem: better ? better.itemId : "", places };
  });
  const group = (row) => (row.onContract ? 0 : 1);
  return rows.sort((a, b) => group(a) - group(b) || b.places - a.places || (a.oldItem < b.oldItem ? -1 : 1));
}
