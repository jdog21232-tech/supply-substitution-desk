;(globalThis.deskBuilds ??= new Map()).set("shared/coverage.mjs", "456258d3884e");
// Coverage arithmetic. Pure module: no page or network access.
// A delivery can be used from the morning after it arrives.

import { requireWholeCount } from "./units.mjs?v=456258d3884e";

/**
 * Compute reach and gap for on-hand stock plus deliveries.
 *
 * :param onHandEaches: Eaches already on hand.
 * :param dailyUseEaches: Eaches used per day. Must be more than 0.
 * :param deliveries: [{ arrivalDays, eaches }, ...].
 * :return: { reach, gap } in days.
 */
export function coverSupply({ onHandEaches, dailyUseEaches, deliveries }) {
  if (!(dailyUseEaches > 0)) {
    throw new Error("Daily use must be more than 0");
  }

  const onHand = requireWholeCount(onHandEaches);
  let reach = onHand / dailyUseEaches;
  let gap = 0;
  const ordered = [...(deliveries || [])].sort(
    (left, right) => requireWholeCount(left.arrivalDays) - requireWholeCount(right.arrivalDays),
  );

  for (const delivery of ordered) {
    const arrivalDays = requireWholeCount(delivery.arrivalDays);
    const eaches = requireWholeCount(delivery.eaches);
    const usable = arrivalDays + 1;
    if (usable > reach) {
      gap += usable - reach;
      reach = usable;
    }
    reach += eaches / dailyUseEaches;
  }

  return { reach, gap };
}

/**
 * Show reach as a whole day, rounded down.
 *
 * :param reach: Reach in days.
 * :return: A string such as "day 8".
 */
export function displayReachDay(reach) {
  return "day " + Math.floor(reach);
}

/**
 * Split days 1 to targetDay into whole-day spans, one per source.
 *
 * Uses the same walk as coverSupply, so the spans and the reach and gap agree.
 * Day N is the Nth day from today: it runs from time N - 1 to time N.
 * A span from time s to time e is shown as days floor(s) + 1 to floor(e).
 * A day that stock only partly covers belongs to what follows it: the next
 * delivery, or "Not covered" when the next delivery is not usable yet.
 * The morning-after rule keeps the whole usable day inside the gap: on hand
 * for 1 day and a delivery that arrives on day 2 gives a gap of days 2 and 3,
 * and the delivery covers from day 4.
 *
 * :param onHandEaches: Eaches already on hand.
 * :param dailyUseEaches: Eaches used per day. Must be more than 0.
 * :param deliveries: [{ arrivalDays, eaches, ... }, ...]. Extra keys are kept.
 * :param targetDay: Last day to show.
 * :return: [{ kind, start, end, delivery }, ...] with kind onhand, delivery or gap.
 */
export function coverageSpans({ onHandEaches, dailyUseEaches, deliveries, targetDay }) {
  if (!(dailyUseEaches > 0)) {
    throw new Error("Daily use must be more than 0");
  }
  const lastDay = requireWholeCount(targetDay);
  const spans = [];
  let day = 0;
  const push = (kind, throughDay, delivery = null) => {
    const end = Math.min(throughDay, lastDay);
    if (end > day) {
      spans.push({ kind, start: day + 1, end, delivery });
      day = end;
    }
  };

  let reach = requireWholeCount(onHandEaches) / dailyUseEaches;
  push("onhand", Math.floor(reach));
  const ordered = [...(deliveries || [])].sort(
    (left, right) => requireWholeCount(left.arrivalDays) - requireWholeCount(right.arrivalDays),
  );
  for (const delivery of ordered) {
    const usable = requireWholeCount(delivery.arrivalDays) + 1;
    if (usable > reach) {
      push("gap", usable);
      reach = usable;
    }
    reach += requireWholeCount(delivery.eaches) / dailyUseEaches;
    push("delivery", Math.floor(reach), delivery);
  }
  push("gap", lastDay);
  return spans;
}
