;(globalThis.deskBuilds ??= new Map()).set("site-actions.js", "73c1146038ba");
// Page actions for the buyer desk. Later tasks fill in the real desk reads.

import { COPY, countEntry } from "./shared/copy.mjs?v=73c1146038ba";
import { gateItem } from "./shared/gate.mjs?v=73c1146038ba";
import { buildRequestText } from "./shared/request.mjs?v=73c1146038ba";
import { formatDollarsFromCents } from "./shared/units.mjs?v=73c1146038ba";

const SIZE_M = {
  category: "exam_glove",
  latex: "not_made_with_latex",
  sterility: "non_sterile",
  singleUse: "yes",
  material: "nitrile",
  grade: "medical_exam",
  powder: "powder_free",
  size: "M",
};

const SIZE_M_REQUEST = {
  spec: { ...SIZE_M },
  color: "blue",
  eachesPerBox: 100,
  boxesPerCase: 10,
};

const SIZE_M_SCENARIO = {
  onHandEaches: 4000,
  dailyUseEaches: 1000,
  restockDay: 12,
  safetyMarginDays: 3,
  targetDay: 15,
  usualPriceCentsPerCase: 8400,
};

class SiteActions {
  static spec = { ...SIZE_M };
  static request = SIZE_M_REQUEST;
  static scenario = SIZE_M_SCENARIO;
  static store = null;
  // Set by the page: the best plan for the day on the bar, as the desk shows it.
  static bestPlan = null;

  static registerActions(actions) {
    actions.register(SiteActions.deskStateAction());
    actions.register(SiteActions.buildSupplierRequestAction());
    actions.register(SiteActions.comparisonAction());
    actions.register(SiteActions.gateResultsAction());
  }

  static deskStateAction() {
    return {
      name: "get_desk_state",
      description: "Read the sample desk page status. Changes nothing. Call it before answering about this page.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.readDeskState,
    };
  }

  static readDeskState() {
    const store = SiteActions.store;
    const comparison = SiteActions.readComparison();
    return {
      sample: true,
      size: SiteActions.spec.size,
      requestText: buildRequestText(SiteActions.spec),
      suppliers: comparison.suppliers,
      ranked: comparison.ranked,
      blocked: comparison.blocked,
      plan: comparison.plan,
      quoted: store ? store.usableItems().map((item) => item.itemId) : [],
    };
  }

  static buildSupplierRequestAction() {
    return {
      name: "build_supplier_request",
      description: "Build the supplier request in code and return that exact requestText. Takes no required arguments. Ignore requestText, request, or size if passed. The returned text comes only from the desk spec. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {
          requestText: {
            type: "string",
            description: "Ignored. Do not use this field. The request text is built in code.",
          },
          request: {
            type: "string",
            description: "Ignored. Do not use this field. The request text is built in code.",
          },
          size: {
            type: "string",
            description: "Ignored. The current desk size is used.",
          },
        },
        additionalProperties: false,
      },
      execute: SiteActions.buildSupplierRequest,
    };
  }

  static buildSupplierRequest() {
    return {
      requestText: buildRequestText(SiteActions.spec),
      spec: { ...SiteActions.spec },
    };
  }

  static comparisonAction() {
    return {
      name: "get_comparison",
      description: "Read the ranked items, blocked items and plan the desk code decided. Includes planSummary built in code, and bestPlan: whether the desk picks the supplier order or an in-house transfer. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.readComparison,
    };
  }

  static gateResultsAction() {
    return {
      name: "get_gate_results",
      description: "Read the field by field gate result for each quoted sample item. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.readGateResults,
    };
  }

  static readComparison() {
    const store = SiteActions.store;
    if (!store) {
      const plan = { lines: [], totalCents: 0, reach: null, gap: null, message: null };
      return {
        sample: true,
        ranked: [],
        blocked: [],
        plan,
        planSummary: buildPlanSummary(plan),
        suppliers: {},
      };
    }
    const decisions = store.decisions({
      request: SiteActions.request,
      scenario: SiteActions.scenario,
    });
    const bestPlan = SiteActions.bestPlan?.() || null;
    return {
      sample: true,
      ranked: decisions.ranked.ranked,
      blocked: decisions.blocked,
      // plan is the supplier order. bestPlan says whether the desk picks it.
      plan: decisions.plan,
      bestPlan,
      planSummary: bestPlan?.pick === "transfer" ? bestPlan.summary : buildPlanSummary(decisions.plan),
      suppliers: decisions.suppliers,
    };
  }

  static readGateResults() {
    const store = SiteActions.store;
    const items = store ? store.usableItems() : [];
    return {
      sample: true,
      items: items.map((item) => {
        const gate = gateItem(SiteActions.request, item);
        return {
          itemId: item.itemId,
          supplierId: item.supplierId,
          result: gate.result,
          reasons: gate.reasons,
          nonclinical: gate.nonclinical,
          review: gate.review,
        };
      }),
    };
  }
}

function copyText(entry) {
  return entry && entry.text ? entry.text : "";
}

function fill(template, values) {
  return String(template).replace(/\{([a-zA-Z]+)\}/g, (_, key) => (
    Object.hasOwn(values, key) ? String(values[key]) : ""
  ));
}

function supplierLabel(supplierId) {
  const common = COPY["desk.common"];
  if (supplierId === "a") return copyText(common.supplierA);
  if (supplierId === "b") return copyText(common.supplierB);
  if (supplierId === "c") return copyText(common.supplierC);
  return String(supplierId || "");
}

/** "A-101 x 5 cases at Supplier A and C-101 x 3 cases at Supplier C". */
export function planLineText(lines) {
  const copy = COPY["desk.plan"];
  const parts = lines.map((line) => fill(copyText(countEntry(copy.planSummaryLine, copy.planSummaryLineOne, line.cases)), {
    item: line.itemId,
    cases: line.cases,
    supplier: supplierLabel(line.supplierId),
  }));
  return parts.reduce((left, right) => fill(copyText(copy.planSummaryJoin), { left, right }));
}

/**
 * Build the assistant plan sentence from a plan object.
 *
 * :param plan: Plan with lines, reach and totalCents.
 * :return: Summary text with numbers taken only from the plan.
 */
export function buildPlanSummary(plan) {
  const copy = COPY["desk.plan"];
  const lines = Array.isArray(plan && plan.lines) ? plan.lines : [];
  if (lines.length === 0) {
    return copyText(copy.planSummaryNoPlan);
  }
  return fill(copyText(copy.planSummary), {
    lines: planLineText(lines),
    day: Math.floor(plan.reach),
    total: formatDollarsFromCents(plan.totalCents),
  });
}

export { SiteActions };
export const registerActions = SiteActions.registerActions;
