// Dashboard arithmetic. Pure module: no page or network access.
// Every number the dashboard draws that is not already a plan, quote or
// scenario value is worked out here, so the tests can assert it exactly.

import { coverSupply } from "./coverage.mjs";
import { requireWholeCount } from "./units.mjs";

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
 * The one or two items to show for each status. The list keeps its order, so
 * rows do not move when another item is picked. A current item past the cut
 * takes the last place. total is the full count.
 *
 * :param items: [{ id, status, daysLeft, current }, ...].
 * :param most: Most items to show per status.
 * :return: [{ status, total, items }] for critical, low and ok.
 */
export function watchGroups(items, most = 2) {
  return ["critical", "low", "ok"].map((status) => {
    const found = items.filter((item) => item.status === status);
    const shown = found.slice(0, most);
    const current = found.slice(most).find((item) => item.current);
    if (current) shown[most - 1] = current;
    return { status, total: found.length, items: shown };
  });
}
