;(globalThis.deskBuilds ??= new Map()).set("shared/plan-cost.mjs", "dc5c08babf25");
// Plan cost against the usual price. Pure module: whole cents only.
// "Same count at the usual price" is the plan's case count times the usual
// price per case. No division happens here, so nothing is rounded.

import { requireWholeCount } from "./units.mjs?v=dc5c08babf25";

/**
 * Compare a plan's total with the same case count at the usual price.
 *
 * :param plan: Plan with lines [{ cases }, ...] and totalCents.
 * :param usualPriceCentsPerCase: Usual price for one case, in whole cents.
 * :return: { cases, totalCents, usualCents, deltaCents, direction }.
 *   deltaCents is totalCents minus usualCents. direction is "none" when the
 *   plan has no lines, otherwise "more", "less" or "same".
 */
export function planCostDelta(plan, usualPriceCentsPerCase) {
  const lines = Array.isArray(plan && plan.lines) ? plan.lines : [];
  const cases = lines.reduce((sum, line) => sum + requireWholeCount(line.cases), 0);
  const totalCents = lines.length ? requireWholeCount(plan.totalCents) : 0;
  const usualCents = cases * requireWholeCount(usualPriceCentsPerCase);
  const deltaCents = totalCents - usualCents;
  let direction = "same";
  if (lines.length === 0) {
    direction = "none";
  } else if (deltaCents > 0) {
    direction = "more";
  } else if (deltaCents < 0) {
    direction = "less";
  }
  return { cases, totalCents, usualCents, deltaCents, direction };
}
