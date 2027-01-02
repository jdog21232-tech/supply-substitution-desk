;(globalThis.deskBuilds ??= new Map()).set("shared/plan.mjs", "949949f71eee");
// Ranking and supply plans. Pure module: gate, units, and coverage only.
// No page, network, or model calls. Money stays in whole cents.

import { coverSupply } from "./coverage.mjs?v=949949f71eee";
import { gateItem } from "./gate.mjs?v=949949f71eee";
import { casesToEaches, compareCostPerEach, requireWholeCount } from "./units.mjs?v=949949f71eee";

function itemKey(item) {
  return String(item.supplierId) + ":" + String(item.itemId);
}

function lineKey(line) {
  return String(line.supplierId) + ":" + String(line.itemId);
}

function scenarioTargetDay(scenario) {
  if (!scenario || scenario.restockDay == null || scenario.safetyMarginDays == null) {
    throw new Error("Scenario must include restockDay and safetyMarginDays");
  }
  return requireWholeCount(scenario.restockDay) + requireWholeCount(scenario.safetyMarginDays);
}

function itemCasesAvailable(item) {
  return requireWholeCount(item.casesAvailable);
}

function itemPriceCents(item) {
  return requireWholeCount(item.priceCentsPerCase);
}

function itemEaches(item, cases) {
  return casesToEaches(cases, item.eachesPerBox, item.boxesPerCase);
}

function deliveryFor(item, cases) {
  return {
    arrivalDays: item.arrivalDays,
    eaches: itemEaches(item, cases),
  };
}

function coverageFor(scenario, lines, itemsByKey) {
  const deliveries = lines
    .filter((line) => line.cases > 0)
    .map((line) => deliveryFor(itemsByKey.get(lineKey(line)), line.cases));
  return coverSupply({
    onHandEaches: scenario.onHandEaches,
    dailyUseEaches: scenario.dailyUseEaches,
    deliveries,
  });
}

function reachesTarget(coverage, targetDay) {
  return coverage.gap === 0 && Math.floor(coverage.reach) >= targetDay;
}

function shortMessage(reach, targetDay) {
  const shortBy = targetDay - Math.floor(reach);
  if (shortBy <= 0) {
    return null;
  }
  if (shortBy === 1) {
    return "Short of the target by 1 day";
  }
  return "Short of the target by " + shortBy + " days";
}

function totalCases(lines) {
  return lines.reduce((sum, line) => sum + line.cases, 0);
}

function totalCents(lines, itemsByKey) {
  return lines.reduce((sum, line) => {
    const item = itemsByKey.get(lineKey(line));
    return sum + line.cases * itemPriceCents(item);
  }, 0);
}

// Cases in a plan that come from items marked off contract. Items with no
// contract mark count as 0, so plans without contract data are unchanged.
function offContractCases(lines, itemsByKey) {
  return lines.reduce((sum, line) => (
    itemsByKey.get(lineKey(line)).onContract === false ? sum + line.cases : sum
  ), 0);
}

function planFromLines(scenario, lines, itemsByKey) {
  const coverage = coverageFor(scenario, lines, itemsByKey);
  return {
    lines: lines.filter((line) => line.cases > 0),
    totalCents: totalCents(lines, itemsByKey),
    reach: coverage.reach,
    gap: coverage.gap,
    cases: totalCases(lines),
    offContract: offContractCases(lines, itemsByKey),
  };
}

function betterSingle(candidate, current) {
  if (!current) {
    return true;
  }
  if (candidate.offContract !== current.offContract) {
    return candidate.offContract < current.offContract;
  }
  if (candidate.cases !== current.cases) {
    return candidate.cases < current.cases;
  }
  return candidate.totalCents < current.totalCents;
}

function betterSplit(candidate, current) {
  if (!current) {
    return true;
  }
  if (candidate.offContract !== current.offContract) {
    return candidate.offContract < current.offContract;
  }
  if (candidate.totalCents !== current.totalCents) {
    return candidate.totalCents < current.totalCents;
  }
  return candidate.cases < current.cases;
}

function betterFallback(candidate, current) {
  if (!current) {
    return true;
  }
  if (candidate.reach !== current.reach) {
    return candidate.reach > current.reach;
  }
  if (candidate.gap !== current.gap) {
    return candidate.gap < current.gap;
  }
  if (candidate.offContract !== current.offContract) {
    return candidate.offContract < current.offContract;
  }
  if (candidate.totalCents !== current.totalCents) {
    return candidate.totalCents < current.totalCents;
  }
  return candidate.cases < current.cases;
}

function excludedSuppliers(items, holds) {
  const excluded = new Set();
  for (const hold of holds || []) {
    if (!hold || !hold.expired) {
      continue;
    }
    for (const item of items) {
      if (item.itemId === hold.itemId && item.supplierId) {
        excluded.add(item.supplierId);
      }
    }
  }
  return excluded;
}

function passingItems(request, items, excluded) {
  const passing = [];
  for (const item of items) {
    if (excluded.has(item.supplierId)) {
      continue;
    }
    const gate = gateItem(request, item);
    if (gate.result === "blocked") {
      continue;
    }
    passing.push({ item, gate });
  }
  return passing;
}

function rankKey(entry, scenario, targetDay) {
  const item = entry.item;
  const fullCases = itemCasesAvailable(item);
  itemPriceCents(item);
  const coverage = coverSupply({
    onHandEaches: scenario.onHandEaches,
    dailyUseEaches: scenario.dailyUseEaches,
    deliveries: fullCases > 0 ? [deliveryFor(item, fullCases)] : [],
  });
  const inTime = fullCases > 0 && coverage.gap === 0;
  return {
    inTime: inTime ? 0 : 1,
    offContract: item.onContract === false ? 1 : 0,
    reachesTarget: inTime && reachesTarget(coverage, targetDay) ? 0 : 1,
    item,
    meetsAll: entry.gate.result === "meets_all_listed_specs" ? 0 : 1,
    arrivalDays: item.arrivalDays,
    itemId: item.itemId,
  };
}

function compareRank(left, right) {
  if (left.inTime !== right.inTime) {
    return left.inTime - right.inTime;
  }
  if (left.offContract !== right.offContract) {
    return left.offContract - right.offContract;
  }
  if (left.reachesTarget !== right.reachesTarget) {
    return left.reachesTarget - right.reachesTarget;
  }
  const cost = compareCostPerEach(left.item, right.item);
  if (cost !== 0) {
    return cost;
  }
  if (left.meetsAll !== right.meetsAll) {
    return left.meetsAll - right.meetsAll;
  }
  if (left.arrivalDays !== right.arrivalDays) {
    return left.arrivalDays - right.arrivalDays;
  }
  if (left.itemId < right.itemId) {
    return -1;
  }
  if (left.itemId > right.itemId) {
    return 1;
  }
  return 0;
}

function compareBlocked(left, right) {
  if (left.arrivalDays !== right.arrivalDays) {
    return left.arrivalDays - right.arrivalDays;
  }
  if (left.itemId < right.itemId) {
    return -1;
  }
  if (left.itemId > right.itemId) {
    return 1;
  }
  return 0;
}

/**
 * Rank catalog items that pass the gate, and list blocked items apart.
 *
 * :param request: Gate request.
 * :param scenario: Coverage scenario with restockDay and safetyMarginDays.
 * :param items: Catalog items with supplierId.
 * :return: { ranked, blocked }.
 */
export function rankCatalogItems({ request, scenario, items }) {
  const targetDay = scenarioTargetDay(scenario);
  const ranked = [];
  const blocked = [];

  for (const item of items) {
    const gate = gateItem(request, item);
    if (gate.result === "blocked") {
      blocked.push({
        itemId: item.itemId,
        rank: null,
        result: gate.result,
        reasons: gate.reasons,
        arrivalDays: item.arrivalDays,
      });
      continue;
    }
    ranked.push({ item, gate });
  }

  ranked.sort((left, right) => compareRank(
    rankKey(left, scenario, targetDay),
    rankKey(right, scenario, targetDay),
  ));
  blocked.sort(compareBlocked);

  return {
    ranked: ranked.map((entry, index) => ({
      itemId: entry.item.itemId,
      rank: index + 1,
      result: entry.gate.result,
      arrivalDays: entry.item.arrivalDays,
    })),
    blocked,
  };
}

function usablePassing(passing) {
  return passing
    .map((entry) => entry.item)
    .filter((item) => itemCasesAvailable(item) > 0);
}

function considerSingles(scenario, items, itemsByKey, targetDay) {
  let best = null;
  for (const item of items) {
    const available = itemCasesAvailable(item);
    for (let cases = 1; cases <= available; cases += 1) {
      const candidate = planFromLines(
        scenario,
        [{ itemId: item.itemId, supplierId: item.supplierId, cases }],
        itemsByKey,
      );
      if (!reachesTarget(candidate, targetDay)) {
        continue;
      }
      if (betterSingle(candidate, best)) {
        best = candidate;
      }
    }
  }
  return best;
}

function considerPairs(scenario, items, itemsByKey, targetDay) {
  let best = null;
  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) {
      const left = items[i];
      const right = items[j];
      if (left.supplierId === right.supplierId) {
        continue;
      }
      const leftAvailable = itemCasesAvailable(left);
      const rightAvailable = itemCasesAvailable(right);
      for (let leftCases = 1; leftCases <= leftAvailable; leftCases += 1) {
        for (let rightCases = 1; rightCases <= rightAvailable; rightCases += 1) {
          const candidate = planFromLines(
            scenario,
            [
              { itemId: left.itemId, supplierId: left.supplierId, cases: leftCases },
              { itemId: right.itemId, supplierId: right.supplierId, cases: rightCases },
            ],
            itemsByKey,
          );
          if (!reachesTarget(candidate, targetDay)) {
            continue;
          }
          if (betterSplit(candidate, best)) {
            best = candidate;
          }
        }
      }
    }
  }
  return best;
}

function considerFallback(scenario, items, itemsByKey) {
  let best = planFromLines(scenario, [], itemsByKey);
  if (best.gap !== 0) {
    best = null;
  }

  for (const item of items) {
    const available = itemCasesAvailable(item);
    for (let cases = 1; cases <= available; cases += 1) {
      const candidate = planFromLines(
        scenario,
        [{ itemId: item.itemId, supplierId: item.supplierId, cases }],
        itemsByKey,
      );
      if (candidate.gap !== 0) {
        continue;
      }
      if (betterFallback(candidate, best)) {
        best = candidate;
      }
    }
  }

  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) {
      const left = items[i];
      const right = items[j];
      if (left.supplierId === right.supplierId) {
        continue;
      }
      const leftAvailable = itemCasesAvailable(left);
      const rightAvailable = itemCasesAvailable(right);
      for (let leftCases = 1; leftCases <= leftAvailable; leftCases += 1) {
        for (let rightCases = 1; rightCases <= rightAvailable; rightCases += 1) {
          const candidate = planFromLines(
            scenario,
            [
              { itemId: left.itemId, supplierId: left.supplierId, cases: leftCases },
              { itemId: right.itemId, supplierId: right.supplierId, cases: rightCases },
            ],
            itemsByKey,
          );
          if (candidate.gap !== 0) {
            continue;
          }
          if (betterFallback(candidate, best)) {
            best = candidate;
          }
        }
      }
    }
  }

  return best || planFromLines(scenario, [], itemsByKey);
}

function publicPlan(plan, targetDay) {
  const met = plan.gap === 0 && Math.floor(plan.reach) >= targetDay;
  return {
    lines: plan.lines,
    totalCents: plan.totalCents,
    reach: plan.reach,
    gap: plan.gap,
    message: met ? null : shortMessage(plan.reach, targetDay),
  };
}

/**
 * Build a one-supplier or two-supplier plan from items that pass the gate.
 *
 * :param request: Gate request.
 * :param scenario: Coverage scenario with restockDay and safetyMarginDays.
 * :param items: Catalog items with supplierId.
 * :param holds: Optional [{ itemId, cases, expired }].
 * :return: { lines, totalCents, reach, gap, message }.
 */
export function buildSupplyPlan({ request, scenario, items, holds }) {
  const targetDay = scenarioTargetDay(scenario);
  const onHand = coverSupply({
    onHandEaches: scenario.onHandEaches,
    dailyUseEaches: scenario.dailyUseEaches,
    deliveries: [],
  });
  if (reachesTarget(onHand, targetDay)) {
    return publicPlan({
      lines: [],
      totalCents: 0,
      reach: onHand.reach,
      gap: onHand.gap,
    }, targetDay);
  }

  const excluded = excludedSuppliers(items, holds);
  const passing = usablePassing(passingItems(request, items, excluded));
  const itemsByKey = new Map(items.map((item) => [itemKey(item), item]));

  const single = considerSingles(scenario, passing, itemsByKey, targetDay);
  if (single && single.offContract === 0) {
    return publicPlan(single, targetDay);
  }

  // One supplier is simpler, but two win when that keeps more on contract.
  const split = considerPairs(scenario, passing, itemsByKey, targetDay);
  if (single && (!split || single.offContract <= split.offContract)) {
    return publicPlan(single, targetDay);
  }
  if (split) {
    return publicPlan(split, targetDay);
  }

  return publicPlan(considerFallback(scenario, passing, itemsByKey), targetDay);
}
