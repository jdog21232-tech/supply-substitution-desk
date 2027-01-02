;(globalThis.deskBuilds ??= new Map()).set("shared/day.mjs", "b68ae5242c58");
// The whole picture of the desk for one selected day. Pure module: no page or
// network access.
//
// Day N means: nothing was ordered up to Day N, and the order is placed on
// Day N. Stock is what is left then after daily use, the target day stays the
// same, and arrivals count from Day N. Nothing arrives that was not ordered.

import { withContracts } from "./contracts.mjs?v=b68ae5242c58";
import { coverSupply, coverageSpans } from "./coverage.mjs?v=b68ae5242c58";
import { gateItem } from "./gate.mjs?v=b68ae5242c58";
import { dayView, itemOnDay, trendDays, trendTop } from "./dashboard.mjs?v=b68ae5242c58";
import { transferArrivalDays } from "./inhouse.mjs?v=b68ae5242c58";
import { planCostDelta } from "./plan-cost.mjs?v=b68ae5242c58";
import { buildDayPlan, buildSupplyPlan } from "./plan.mjs?v=b68ae5242c58";
import { casesToEaches, requireWholeCount } from "./units.mjs?v=b68ae5242c58";

// The stock and the days still to go on a day, as the planner reads them.
function scenarioOnDay(scenario, day) {
  const { eaches } = itemOnDay({ scenario, targetDay: scenario.targetDay, day });
  const toGo = Math.max(0, scenario.targetDay - day);
  return { ...scenario, onHandEaches: eaches, restockDay: toGo, safetyMarginDays: 0, targetDay: toGo };
}

// What one set of deliveries, ordered on the day, leaves from that day to the
// target: whole days with no stock, the first of them, and whether stock then
// lasts to the target. Days are counted from the order day.
function measure(then, deliveries) {
  const stock = { onHandEaches: then.onHandEaches, dailyUseEaches: then.dailyUseEaches, deliveries };
  const gaps = coverageSpans({ ...stock, targetDay: then.targetDay }).filter((span) => span.kind === "gap");
  const reach = Math.floor(coverSupply(stock).reach);
  return {
    empty: gaps.reduce((sum, span) => sum + span.end - span.start + 1, 0),
    firstEmpty: gaps.length ? gaps[0].start : null,
    reach,
    reached: reach >= then.targetDay,
  };
}

// The order of preference: fewest days without stock, then the target
// reached, then the lower cost.
function compareOrders(left, right) {
  return left.empty - right.empty || Number(right.reached) - Number(left.reached) || left.cents - right.cents;
}

// The one site whose transfer does best on that same order of preference.
// AGENT CHOICE: between equal sites, the further reach, then the sooner one.
function bestTransfer({ sites, then, request, day, transferLabel }) {
  const rows = sites.map((site) => {
    const arrivalDays = transferArrivalDays(site.transferHours);
    const eaches = casesToEaches(site.cases, request.eachesPerBox, request.boxesPerCase);
    return {
      kind: "inhouse",
      label: transferLabel,
      siteId: site.id,
      nameKey: site.nameKey,
      cases: site.cases,
      transferHours: site.transferHours,
      arrivalDays,
      orderDay: day,
      arrivalDay: day + arrivalDays,
      eaches,
      cents: 0,
      ...measure(then, [{ arrivalDays, eaches }]),
    };
  });
  rows.sort((a, b) => compareOrders(a, b) || b.reach - a.reach || a.arrivalDays - b.arrivalDays);
  const best = rows[0];
  if (!best) return null;
  return {
    ...best,
    reachDay: day + best.reach,
    firstEmptyDay: best.firstEmpty == null ? null : day + best.firstEmpty,
    coversTarget: best.empty === 0 && best.reached,
  };
}

// The supplier plan and the best in-house transfer for an order placed on one
// day, and which of the two the desk picks. pick is "supplier", "transfer",
// "none" (neither saves a day) or "not-needed" (stock already lasts).
function ordersOnDay({ scenario, request, items, sites, day, transferLabel }) {
  const then = scenarioOnDay(scenario, day);
  // Today is the plan the rest of the desk already gives. The rule for days
  // without stock that can no longer be avoided starts once a day has passed.
  const plan = (day === 0 ? buildSupplyPlan : buildDayPlan)({ request, scenario: then, items });
  const supplier = plan.lines.map((line) => {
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
  const nothing = measure(then, []);
  const supplierResult = { ...measure(then, supplier), cents: plan.totalCents };
  const transfer = bestTransfer({ sites, then, request, day, transferLabel });
  const needed = Math.floor(then.onHandEaches / then.dailyUseEaches) < then.targetDay;
  const helps = (order) => order.empty < nothing.empty;
  const saves = { supplier: supplier.length > 0 && helps(supplierResult), transfer: Boolean(transfer) && helps(transfer) };
  const choices = [
    ...(saves.supplier ? [{ pick: "supplier", result: supplierResult }] : []),
    ...(saves.transfer ? [{ pick: "transfer", result: transfer }] : []),
  ].sort((a, b) => compareOrders(a.result, b.result));
  const pick = !needed ? "not-needed" : choices.length ? choices[0].pick : "none";
  const deliveries = pick === "supplier" ? supplier : pick === "transfer" ? [transfer] : [];
  return { then, plan, needed, pick, saves, deliveries, supplier, supplierResult, transfer };
}

// The picked order's line from today to the end of the chart: stock on hand,
// each order where its stock is used, and the gaps.
function planSpans({ scenario, orders, lastDay }) {
  return coverageSpans({
    onHandEaches: scenario.onHandEaches,
    dailyUseEaches: scenario.dailyUseEaches,
    deliveries: orders,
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
 * :param scenario: Today's { onHandEaches, dailyUseEaches, targetDay,
 *   usualPriceCentsPerCase }.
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
 *   pick: "supplier", "transfer", "none" or "not-needed",
 *   lines: [{ supplierId, itemId, cases, orderDay, arrivalDays, arrivalDay,
 *     eaches, priceCentsPerCase, totalCents, onContract }], empty unless the
 *     pick is "supplier",
 *   saves: { supplier, transfer }: whether each saves at least a day,
 *   move: the in-house transfer when it is the pick, else null,
 *   transfer: the best in-house transfer whether picked or not, or null,
 *   supplierOrder: { count, empty, firstEmptyDay, reached, totalCents },
 *   cases, totalCents, cost (planCostDelta; direction "transfer" for a move),
 *   message, needed, noHelp,
 *   emptyBehind, emptyAhead, emptyDays, emptyRuns,
 *   reachDay, targetMet, shortDays,
 *   noAction: { reachDay, outFrom, totalCents }. outFrom is the first day with
 *     no stock when that is before the target ends, else null.
 *   suppliers: [{ supplierId, supplierName, itemId, state, contact, reason,
 *     late, daysAdded, arrivalDays, arrivalDay, casesAvailable,
 *     priceCentsPerCase }], noAnswers, canSend: { items, eaches, arrivalDays },
 *   planSpans: the picked order from today to view.lastDay,
 *   vsToday: { emptyDays, totalCents, cases, reachDay },
 *   view (dayView for this day: view.plan is the picked order, view.none is no
 *   action), planScenario, top: { plan, none },
 * }. state is "in-time", "late", "blocked" or "not-asked". emptyDays =
 * behind + ahead. Nothing arrives that was not ordered: there is no restock.
 */
export function deskDay({ scenario, request, items = [], sites = [], listed = [], source = "saved", contacts = {}, day = 0, transferLabel = "" }) {
  requireWholeCount(day);
  const marked = withContracts(items);
  const input = { scenario, request, items: marked, sites, transferLabel };
  const every = Array.from({ length: scenario.targetDay + 1 }, (_, at) => ordersOnDay({ ...input, day: at }));
  // One axis and one scale for every day, so the chart does not jump.
  const lastDay = trendDays(scenario.targetDay);
  const top = {
    plan: trendTop({ scenario, lastDay, orders: (at) => every[at].deliveries }),
    none: trendTop({ scenario, lastDay }),
  };
  const read = (at) => {
    const { then, plan, needed, pick, saves, deliveries, supplier, supplierResult, transfer } = every[at];
    const view = dayView({ scenario, plan: deliveries, day: at, lastDay });
    const lines = (pick === "supplier" ? supplier : []).map((row) => ({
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
    const move = pick === "transfer" ? transfer : null;
    const cases = move ? move.cases : lines.reduce((sum, line) => sum + line.cases, 0);
    // The sample data has no transfer price, so a move has no purchase cost.
    const cost = move ? { cases, totalCents: 0, usualCents: 0, deltaCents: 0, direction: "transfer" }
      : planCostDelta(pick === "supplier" ? plan : { lines: [] }, scenario.usualPriceCentsPerCase);
    const emptyBehind = view.none.out.reduce((sum, [first, last]) => sum + Math.max(0, Math.min(last, at) - first + 1), 0);
    const { reachDay } = view.none;
    return {
      view,
      planScenario: then,
      pick,
      saves,
      deliveries,
      lines,
      move,
      transfer,
      supplierOrder: {
        count: supplier.length,
        empty: supplierResult.empty,
        firstEmptyDay: supplierResult.firstEmpty == null ? null : at + supplierResult.firstEmpty,
        reached: supplierResult.reached,
        totalCents: plan.totalCents,
      },
      cost,
      totalCents: cost.totalCents,
      message: pick === "supplier" ? plan.message : null,
      cases,
      needed,
      noHelp: pick === "none",
      emptyBehind,
      emptyAhead: view.plan.outDays - emptyBehind,
      emptyDays: view.plan.outDays,
      emptyRuns: view.plan.out,
      reachDay: view.plan.reachDay,
      shortDays: view.plan.shortDays,
      targetMet: view.plan.aheadDays === 0 && view.plan.shortDays === 0,
      noAction: { reachDay, outFrom: reachDay >= scenario.targetDay ? null : reachDay + 1, totalCents: 0 },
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
    planSpans: planSpans({
      scenario,
      orders: here.deliveries.map((row) => ({ ...row, arrivalDays: row.arrivalDays + day })),
      lastDay: view.lastDay,
    }),
    vsToday: {
      emptyDays: here.emptyDays - today.emptyDays,
      totalCents: here.totalCents - today.totalCents,
      cases: here.cases - today.cases,
      reachDay: here.reachDay - today.reachDay,
    },
    top,
  };
}
