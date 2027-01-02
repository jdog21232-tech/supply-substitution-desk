;(globalThis.deskBuilds ??= new Map()).set("shared/inhouse.mjs", "73c1146038ba");
// In-house transfer coverage from sample internal sites.
// This math is separate from the supplier plan.

import { coverSupply } from "./coverage.mjs?v=73c1146038ba";
import { casesToEaches } from "./units.mjs?v=73c1146038ba";

/**
 * Convert a transfer time in hours to an arrival day.
 * A transfer of 24 hours or less arrives on day 1.
 *
 * :param hours: Whole hours.
 * :return: Arrival day.
 */
export function transferArrivalDays(hours) {
  return Math.max(1, Math.ceil(Number(hours) / 24));
}

/**
 * Find the internal site whose transfer reaches furthest.
 *
 * :param sites: Sample internal sites for the current scenario.
 * :param scenario: { onHandEaches, dailyUseEaches, targetDay, eachesPerBox, boxesPerCase }.
 * :return: { siteId, cases, reachDay, coversTarget, gap }.
 */
export function inHouseCover({ sites, scenario }) {
  let best = null;
  for (const site of sites || []) {
    const covered = coverSupply({
      onHandEaches: scenario.onHandEaches,
      dailyUseEaches: scenario.dailyUseEaches,
      deliveries: [{
        arrivalDays: transferArrivalDays(site.transferHours),
        eaches: casesToEaches(site.cases, scenario.eachesPerBox, scenario.boxesPerCase),
      }],
    });
    const reachDay = Math.floor(covered.reach);
    const candidate = {
      siteId: site.id,
      nameKey: site.nameKey,
      cases: site.cases,
      reachDay,
      gap: covered.gap,
      coversTarget: covered.gap === 0 && reachDay >= scenario.targetDay,
    };
    if (!best || candidate.reachDay > best.reachDay || (candidate.reachDay === best.reachDay && candidate.cases > best.cases)) {
      best = candidate;
    }
  }
  return best;
}
