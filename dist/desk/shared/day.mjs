;(globalThis.deskBuilds ??= new Map()).set("shared/day.mjs", "3f3c0239c735");
// The whole picture of the desk for one selected day. Pure module: no page or
// network access.
//
// Day N means: nothing was ordered up to Day N, and the order is placed on
// Day N. Stock is what is left then (daily use and the made-up restock
// counted), the target day stays the same, and arrivals count from Day N.
// The plan does not count on a restock still to come (safety margin). The
// day-by-day figures show it arriving.

import { withContracts } from "./contracts.mjs?v=3f3c0239c735";
import { coverSupply, coverageSpans } from "./coverage.mjs?v=3f3c0239c735";
import { gateItem } from "./gate.mjs?v=3f3c0239c735";
import { dayView, itemOnDay, restockDeliveries, trendDays, trendTop } from "./dashboard.mjs?v=3f3c0239c735";
import { inHouseCover, transferArrivalDays } from "./inhouse.mjs?v=3f3c0239c735";
import { planCostDelta } from "./plan-cost.mjs?v=3f3c0239c735";
import { buildDayPlan, buildSupplyPlan, emptyDaysWith } from "./plan.mjs?v=3f3c0239c735";
import { casesToEaches, requireWholeCount } from "./units.mjs?v=3f3c0239c735";

// The stock and the days still to go on a day, as the planner reads them.
function scenarioOnDay(scenario, day) {
  const { eaches } = itemOnDay({ scenario, targetDay: scenario.targetDay, day });
  const toGo = Math.max(0, scenario.targetDay - day);
  return { ...scenario, onHandEaches: eaches, restockDay: toGo, safetyMarginDays: 0, targetDay: toGo };
}

// The plan and the best in-house transfer for an order placed on one day.
function ordersOnDay({ scenario, request, items, sites, day, restockLabel, transferLabel }) {
  const then = scenarioOnDay(scenario, day);
  // Today is the plan the rest of the desk already gives. The rule for days
  // without stock that can no longer be avoided starts once a day has passed.
  const plan = (day === 0 ? buildSupplyPlan : buildDayPlan)({ request, scenario: then, items });
  const deliveries = plan.lines.map((line) => {
    const item = items.find((row) => row.itemId === line.itemId && row.supplierId === line.supplierId);
    return {
      kind: "supplier",
      label: line.itemId,
      supplierId: line.supplierId,
      cases: line.cases,
      arrivalDays: item.arrivalDays,
      eaches: casesToEaches(line.cases, item.eachesPerBox, item.boxesPerCase),
      priceCentsPerCase: item.priceCentsPerCase,
      onContract: item.onContract,
    };
  });
  const cover = sites.length ? inHouseCover({
    sites,
    scenario: { ...then, eachesPerBox: request.eachesPerBox, boxesPerCase: request.boxesPerCase },
  }) : null;
  const site = cover ? sites.find((row) => row.id === cover.siteId) : null;
  const transfer = site ? {
    ...cover,
    kind: "inhouse",
    label: transferLabel,
    transferHours: site.transferHours,
    arrivalDays: transferArrivalDays(site.transferHours),
    arrivalDay: day + transferArrivalDays(site.transferHours),
    reachDay: day + cover.reachDay,
    eaches: casesToEaches(site.cases, request.eachesPerBox, request.boxesPerCase),
  } : null;
  return { then, plan, deliveries, transfer };
}

// A transfer is drawn only when it arrives before stock runs out.
const inTime = (transfer) => (transfer && transfer.gap === 0 ? [transfer] : []);

// Whole days as runs on the day-by-day line: on hand, each delivery, gaps.
function timeline({ scenario, deliveries, day }) {
  // Today's line is the plan alone. On a later day a restock that the stock
  // figures count is drawn too, so the line and the figures agree.
  const restock = day > 0 ? restockDeliveries(scenario).map((row) => ({ ...row, kind: "restock" })) : [];
  return coverageSpans({
    onHandEaches: scenario.onHandEaches,
    dailyUseEaches: scenario.dailyUseEaches,
    deliveries: [...deliveries.map((row) => ({ ...row, arrivalDays: row.arrivalDays + day })), ...restock],
    targetDay: scenario.targetDay,
  }).map((span) => ({
    kind: span.kind === "delivery" ? span.delivery.kind : span.kind,
    label: span.delivery ? span.delivery.label : "",
    start: span.start,
    end: span.end,
  }));
}

// The plan's own line from today to the end of the chart: stock on hand, each
// order where its stock is used, the made-up restock, and the gaps.
function planSpans({ scenario, lines, lastDay }) {
  return coverageSpans({
    onHandEaches: scenario.onHandEaches,
    dailyUseEaches: scenario.dailyUseEaches,
    deliveries: [
      ...lines.map((line) => ({ kind: "supplier", label: line.itemId, arrivalDays: line.arrivalDay, eaches: line.eaches })),
      ...restockDeliveries(scenario).map((row) => ({ ...row, kind: "restock", label: "" })),
    ],
    targetDay: lastDay,
  }).map((span) => ({
    kind: span.delivery ? span.delivery.kind : span.kind,
    label: span.delivery ? span.delivery.label : "",
    start: span.start,
    end: span.end,
  }));
}

/**
 * How one listed item does on its own against the stock of the selected day.
 * It is late when waiting for it leaves a day without stock, the same gap rule
 * the plan and the ranking use. Days added leave out the empty days before it
 * arrives.
 */
function alone({ then, arrivalDays, eaches }) {
  const figures = (deliveries) => coverSupply({
    onHandEaches: then.onHandEaches,
    dailyUseEaches: then.dailyUseEaches,
    deliveries,
  });
  const after = figures([{ arrivalDays, eaches: eaches ?? 0 }]);
  return {
    late: after.gap > 0,
    daysAdded: eaches == null ? null : Math.floor(after.reach - after.gap) - Math.floor(figures([]).reach),
  };
}

// What the items that pass the spec check can send in all, and how soon.
function canSend(request, items) {
  const passing = items.filter((item) => item.casesAvailable > 0 && gateItem(request, item).result !== "blocked");
  return {
    items: passing.length,
    eaches: passing.reduce((sum, item) => sum + casesToEaches(item.casesAvailable, item.eachesPerBox, item.boxesPerCase), 0),
    arrivalDays: passing.length ? Math.min(...passing.map((item) => item.arrivalDays)) : null,
  };
}

/**
 * Everything the desk shows for the selected day. It changes nothing it is given.
 *
 * :param scenario: Today's { onHandEaches, dailyUseEaches, restockDay,
 *   restockEaches, safetyMarginDays, targetDay, usualPriceCentsPerCase }.
 * :param request: Gate request.
 * :param items: The catalog items the plan is built from, with supplierId.
 * :param sites: Internal sites with stock of this item.
 * :param listed: Listed supplier rows, with supplierId, for the per-supplier state.
 * :param source: "answers" or "saved": where items came from.
 * :param contacts: { a, b, c } supplier status from the quote store.
 * :param day: The selected day, from 0 to the target day.
 * :return: {
 *   day, targetDay, daysToGo, source,
 *   stock, daysLeft, goalDays, status,
 *   lines: [{ supplierId, itemId, cases, orderDay, arrivalDays, arrivalDay,
 *     eaches, priceCentsPerCase, totalCents, onContract }],
 *   cases, totalCents, cost (planCostDelta), message, needed, noHelp,
 *   emptyBehind, emptyAhead, emptyDays, emptyRuns, planEmptyAhead,
 *   reachDay, targetMet, shortDays,
 *   suppliers: [{ supplierId, supplierName, itemId, state, contact, reason,
 *     late, daysAdded, arrivalDays, arrivalDay, casesAvailable,
 *     priceCentsPerCase }], noAnswers, canSend: { items, eaches, arrivalDays },
 *   planSpans: the plan from today to view.lastDay, restock counted,
 *   transfer (or null),
 *   spans: [{ kind, label, start, end }] with the plan (or the transfer when
 *   the plan has no lines), inHouseSpans: the same without supplier lines,
 *   vsToday: { emptyDays, totalCents, cases, reachDay },
 *   view (dayView for this day), planScenario, top: { plan, none, transfer },
 * }. state is "in-time", "late", "blocked" or "not-asked". reachDay counts
 * the stock and the order only. emptyDays = behind + ahead, restock counted;
 * planEmptyAhead leaves the restock out, as the planner does.
 */
export function deskDay({ scenario, request, items = [], sites = [], listed = [], source = "saved", contacts = {}, day = 0, restockLabel = "Restock", transferLabel = "" }) {
  requireWholeCount(day);
  const marked = withContracts(items);
  const input = { scenario, request, items: marked, sites, restockLabel, transferLabel };
  const every = Array.from({ length: scenario.targetDay + 1 }, (_, at) => ordersOnDay({ ...input, day: at }));
  // One axis and one scale for every day, so the chart does not jump.
  const lastDay = trendDays(scenario.targetDay, ...every.map((row) => [...row.deliveries, ...(row.transfer ? [row.transfer] : [])]));
  const top = {
    plan: trendTop({ scenario, lastDay, orders: (at) => every[at].deliveries }),
    none: trendTop({ scenario, lastDay }),
    transfer: trendTop({ scenario, lastDay, orders: (at) => (every[at].transfer ? [every[at].transfer] : []) }),
  };
  const read = (at) => {
    const { then, plan, deliveries, transfer } = every[at];
    const view = dayView({ scenario, plan: deliveries, transfer: transfer ? [transfer] : [], day: at, restockLabel, lastDay });
    const lines = deliveries.map((row) => ({
      supplierId: row.supplierId,
      itemId: row.label,
      cases: row.cases,
      orderDay: at,
      arrivalDays: row.arrivalDays,
      arrivalDay: at + row.arrivalDays,
      eaches: row.eaches,
      priceCentsPerCase: row.priceCentsPerCase,
      totalCents: row.cases * row.priceCentsPerCase,
      onContract: row.onContract,
    }));
    const needed = Math.floor(then.onHandEaches / then.dailyUseEaches) < then.targetDay;
    const emptyBehind = view.none.out.reduce((sum, [first, last]) => sum + Math.max(0, Math.min(last, at) - first + 1), 0);
    return {
      view,
      planScenario: then,
      deliveries,
      lines,
      transfer,
      cost: planCostDelta(plan, scenario.usualPriceCentsPerCase),
      totalCents: plan.totalCents,
      message: plan.message,
      cases: lines.reduce((sum, line) => sum + line.cases, 0),
      needed,
      noHelp: needed && lines.length === 0,
      emptyBehind,
      emptyAhead: view.plan.outDays - emptyBehind,
      emptyDays: view.plan.outDays,
      emptyRuns: view.plan.out,
      planEmptyAhead: emptyDaysWith(then, plan.lines, marked, then.targetDay),
      reachDay: view.plan.reachDay,
      shortDays: view.plan.shortDays,
      targetMet: view.plan.aheadDays === 0 && view.plan.shortDays === 0,
    };
  };
  const today = read(0);
  const here = day === 0 ? today : read(day);
  const { view } = here;
  return {
    day,
    targetDay: scenario.targetDay,
    daysToGo: Math.max(0, scenario.targetDay - day),
    source,
    stock: view.eaches,
    daysLeft: view.daysLeft,
    goalDays: view.goalDays,
    status: view.status,
    ...here,
    suppliers: listed.map((row) => {
      const contact = contacts[row.supplierId] || "idle";
      const item = marked.find((each) => each.itemId === row.itemId && each.supplierId === row.supplierId);
      const { late, daysAdded } = alone({
        then: here.planScenario,
        arrivalDays: row.arrivalDays,
        eaches: item ? casesToEaches(item.casesAvailable, item.eachesPerBox, item.boxesPerCase) : null,
      });
      const state = row.blocked ? "blocked"
        : source === "answers" && contact !== "quoted" ? "not-asked"
          : late ? "late" : "in-time";
      return {
        supplierId: row.supplierId,
        supplierName: row.supplierName,
        itemId: row.itemId,
        state,
        late: !row.blocked && late,
        daysAdded,
        contact,
        reason: row.blockReason || "",
        arrivalDays: row.arrivalDays,
        arrivalDay: day + row.arrivalDays,
        casesAvailable: row.casesAvailable,
        priceCentsPerCase: row.priceCentsPerCase,
      };
    }),
    // Suppliers were asked and none gave an answer to plan from.
    noAnswers: source === "answers" && items.length === 0,
    canSend: canSend(request, marked),
    planSpans: planSpans({ scenario, lines: here.lines, lastDay: view.lastDay }),
    spans: timeline({ scenario, day, deliveries: here.deliveries.length ? here.deliveries : inTime(here.transfer) }),
    inHouseSpans: timeline({ scenario, day, deliveries: inTime(here.transfer) }),
    vsToday: {
      emptyDays: here.emptyDays - today.emptyDays,
      totalCents: here.totalCents - today.totalCents,
      cases: here.cases - today.cases,
      reachDay: here.reachDay - today.reachDay,
    },
    top,
  };
}
