// Sample catalog and scenario loaders for the T11 core tests.
// Paths point at the data files already on main.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { ROOT } from "./core-load.mjs";

export function clone(value) {
  return structuredClone(value);
}

async function readJson(relative) {
  return JSON.parse(await readFile(path.join(ROOT, relative), "utf8"));
}

export async function loadSampleData() {
  const scenarios = await readJson("data/scenarios.json");
  const catalogs = await Promise.all([
    readJson("data/suppliers/a.json"),
    readJson("data/suppliers/b.json"),
    readJson("data/suppliers/c.json"),
  ]);
  return { scenarios, catalogs };
}

export function requestFromPreset(preset) {
  return {
    spec: clone(preset.regularItem.spec),
    color: preset.regularItem.color,
    eachesPerBox: preset.regularItem.eachesPerBox,
    boxesPerCase: preset.regularItem.boxesPerCase,
  };
}

export function scenarioFromPreset(preset) {
  return {
    onHandEaches: preset.onHandEaches,
    dailyUseEaches: preset.dailyUseEaches,
    restockDay: preset.restockDay,
    safetyMarginDays: preset.safetyMarginDays,
    targetDay: preset.targetDay,
    usualPriceCentsPerCase: preset.usualPriceCentsPerCase,
  };
}

export function catalogItems(catalogs) {
  const items = [];
  for (const catalog of catalogs) {
    for (const item of catalog.items) {
      items.push({ ...clone(item), supplierId: catalog.supplierId });
    }
  }
  return items;
}

export function itemsForSize(catalogs, size) {
  return catalogItems(catalogs).filter((item) => item.spec.size === size);
}

export function itemById(catalogs, itemId) {
  const found = catalogItems(catalogs).find((item) => item.itemId === itemId);
  if (!found) {
    throw new Error("Missing sample item " + itemId);
  }
  return found;
}

export function eachesPerCase(item) {
  return item.eachesPerBox * item.boxesPerCase;
}

export function reasonField(reason) {
  return typeof reason === "string" ? reason : reason.field;
}

export function reasonText(reason) {
  return typeof reason === "string" ? reason : reason.text;
}

export function allReasonText(result) {
  return (result.reasons || []).map(reasonText).join(" | ");
}

export function planLines(plan) {
  if (!plan) return [];
  return plan.lines || plan.items || [];
}

export function lineCases(plan, itemId) {
  const line = planLines(plan).find((entry) => entry.itemId === itemId);
  return line ? line.cases : 0;
}

export function dollarsFromCents(cents) {
  const sign = cents < 0 ? "-" : "";
  const absolute = Math.abs(cents);
  const whole = Math.floor(absolute / 100);
  const fraction = String(absolute % 100).padStart(2, "0");
  return sign + "$" + whole.toLocaleString("en-US") + "." + fraction;
}
