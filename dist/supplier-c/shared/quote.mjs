// Supplier quote_by_spec. Pure catalog lookup: no match judgment.
// The supplier returns every listed item in the requested category and size.

import { fieldsFor, requestValueAllowed } from "./spec-fields.mjs";
import { dateFromDayNumber } from "./dates.mjs";

export const QUOTE_FIELDS = [
  "category",
  "latex",
  "sterility",
  "singleUse",
  "material",
  "grade",
  "powder",
  "size",
  "contents",
  "preservative",
  "level",
  "fastener",
  "fluidResistant",
  "adhesiveBorder",
];

/**
 * Local calendar date as YYYY-MM-DD.
 *
 * :param now: Clock value.
 * :return: Today's calendar date.
 */
export function localToday(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

/**
 * Reject a quote request that is not exactly the eight clinical fields.
 *
 * :param args: Candidate arguments.
 * :return: The same object when it is valid.
 */
export function requireQuoteArgs(args) {
  if (!args || typeof args !== "object" || Array.isArray(args)) {
    throw new Error("Invalid arguments.");
  }
  for (const key of Object.keys(args)) {
    if (!QUOTE_FIELDS.includes(key)) {
      throw new Error("Unexpected arguments." + key + ".");
    }
  }
  const needed = fieldsFor(args.category);
  for (const field of needed) {
    if (!Object.hasOwn(args, field)) {
      throw new Error("Missing arguments." + field + ".");
    }
    if (!requestValueAllowed(field, args[field])) {
      throw new Error("Invalid arguments." + field + ".");
    }
  }
  for (const key of Object.keys(args)) {
    if (!needed.includes(key)) {
      throw new Error("Unexpected arguments." + key + ".");
    }
  }
  return args;
}

function quoteItem(item, today) {
  const spec = {};
  for (const field of fieldsFor(item.spec.category)) {
    spec[field] = item.spec[field];
  }
  return {
    itemId: item.itemId,
    name: item.name,
    spec,
    color: item.color,
    eachesPerBox: item.eachesPerBox,
    boxesPerCase: item.boxesPerCase,
    casesAvailable: item.casesAvailable,
    priceCentsPerCase: item.priceCentsPerCase,
    arrivalDays: item.arrivalDays,
    arrivalDate: dateFromDayNumber(today, item.arrivalDays),
  };
}

/**
 * Return every catalog item in the requested category and size.
 *
 * :param args: The eight clinical fields.
 * :param catalog: Supplier catalog with supplierId and items.
 * :param options: Optional today and now values.
 * :return: Quote answer with supplierId, quotedAt and items.
 */
export function quoteBySpec(args, catalog, options = {}) {
  const request = requireQuoteArgs(args);
  const now = options.now || new Date();
  const today = options.today || localToday(now);
  const items = (catalog.items || [])
    .filter((item) => item.spec.category === request.category && item.spec.size === request.size)
    .map((item) => quoteItem(item, today));
  return {
    supplierId: catalog.supplierId,
    quotedAt: now.toISOString(),
    items,
  };
}

/**
 * Input schema for quote_by_spec. Extra fields are rejected.
 *
 * :return: JSON Schema object.
 */
export function quoteInputSchema() {
  const properties = {};
  for (const field of QUOTE_FIELDS) {
    properties[field] = {
      type: "string",
      minLength: 1,
      maxLength: 40,
      description: "Spec field " + field + ".",
    };
  }
  return {
    type: "object",
    additionalProperties: false,
    required: ["category", "size"],
    properties,
  };
}
