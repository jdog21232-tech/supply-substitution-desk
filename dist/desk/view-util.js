;(globalThis.deskBuilds ??= new Map()).set("view-util.js", "3f3c0239c735");
// Small text helpers shared by the desk screens and their layouts.

import { COPY, countEntry } from "./shared/copy.mjs?v=3f3c0239c735";
import { CONTRACTS, isOnContract } from "./shared/contracts.mjs?v=3f3c0239c735";
import { formatDollarsFromCents } from "./shared/units.mjs?v=3f3c0239c735";

export function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function copyText(entry) {
  return entry && entry.text ? entry.text : "";
}

export function fill(template, values) {
  return String(template).replace(/\{([a-zA-Z]+)\}/g, (_, key) => (
    Object.hasOwn(values, key) ? String(values[key]) : ""
  ));
}

/** The one or many form of a line, filled with n and any other values. */
export function counted(many, one, n, values = {}) {
  return fill(copyText(countEntry(many, one, n)), { n: count(n), ...values });
}

export function count(value) {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function daysLeftValue(n) {
  const bars = COPY["desk.bars"];
  return fill(copyText(countEntry(bars.daysLeftValue, bars.daysLeftValueOne, n)), { n });
}

export function moneyFromCents(cents) {
  return formatDollarsFromCents(cents);
}

export function supplierName(supplierId) {
  return copyText(COPY["desk.common"]["supplier" + String(supplierId || "").toUpperCase()]);
}

export function icon(kind) {
  if (kind === "stop") {
    return '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor"/><rect x="4" y="7" width="8" height="2" class="icon-cut"/></svg>';
  }
  if (kind === "check") {
    return '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M4.5 8.2 7 10.6 11.6 5.4" fill="none" class="icon-stroke" stroke-width="1.8"/></svg>';
  }
  return '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor"/><rect x="7.2" y="4" width="1.6" height="5.2" class="icon-cut"/><rect x="7.2" y="10.4" width="1.6" height="1.6" class="icon-cut"/></svg>';
}

export function contractChip(itemId) {
  const copy = COPY["desk.contract"];
  return isOnContract(itemId)
    ? `<span class="chip chip-contract">${escapeHtml(fill(copyText(copy.on), { number: CONTRACTS[itemId].number }))}</span>`
    : `<span class="chip chip-off">${copyText(copy.off)}</span>`;
}
