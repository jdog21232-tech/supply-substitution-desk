// Ranking and supply plans. Pure module: gate, units, and coverage only.
// No page, network, or model calls. Money stays in whole cents.

import { coverSupply } from "./coverage.mjs";
import { gateItem } from "./gate.mjs";
import { casesToEaches, compareCostPerEach } from "./units.mjs";

function itemEaches(item, cases) {
  return casesToEaches(cases, item.eachesPerBox, item.boxesPerCase);
}

function deliveryFor(item, cases) {
  return {
    arrivalDays: item.arrivalDays,
    eaches: itemEaches(item, cases),
  };
}

function coverageFor(scenario, lines, itemsById) {
  const deliveries = lines
    .filter((line) => line.cases > 0)
    .map((line) => deliveryFor(itemsById.get(line.itemId), line.cases));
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

function totalCents(lines, itemsById) {
  return lines.reduce((sum, line) => {
    const item = itemsById.get(line.itemId);
    return sum + line.cases * item.priceCentsPerCase;
  }, 0);
}

function planFromLines(scenario, lines, itemsById) {
  const coverage = coverageFor(scenario, lines, itemsById);
  return {
    lines: lines.filter((line) => line.cases > 0),
    totalCents: totalCents(lines, itemsById),
    reach: coverage.reach,
    gap: coverage.gap,
    cases: totalCases(lines),
  };
}

function betterSingle(candidate, current) {
  if (!current) {
    return true;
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
  if (candidate.totalCents !== current.totalCents) {
    return candidate.totalCents < current.totalCents;
  }
  return candidate.cases < current.cases;
}

function excludedSuppliers(items, holds) {
  const itemsById = new Map(items.map((item) => [item.itemId, item]));
  const excluded = new Set();
  for (const hold of holds || []) {
    if (!hold || !hold.expired) {
      continue;
    }
    const held = itemsById.get(hold.itemId);
    if (held && held.supplierId) {
      excluded.add(held.supplierId);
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

function rankKey(entry, scenario) {
  const item = entry.item;
  const fullCases = Number.isInteger(item.casesAvailable) ? item.casesAvailable : 0;
  const coverage = coverSupply({
    onHandEaches: scenario.onHandEaches,
    dailyUseEaches: scenario.dailyUseEaches,
    deliveries: fullCases > 0 ? [deliveryFor(item, fullCases)] : [],
  });
  return {
    inTime: coverage.gap === 0 ? 0 : 1,
    reachesTarget: reachesTarget(coverage, scenario.targetDay) ? 0 : 1,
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
 * :param scenario: Coverage scenario with targetDay.
 * :param items: Catalog items with supplierId.
 * :return: { ranked, blocked }.
 */
export function rankCatalogItems({ request, scenario, items }) {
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
    rankKey(left, scenario),
    rankKey(right, scenario),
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
    .filter((item) => Number.isInteger(item.casesAvailable) && item.casesAvailable > 0);
}

function considerSingles(scenario, items, itemsById) {
  let best = null;
  for (const item of items) {
    for (let cases = 1; cases <= item.casesAvailable; cases += 1) {
      const candidate = planFromLines(
        scenario,
        [{ itemId: item.itemId, supplierId: item.supplierId, cases }],
        itemsById,
      );
      if (!reachesTarget(candidate, scenario.targetDay)) {
        continue;
      }
      if (betterSingle(candidate, best)) {
        best = candidate;
      }
    }
  }
  return best;
}

function considerPairs(scenario, items, itemsById) {
  let best = null;
  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) {
      const left = items[i];
      const right = items[j];
      if (left.supplierId === right.supplierId) {
        continue;
      }
      for (let leftCases = 1; leftCases <= left.casesAvailable; leftCases += 1) {
        for (let rightCases = 1; rightCases <= right.casesAvailable; rightCases += 1) {
          const candidate = planFromLines(
            scenario,
            [
              { itemId: left.itemId, supplierId: left.supplierId, cases: leftCases },
              { itemId: right.itemId, supplierId: right.supplierId, cases: rightCases },
            ],
            itemsById,
          );
          if (!reachesTarget(candidate, scenario.targetDay)) {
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

function considerFallback(scenario, items, itemsById) {
  let best = planFromLines(scenario, [], itemsById);
  if (best.gap !== 0) {
    best = null;
  }

  for (const item of items) {
    for (let cases = 1; cases <= item.casesAvailable; cases += 1) {
      const candidate = planFromLines(
        scenario,
        [{ itemId: item.itemId, supplierId: item.supplierId, cases }],
        itemsById,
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
      for (let leftCases = 1; leftCases <= left.casesAvailable; leftCases += 1) {
        for (let rightCases = 1; rightCases <= right.casesAvailable; rightCases += 1) {
          const candidate = planFromLines(
            scenario,
            [
              { itemId: left.itemId, supplierId: left.supplierId, cases: leftCases },
              { itemId: right.itemId, supplierId: right.supplierId, cases: rightCases },
            ],
            itemsById,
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

  return best || planFromLines(scenario, [], itemsById);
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
 * :param scenario: Coverage scenario with targetDay.
 * :param items: Catalog items with supplierId.
 * :param holds: Optional [{ itemId, cases, expired }].
 * :return: { lines, totalCents, reach, gap, message }.
 */
export function buildSupplyPlan({ request, scenario, items, holds }) {
  const excluded = excludedSuppliers(items, holds);
  const passing = usablePassing(passingItems(request, items, excluded));
  const itemsById = new Map(items.map((item) => [item.itemId, item]));

  const single = considerSingles(scenario, passing, itemsById);
  if (single) {
    return publicPlan(single, scenario.targetDay);
  }

  const split = considerPairs(scenario, passing, itemsById);
  if (split) {
    return publicPlan(split, scenario.targetDay);
  }

  return publicPlan(considerFallback(scenario, passing, itemsById), scenario.targetDay);
}
