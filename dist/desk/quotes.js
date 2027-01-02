;(globalThis.deskBuilds ??= new Map()).set("quotes.js", "a69bef946a27");
// Raw supplier quotes and the decisions that come from shared gate and plan code.
// The AI never retells a number the desk uses.

import { COPY } from "./shared/copy.mjs?v=a69bef946a27";
import { withContracts } from "./shared/contracts.mjs?v=a69bef946a27";
import { rankCatalogItems, buildSupplyPlan } from "./shared/plan.mjs?v=a69bef946a27";

const QUOTE_ITEM_FIELDS = [
  "itemId",
  "name",
  "spec",
  "color",
  "eachesPerBox",
  "boxesPerCase",
  "casesAvailable",
  "priceCentsPerCase",
  "arrivalDays",
  "arrivalDate",
];

function copyText(entry) {
  return entry && entry.text ? entry.text : "";
}

function supplierName(supplierId) {
  const common = COPY["desk.common"];
  if (supplierId === "a") return copyText(common.supplierA);
  if (supplierId === "b") return copyText(common.supplierB);
  if (supplierId === "c") return copyText(common.supplierC);
  return supplierId;
}

/**
 * Tell whether a supplier answer has the planned quote shape.
 *
 * :param answer: Raw quote_by_spec result.
 * :return: True when the answer can be ranked.
 */
export function quoteShapeOk(answer) {
  if (!answer || typeof answer !== "object" || Array.isArray(answer)) {
    return false;
  }
  if (typeof answer.supplierId !== "string" || typeof answer.quotedAt !== "string") {
    return false;
  }
  if (!Array.isArray(answer.items)) {
    return false;
  }
  return answer.items.every((item) => {
    if (!item || typeof item !== "object") {
      return false;
    }
    return QUOTE_ITEM_FIELDS.every((field) => Object.hasOwn(item, field));
  });
}

export class QuoteStore {
  constructor() {
    this.raw = new Map();
    this.state = new Map();
    this.log = [];
  }

  /**
   * Keep a raw quote, or mark it unreadable.
   *
   * :param supplierId: a, b or c.
   * :param answer: Raw supplier answer.
   * :param args: The spec arguments that were sent.
   * :param at: Contact time.
   */
  keep(supplierId, answer, args, at = new Date().toISOString()) {
    this.raw.set(supplierId, structuredClone(answer));
    if (!quoteShapeOk(answer)) {
      this.state.set(supplierId, {
        status: "bad",
        message: copyText(COPY["desk.results"].badQuote),
      });
      this.log.push({
        supplierId,
        who: supplierName(supplierId),
        received: copyText(COPY["desk.privacy"].specsOnly),
        text: args,
        at,
        declined: false,
      });
      return this.state.get(supplierId);
    }
    this.state.set(supplierId, { status: "quoted", message: null });
    this.log.push({
      supplierId,
      who: supplierName(supplierId),
      received: copyText(COPY["desk.privacy"].specsOnly),
      text: args,
      at,
      declined: false,
    });
    return this.state.get(supplierId);
  }

  /**
   * Record a decline. No contact is logged.
   *
   * :param supplierId: a, b or c.
   */
  decline(supplierId) {
    this.state.set(supplierId, {
      status: "declined",
      message: copyText(COPY["desk.consent"].declined),
    });
  }

  /**
   * Record a supplier that could not be reached.
   *
   * :param supplierId: a, b or c.
   */
  unreachable(supplierId) {
    this.state.set(supplierId, {
      status: "unreachable",
      message: copyText(COPY["desk.results"].unreachable).replace("{supplier}", supplierName(supplierId)),
    });
  }

  rawQuote(supplierId) {
    return this.raw.has(supplierId) ? structuredClone(this.raw.get(supplierId)) : null;
  }

  supplierState(supplierId) {
    return this.state.get(supplierId) || { status: "idle", message: null };
  }

  /**
   * Items from readable raw quotes, with supplierId attached.
   *
   * :return: Catalog items for gate and plan.
   */
  usableItems() {
    const items = [];
    for (const [supplierId, answer] of this.raw.entries()) {
      const state = this.state.get(supplierId);
      if (!state || state.status !== "quoted" || !quoteShapeOk(answer)) {
        continue;
      }
      for (const item of answer.items) {
        items.push({ ...structuredClone(item), supplierId: answer.supplierId || supplierId });
      }
    }
    return items;
  }

  /**
   * Rank and plan from the raw quotes. AI wording is ignored.
   *
   * :param request: Gate request.
   * :param scenario: Coverage scenario.
   * :return: { ranked, blocked, plan, suppliers }.
   */
  decisions({ request, scenario }) {
    const items = withContracts(this.usableItems());
    const ranked = rankCatalogItems({ request, scenario, items });
    const plan = buildSupplyPlan({ request, scenario, items });
    const suppliers = {};
    for (const id of ["a", "b", "c"]) {
      suppliers[id] = this.supplierState(id);
    }
    return { ranked, blocked: ranked.blocked, plan, suppliers };
  }

  /**
   * Privacy rows from real contacts only.
   *
   * :return: Log rows.
   */
  privacyRows() {
    return this.log.filter((row) => !row.declined).map((row) => ({ ...row }));
  }
}
