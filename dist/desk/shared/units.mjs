;(globalThis.deskBuilds ??= new Map()).set("shared/units.mjs", "5699a234c3a6");
// Units and money. Pure module: whole counts and whole cents only.
// eachesPerCase is eachesPerBox times boxesPerCase, calculated here.

/**
 * Return the value when it is a whole count of 0 or more.
 *
 * :param value: Candidate count.
 * :return: The same whole number.
 */
export function requireWholeCount(value) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new Error("Count must be a whole number of 0 or more");
  }
  return value;
}

/**
 * Convert whole cases into eaches.
 *
 * :param cases: Case count.
 * :param eachesPerBox: Eaches in one box.
 * :param boxesPerCase: Boxes in one case.
 * :return: Whole eaches.
 */
export function casesToEaches(cases, eachesPerBox, boxesPerCase) {
  return requireWholeCount(cases) * requireWholeCount(eachesPerBox) * requireWholeCount(boxesPerCase);
}

/**
 * Format cost per each as dollars with four decimal places.
 *
 * :param priceCentsPerCase: Whole cents for one case.
 * :param eachesPerCase: Eaches in one case.
 * :return: A string such as "$0.0920".
 */
export function formatCostPerEach(priceCentsPerCase, eachesPerCase) {
  const cents = requireWholeCount(priceCentsPerCase);
  const eaches = requireWholeCount(eachesPerCase);
  if (eaches === 0) {
    throw new Error("Eaches per case must be more than 0");
  }
  const tenThousandths = Math.round((cents * 100) / eaches);
  const whole = Math.floor(tenThousandths / 10000);
  const fraction = String(tenThousandths % 10000).padStart(4, "0");
  return "$" + whole + "." + fraction;
}

/**
 * Format whole cents as dollars with thousands separators.
 *
 * :param cents: Whole cents. May be negative.
 * :return: A string such as "$1,030.00".
 */
export function formatDollarsFromCents(cents) {
  if (typeof cents !== "number" || !Number.isInteger(cents)) {
    throw new Error("Money must be whole cents");
  }
  const sign = cents < 0 ? "-" : "";
  const absolute = Math.abs(cents);
  const whole = Math.floor(absolute / 100);
  const fraction = String(absolute % 100).padStart(2, "0");
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return sign + "$" + grouped + "." + fraction;
}

function eachesPerCaseOf(side) {
  return requireWholeCount(side.eachesPerBox) * requireWholeCount(side.boxesPerCase);
}

/**
 * Compare cost per each with whole-number cross-multiplication.
 *
 * :param left: { priceCentsPerCase, eachesPerBox, boxesPerCase }.
 * :param right: Same shape as left.
 * :return: Negative when left is cheaper, 0 when equal, positive otherwise.
 */
export function compareCostPerEach(left, right) {
  const leftCross = requireWholeCount(left.priceCentsPerCase) * eachesPerCaseOf(right);
  const rightCross = requireWholeCount(right.priceCentsPerCase) * eachesPerCaseOf(left);
  return leftCross - rightCross;
}
