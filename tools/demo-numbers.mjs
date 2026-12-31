// Print the section 2.6 coverage table from the sample catalog and scenarios.
// Uses the gate, units, coverage, and plan modules.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { coverSupply, displayReachDay } from "../shared/coverage.mjs";
import { gateItem } from "../shared/gate.mjs";
import {
  fieldsFor,
  SAMPLE_LINE,
  supplierValueAllowed,
} from "../shared/spec-fields.mjs";
import { casesToEaches } from "../shared/units.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function readJson(relative) {
  return JSON.parse(await readFile(path.join(ROOT, relative), "utf8"));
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

function requestFromPreset(preset) {
  return {
    spec: { ...preset.regularItem.spec },
    color: preset.regularItem.color,
    eachesPerBox: preset.regularItem.eachesPerBox,
    boxesPerCase: preset.regularItem.boxesPerCase,
  };
}

function assertCatalog(catalog) {
  if (catalog.sampleLine !== SAMPLE_LINE) {
    throw new Error(`${catalog.supplierId}: sample line does not match the fixed sample line.`);
  }
  for (const item of catalog.items) {
    for (const field of fieldsFor(item.spec.category)) {
      if (!supplierValueAllowed(field, item.spec[field])) {
        throw new Error(`${item.itemId}: ${field} is not an allowed sample value.`);
      }
    }
  }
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
  return `| ${label} | ${displayAdds(startReach, result.reach)} | ${displayReachDay(result.reach)} | ${gap} | ${target} |`;
}

function deliveryFrom(item, cases) {
  return {
    arrivalDays: item.arrivalDays,
    eaches: casesToEaches(cases, item.eachesPerBox, item.boxesPerCase),
  };
}

function coverage(scenario, deliveries) {
  return coverSupply({
    onHandEaches: scenario.onHandEaches,
    dailyUseEaches: scenario.dailyUseEaches,
    deliveries,
  });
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
  const request = requestFromPreset(scenario);
  const startReach = scenario.onHandEaches / scenario.dailyUseEaches;
  const itemA = itemById(catalogs, "A-101");
  const itemB = itemById(catalogs, "B-101");
  const itemC = itemById(catalogs, "C-101");
  const gateB = gateItem(request, itemB);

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
    row("Supplier B, 20 cases", startReach, onlyB, scenario.targetDay, gateB.result !== "blocked"),
  ];
  process.stdout.write(`${lines.join("\n")}\n`);
}

await main();
