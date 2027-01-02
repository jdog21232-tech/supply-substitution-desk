;(globalThis.deskBuilds ??= new Map()).set("shared/supply-detail.mjs", "949949f71eee");
// Product and supplier rows for the Critical and Low dialog.
// Uses the sample catalogs only.

import { gateItem } from "./gate.mjs?v=949949f71eee";

function catalogItems(catalogs) {
  const items = [];
  for (const letter of ["a", "b", "c"]) {
    const catalog = catalogs[letter];
    if (!catalog) continue;
    for (const item of catalog.items || []) {
      items.push({ ...item, supplierId: catalog.supplierId || letter, supplierName: catalog.name });
    }
  }
  return items;
}

function listedForRequest(request, catalogs) {
  return catalogItems(catalogs).filter((item) => (
    item.spec.category === request.spec.category && item.spec.size === request.spec.size
  ));
}

/**
 * Build the product block from the request and sample catalogs.
 *
 * :param request: Request with spec, pack size, name, and daily use.
 * :param catalogs: { a, b, c } sample catalogs.
 * :return: Product detail.
 */
export function productDetail(request, catalogs) {
  const alternates = listedForRequest(request, catalogs)
    .filter((item) => gateItem(request, item).result !== "blocked")
    .map((item) => ({ itemId: item.itemId, name: item.name }));
  return {
    name: request.name,
    itemId: request.itemNumber || "",
    eachesPerBox: request.eachesPerBox,
    boxesPerCase: request.boxesPerCase,
    dailyUseEaches: request.dailyUseEaches,
    category: request.spec.category,
    alternates,
  };
}

/**
 * List supplier rows for the current category and size.
 *
 * :param request: Gate request.
 * :param catalogs: { a, b, c } sample catalogs.
 * :return: Rows with stock, arrival, price, and block reason.
 */
export function supplierRows(request, catalogs) {
  return listedForRequest(request, catalogs).map((item) => {
    const gate = gateItem(request, item);
    const blocked = gate.result === "blocked";
    return {
      supplierName: item.supplierName,
      itemId: item.itemId,
      casesAvailable: item.casesAvailable,
      arrivalDays: item.arrivalDays,
      priceCentsPerCase: item.priceCentsPerCase,
      blocked,
      blockReason: blocked ? gate.reasons.map((reason) => reason.text).join(", ") : "",
      reasons: blocked ? gate.reasons.map((reason) => reason.text) : [],
    };
  });
}
