;(globalThis.deskBuilds ??= new Map()).set("shared/dashboard.mjs", "ee803bce3edf");
// Dashboard arithmetic. Pure module: no page or network access.
// Every number the dashboard draws that is not already a plan, quote or
// scenario value is worked out here, so the tests can assert it exactly.

import { barStatus } from "./bars.mjs?v=ee803bce3edf";
import { coverSupply, coverageSpans } from "./coverage.mjs?v=ee803bce3edf";
import { requireWholeCount } from "./units.mjs?v=ee803bce3edf";

/**
 * Stock left after each day, from day 0 (now) to the last day.
 *
 * The walk is the one coverSupply uses: a delivery that arrives on day N is
 * usable from day N + 1. Each day uses dailyUseEaches, or whatever is left
 * when that is less. Stock never goes under 0.
 *
 * :param onHandEaches: Eaches on hand now.
 * :param dailyUseEaches: Eaches used per day. Must be more than 0.
 * :param deliveries: [{ arrivalDays, eaches, label }, ...].
 * :param days: Last day to work out.
 * :return: [{ day, eaches, received }, ...], days + 1 rows. received lists the
 *   labels of deliveries that became usable that day.
 */
export function stockByDay({ onHandEaches, dailyUseEaches, deliveries, days }) {
  if (!(dailyUseEaches > 0)) {
    throw new Error("Daily use must be more than 0");
  }
  const lastDay = requireWholeCount(days);
  let eaches = requireWholeCount(onHandEaches);
  const rows = [{ day: 0, eaches, received: [] }];
  for (let day = 1; day <= lastDay; day += 1) {
    eaches = Math.max(0, eaches - dailyUseEaches);
    const received = [];
    for (const delivery of deliveries || []) {
      if (requireWholeCount(delivery.arrivalDays) + 1 !== day) continue;
      eaches += requireWholeCount(delivery.eaches);
      received.push(delivery.label || "");
    }
    rows.push({ day, eaches, received });
  }
  return rows;
}

/**
 * Share of the target that is covered, as a whole percent.
 *
 * Rounded to the nearest percent, with two exceptions so the gauge never
 * says more than is true: it shows 100 only when the target is met, and 0
 * only when nothing is covered.
 *
 * :param covered: Days covered.
 * :param target: Target days.
 * :return: Whole percent from 0 to 100.
 */
export function coveragePercent(covered, target) {
  if (!(target > 0) || !(covered > 0)) return 0;
  if (covered >= target) return 100;
  return Math.min(99, Math.max(1, Math.round((covered / target) * 100)));
}

/**
 * How many gauge segments to fill. Same exceptions as coveragePercent: the
 * gauge is full only at the target and empty only at 0.
 *
 * :param covered: Days covered.
 * :param target: Target days.
 * :param total: Number of segments in the gauge.
 * :return: Whole count from 0 to total.
 */
export function gaugeSegments(covered, target, total) {
  const count = requireWholeCount(total);
  if (!(target > 0) || !(covered > 0)) return 0;
  if (covered >= target) return count;
  return Math.min(count - 1, Math.max(1, Math.round((covered / target) * count)));
}

/**
 * The first day with the most stock in a stockByDay series.
 *
 * :param series: Rows from stockByDay.
 * :return: The row.
 */
export function peakStock(series) {
  return series.reduce((best, row) => (row.eaches > best.eaches ? row : best), series[0]);
}

/**
 * Cases needed to hold some eaches. A part case counts as one case.
 *
 * :param eaches: Eaches.
 * :param eachesPerCase: Eaches in one case.
 * :return: Whole cases.
 */
export function casesForEaches(eaches, eachesPerCase) {
  const size = requireWholeCount(eachesPerCase);
  if (size === 0) {
    throw new Error("Eaches per case must be more than 0");
  }
  return Math.ceil(requireWholeCount(eaches) / size);
}

/**
 * Coverage figures for one set of deliveries.
 *
 * :param scenario: { onHandEaches, dailyUseEaches, restockDay, targetDay }.
 * :param deliveries: [{ arrivalDays, eaches, label }, ...].
 * :return: { daysLeft, reachDay, daysAdded, coveredDays, percent, shortDays,
 *   daysBeforeRestock, series }. reachDay and daysLeft are rounded down.
 *   daysBeforeRestock is how many days stock runs out ahead of the restock
 *   day with no action, or 0.
 */
export function coverageFigures({ scenario, deliveries }) {
  const { onHandEaches, dailyUseEaches, restockDay, targetDay } = scenario;
  const before = coverSupply({ onHandEaches, dailyUseEaches, deliveries: [] });
  const after = coverSupply({ onHandEaches, dailyUseEaches, deliveries });
  const daysLeft = Math.floor(before.reach);
  const reachDay = Math.floor(after.reach);
  return {
    daysLeft,
    reachDay,
    daysAdded: reachDay - daysLeft,
    coveredDays: Math.min(daysLeft, targetDay),
    percent: coveragePercent(before.reach, targetDay),
    shortDays: Math.max(0, targetDay - reachDay),
    daysBeforeRestock: Math.max(0, restockDay - daysLeft),
    series: stockByDay({ onHandEaches, dailyUseEaches, deliveries, days: targetDay }),
  };
}

/**
 * Count the listed items that passed and did not pass the spec check.
 *
 * :param rows: Rows from supplierRows.
 * :return: { listed, passed, blocked, blockedItems }.
 */
export function specCounts(rows) {
  const blockedItems = rows.filter((row) => row.blocked).map((row) => row.itemId);
  return {
    listed: rows.length,
    passed: rows.length - blockedItems.length,
    blocked: blockedItems.length,
    blockedItems,
  };
}

/**
 * Entries whose text holds every word typed, in any order and any case.
 *
 * :param entries: [{ text, ... }, ...].
 * :param query: What the visitor typed.
 * :return: The matching entries in their given order. An empty query gives all.
 */
export function searchEntries(entries, query) {
  const words = String(query || "").toLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter((entry) => {
    const text = String(entry.text).toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/**
 * The items to show for each status. The list keeps its order, so rows do not
 * move when another item is picked. A current item past the cut takes the last
 * place. total is the full count.
 *
 * With rows set, at most that many items are shown in all: one from each
 * status first, then second ones from Critical down.
 *
 * :param items: [{ id, status, daysLeft, current }, ...].
 * :param most: Most items to show per status.
 * :param rows: Most items to show in all, or 0 for no limit.
 * :return: [{ status, total, items }] for critical, low and ok.
 */
export function watchGroups(items, most = 2, rows = 0) {
  const found = ["critical", "low", "ok"].map((status) => items.filter((item) => item.status === status));
  const take = found.map((list) => (rows ? 0 : Math.min(most, list.length)));
  let left = rows ? Math.min(rows, items.length) : 0;
  for (let limit = 1; limit <= most; limit += 1) {
    found.forEach((list, index) => {
      if (left > 0 && take[index] === limit - 1 && list.length >= limit) {
        take[index] += 1;
        left -= 1;
      }
    });
  }
  return ["critical", "low", "ok"].map((status, index) => {
    const list = found[index];
    const shown = list.slice(0, take[index]);
    const current = list.slice(take[index]).find((item) => item.current);
    if (current && shown.length) shown[shown.length - 1] = current;
    return { status, total: list.length, items: shown };
  });
}

// ---------- The selected day ----------
// The day picked on the bar is also the day the order is placed. Nothing
// counts as ordered before it, so each arrival is counted from that day. The
// regular restock happens on its own day whatever is ordered.

/**
 * The regular restock as a delivery. It is made-up sample data.
 *
 * :param scenario: { restockDay, restockEaches }.
 * :param label: Name shown when it comes in.
 * :return: One delivery, or none when the scenario has no restock size.
 */
export function restockDeliveries({ restockDay, restockEaches }, label = "Restock") {
  if (!(restockEaches > 0) || !Number.isInteger(restockDay) || restockDay < 0) return [];
  return [{ label, arrivalDays: restockDay, eaches: restockEaches }];
}

/** The same order placed on a later day: every arrival moves with it. */
export function orderOn(deliveries, day) {
  const start = requireWholeCount(day);
  return (deliveries || []).map((delivery) => ({ ...delivery, arrivalDays: requireWholeCount(delivery.arrivalDays) + start }));
}

/**
 * Stock and status for one item on a day, before anything ordered that day.
 *
 * The status is the days-left rule used today (3 days left or fewer is
 * Critical, then under 40% and under 70%), measured against the days still to
 * go to the same target. From the target day on, 1 day counts as still to go.
 *
 * :param scenario: { onHandEaches, dailyUseEaches, restockDay, restockEaches }.
 * :param targetDay: The item's target day.
 * :param day: The selected day.
 * :return: { eaches, daysLeft, goalDays, status }.
 */
export function itemOnDay({ scenario, targetDay, day }) {
  const { onHandEaches, dailyUseEaches } = scenario;
  const series = stockByDay({ onHandEaches, dailyUseEaches, deliveries: restockDeliveries(scenario), days: day });
  const eaches = series[day].eaches;
  const value = eaches / dailyUseEaches;
  const goalDays = Math.max(1, targetDay - day);
  return { eaches, daysLeft: Math.floor(value), goalDays, status: barStatus(value, goalDays, { daysLeft: true }) };
}

/** Last day on the trend: far enough to show an order placed on the target day come in. */
export function trendDays(targetDay, ...orders) {
  const slowest = Math.max(1, ...orders.flat().map((delivery) => delivery.arrivalDays));
  return targetDay + slowest + 2;
}

// Runs of whole days with no stock, from day 1 to lastDay.
function emptyDays(input, lastDay) {
  return coverageSpans({ ...input, targetDay: lastDay })
    .filter((span) => span.kind === "gap")
    .map((span) => [span.start, span.end]);
}

const dayCount = (runs) => runs.reduce((sum, [first, last]) => sum + last - first + 1, 0);

// What one order, placed on the selected day, leads to.
function outcome({ scenario, order, day, lastDay, restockLabel }) {
  const { onHandEaches, dailyUseEaches, targetDay } = scenario;
  const placed = orderOn(order, day);
  const all = [...placed, ...restockDeliveries(scenario, restockLabel)];
  const stock = { onHandEaches, dailyUseEaches };
  // Reach counts the stock on the selected day and the order only, never a
  // restock still to come. Stock already gone and nothing ordered: reach is
  // the last day there was stock.
  const series = stockByDay({ ...stock, deliveries: all, days: lastDay });
  const before = stockByDay({ ...stock, deliveries: restockDeliveries(scenario), days: day });
  let last = day;
  if (!order.length) while (last > 0 && before[last].eaches === 0 && before[last - 1].eaches === 0) last -= 1;
  const here = before[day].eaches;
  const reachDay = !order.length && here === 0
    ? last
    : day + Math.floor(coverSupply({ onHandEaches: here, dailyUseEaches, deliveries: order }).reach);
  const out = emptyDays({ ...stock, deliveries: all }, Math.max(targetDay, reachDay));
  // Days with no stock before the order runs out.
  const gapDays = out.reduce((sum, [first, last]) => sum + Math.max(0, Math.min(last, reachDay) - first + 1), 0);
  // Days with no stock still ahead of the selected day and before the order
  // arrives, restock counted. Only these make the plan Critical: days already
  // behind cannot be changed, and days after the order is used up are a
  // shortfall. With no order, every empty day ahead counts.
  const until = placed.length ? reachDay : lastDay;
  const aheadDays = out.reduce((sum, [first, last]) => sum + Math.max(0, Math.min(last, until) - Math.max(first, day + 1) + 1), 0);
  const reachStatus = aheadDays > 0 ? "critical" : reachDay >= targetDay ? "ok" : "low";
  return {
    series,
    reachDay,
    daysAdded: reachDay - Math.floor(onHandEaches / dailyUseEaches),
    out,
    outDays: dayCount(out),
    gapDays,
    aheadDays,
    shortDays: Math.max(0, targetDay - reachDay),
    reachStatus,
  };
}

/**
 * Everything the dashboard draws for the selected day, from one place, so no
 * two tiles can disagree. It reads the scenario and changes nothing.
 *
 * :param scenario: { onHandEaches, dailyUseEaches, restockDay, restockEaches, targetDay }.
 * :param plan: Plan deliveries, arrival counted from the order day.
 * :param transfer: In-house transfer deliveries, counted the same way.
 * :param day: The selected day, from 0 to the target day.
 * :param restockLabel: Name of the restock.
 * :return: { day, targetDay, lastDay, eaches, daysLeft, goalDays, coveredDays,
 *   percent, status, outAfter, none, plan, transfer }. outAfter is the day
 *   after which stock had run out, or null while there is stock.
 */
export function dayView({ scenario, plan = [], transfer = [], day, restockLabel, lastDay = trendDays(scenario.targetDay, plan, transfer) }) {
  const { targetDay, dailyUseEaches } = scenario;
  const here = itemOnDay({ scenario, targetDay, day });
  const paths = Object.fromEntries(Object.entries({ none: [], plan, transfer })
    .map(([name, order]) => [name, outcome({ scenario, order, day, lastDay, restockLabel })]));
  let outAfter = null;
  if (here.eaches === 0) {
    outAfter = day;
    while (outAfter > 0 && paths.none.series[outAfter - 1].eaches === 0) outAfter -= 1;
  }
  return {
    day,
    targetDay,
    lastDay,
    ...here,
    coveredDays: Math.min(here.daysLeft, here.goalDays),
    percent: coveragePercent(here.eaches / dailyUseEaches, here.goalDays),
    outAfter,
    ...paths,
  };
}

/**
 * The most stock on any day for any order day, so the trend keeps one scale.
 * orders gives each day its own order; order is the same one for every day.
 */
export function trendTop({ scenario, order = [], orders = () => order, lastDay = trendDays(scenario.targetDay, order) }) {
  let top = 1;
  for (let day = 0; day <= scenario.targetDay; day += 1) {
    const deliveries = [...orderOn(orders(day), day), ...restockDeliveries(scenario)];
    const series = stockByDay({ onHandEaches: scenario.onHandEaches, dailyUseEaches: scenario.dailyUseEaches, deliveries, days: lastDay });
    top = Math.max(top, peakStock(series).eaches);
  }
  return top;
}
