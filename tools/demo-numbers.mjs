// Print the section 2.6 coverage table from the sample catalog and scenarios.
//
// Temporary T09 helper. Gate, coverage and plan modules belong to T12 and T13.
// This file keeps only the arithmetic those later modules will own.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CLINICAL_FIELDS,
  SAMPLE_LINE,
  supplierValueAllowed,
} from "../shared/spec-fields.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function readJson(relative) {
  return JSON.parse(await readFile(path.join(ROOT, relative), "utf8"));
}

function eachesPerCase(item) {
  return item.eachesPerBox * item.boxesPerCase;
}

function itemById(catalogs, itemId) {
  for (const catalog of catalogs) {
    for (const item of catalog.items) {
      if (item.itemId === itemId) {
        return { ...item, supplierId: catalog.supplierId };
      }
    }
  }
  throw new Error(`Missing sample item ${itemId}`);
}

function assertCatalog(catalog) {
  if (catalog.sampleLine !== SAMPLE_LINE) {
    throw new Error(`${catalog.supplierId}: sample line does not match the fixed sample line.`);
  }
  for (const item of catalog.items) {
    for (const field of CLINICAL_FIELDS) {
      if (!supplierValueAllowed(field, item.spec[field])) {
        throw new Error(`${item.itemId}: ${field} is not an allowed sample value.`);
      }
    }
  }
}

// Temporary coverage math for T09. T13 replaces this with shared/coverage.mjs.
function coverage(scenario, deliveries) {
  let reach = scenario.onHandEaches / scenario.dailyUseEaches;
  let gap = 0;
  const ordered = [...deliveries].sort((left, right) => left.arrivalDays - right.arrivalDays);
  for (const delivery of ordered) {
    const usable = delivery.arrivalDays + 1;
    if (usable > reach) {
      gap += usable - reach;
      reach = usable;
    }
    reach += delivery.eaches / scenario.dailyUseEaches;
  }
  return { reach, gap };
}

function displayDay(reach) {
  return `day ${Math.floor(reach)}`;
}

function displayGap(gap) {
  if (gap === 0) {
    return "none";
  }
  return String(gap);
}

function displayAdds(startReach, reach) {
  const added = Math.floor(reach) - Math.floor(startReach);
  if (added === 0) {
    return "0";
  }
  return `${added} days`;
}

function reachesTarget(reach, targetDay) {
  return Math.floor(reach) >= targetDay ? "yes" : "no";
}

function row(label, startReach, result, targetDay, offered) {
  const gap = label === "No action" ? "" : displayGap(result.gap);
  const target = offered ? reachesTarget(result.reach, targetDay) : "not offered, blocked";
  return `| ${label} | ${displayAdds(startReach, result.reach)} | ${displayDay(result.reach)} | ${gap} | ${target} |`;
}

function deliveryFrom(item, cases) {
  return {
    arrivalDays: item.arrivalDays,
    eaches: cases * eachesPerCase(item),
  };
}

async function main() {
  const scenarios = await readJson("data/scenarios.json");
  const catalogs = await Promise.all([
    readJson("data/suppliers/a.json"),
    readJson("data/suppliers/b.json"),
    readJson("data/suppliers/c.json"),
  ]);
  if (scenarios.sampleLine !== SAMPLE_LINE) {
    throw new Error("scenarios.json sample line does not match the fixed sample line.");
  }
  for (const catalog of catalogs) {
    assertCatalog(catalog);
  }

  const scenario = scenarios.presets.M;
  const startReach = scenario.onHandEaches / scenario.dailyUseEaches;
  const itemA = itemById(catalogs, "A-101");
  const itemB = itemById(catalogs, "B-101");
  const itemC = itemById(catalogs, "C-101");

  const none = coverage(scenario, []);
  const onlyA = coverage(scenario, [deliveryFrom(itemA, 5)]);
  const onlyC = coverage(scenario, [deliveryFrom(itemC, 3)]);
  const both = coverage(scenario, [deliveryFrom(itemA, 5), deliveryFrom(itemC, 3)]);
  const onlyB = coverage(scenario, [deliveryFrom(itemB, 20)]);

  const lines = [
    "| Size M | Adds | Reaches | Gap | Reaches day 15 |",
    "|---|---|---|---|---|",
    row("No action", startReach, none, scenario.targetDay, true),
    row("Supplier A alone, 5 cases", startReach, onlyA, scenario.targetDay, true),
    row("Supplier C alone, 3 cases", startReach, onlyC, scenario.targetDay, true),
    row("A and C together", startReach, both, scenario.targetDay, true),
    row("Supplier B, 20 cases", startReach, onlyB, scenario.targetDay, false),
  ];
  process.stdout.write(`${lines.join("\n")}\n`);
}

await main();
