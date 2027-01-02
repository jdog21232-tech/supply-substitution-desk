;(globalThis.deskBuilds ??= new Map()).set("view-util.js", "73c1146038ba");
// Small text helpers shared by the desk screens and their layouts.

import { COPY, countEntry } from "./shared/copy.mjs?v=73c1146038ba";
import { CONTRACTS, isOnContract } from "./shared/contracts.mjs?v=73c1146038ba";
import { formatDollarsFromCents } from "./shared/units.mjs?v=73c1146038ba";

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

/** "Day 7" or "Days 7 and 8": when the picked order arrives. */
export function arrivalWords(pic) {
  const copy = COPY["desk.dash"];
  const days = [...new Set(pic.deliveries.map((row) => pic.day + row.arrivalDays))].sort((a, b) => a - b);
  if (!days.length) return "";
  return days.length === 1 ? fill(copyText(copy.arrivesOne), { day: days[0] }) : fill(copyText(copy.arrivesTwo), { first: days[0], last: days[days.length - 1] });
}

// Why the other order lost, from the same figures that ranked them.
function pickReason(pic) {
  const copy = COPY["desk.dash"];
  const { transfer, supplierOrder: supplier, saves } = pic;
  const more = (many, one, n) => fill(copyText(countEntry(many, one, n)), { n });
  if (pic.pick === "transfer") {
    if (!saves.supplier) return copyText(copy.whySupplierNone);
    if (supplier.empty > transfer.empty) return more(copy.whySupplierMore, copy.whySupplierMoreOne, supplier.empty - transfer.empty);
    return copyText(copy.whyTie);
  }
  if (!transfer) return copyText(copy.whyNoSite);
  if (!saves.transfer) return copyText(copy.whyTransferNoDay);
  if (transfer.empty > supplier.empty) {
    return transfer.firstEmptyDay > transfer.arrivalDay ? fill(copyText(copy.whyTransferRunsOut), { day: transfer.firstEmptyDay })
      : more(copy.whyTransferMore, copy.whyTransferMoreOne, transfer.empty - supplier.empty);
  }
  return fill(copyText(copy.whyTransferShort), { target: pic.targetDay });
}

/** The short label with the best plan's pick and why. */
export function pickText(pic) {
  const copy = COPY["desk.dash"];
  if (pic.pick === "not-needed") return fill(copyText(copy.pickNotNeeded), { day: pic.targetDay });
  if (pic.pick === "none") return fill(copyText(pic.noAnswers ? copy.pickNoAnswer : copy.pickNone), { day: pic.day });
  return copyText(pic.pick === "transfer" ? copy.pickTransfer : copy.pickSupplier) + " " + pickReason(pic);
}

/** "1 case" or "4 cases". */
export function caseWords(n) {
  return counted(COPY["desk.v5"].caseCount, COPY["desk.v5"].caseCountOne, n);
}

/** The name of the internal site a transfer comes from. */
export function siteName(move) {
  return copyText(COPY["desk.internal"][move.nameKey]);
}
