;(globalThis.deskBuilds ??= new Map()).set("shared/quote.mjs", "a69bef946a27");
// Supplier quote_by_spec. Pure catalog lookup: no match judgment.
// The supplier returns every listed item in the requested category and size.

import { ALLOWED_VALUES, CATEGORY_FIELDS, fieldsFor, requestValueAllowed } from "./spec-fields.mjs?v=a69bef946a27";
import { dateFromDayNumber } from "./dates.mjs?v=a69bef946a27";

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
 * Reject a quote request that is not exactly the fields of its category.
 * quoteInputSchema describes the same rule: its required list holds the fields
 * every category needs, and its description lists the fields per category.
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
    if (!requestValueAllowed(field, args[field], args.category)) {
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
 * :param args: The clinical fields of one category.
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
 * Fields that every category needs, in QUOTE_FIELDS order.
 *
 * :return: Field names.
 */
export function quoteRequiredFields() {
  const lists = Object.values(CATEGORY_FIELDS);
  return QUOTE_FIELDS.filter((field) => lists.every((fields) => fields.includes(field)));
}

/**
 * Say in words which fields each category needs.
 *
 * :return: One sentence per category.
 */
export function quoteFieldsByCategoryText() {
  return Object.entries(CATEGORY_FIELDS)
    .map(([category, fields]) => category + ": " + fields.join(", ") + ".")
    .join(" ");
}

/**
 * Input schema for quote_by_spec. Extra fields are rejected.
 *
 * The runtime accepts a small JSON Schema subset with no per-category rules,
 * so required holds only the fields every category needs. The description and
 * each field say which categories need the rest. requireQuoteArgs enforces it.
 *
 * :return: JSON Schema object.
 */
export function quoteInputSchema() {
  const properties = {};
  for (const field of QUOTE_FIELDS) {
    const categories = Object.entries(CATEGORY_FIELDS)
      .filter(([, fields]) => fields.includes(field))
      .map(([category]) => category);
    properties[field] = {
      type: "string",
      minLength: 1,
      maxLength: 40,
      enum: [...ALLOWED_VALUES[field]],
      description: "Spec field " + field + ". Needed for: " + categories.join(", ") + ".",
    };
  }
  return {
    type: "object",
    description: "Send exactly the spec fields of the category, and no others. "
      + quoteFieldsByCategoryText(),
    additionalProperties: false,
    required: quoteRequiredFields(),
    properties,
  };
}
