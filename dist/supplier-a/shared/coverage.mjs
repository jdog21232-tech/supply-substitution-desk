// Coverage arithmetic. Pure module: no page or network access.
// A delivery can be used from the morning after it arrives.

import { requireWholeCount } from "./units.mjs";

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
