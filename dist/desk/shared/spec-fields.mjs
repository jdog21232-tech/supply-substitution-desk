;(globalThis.deskBuilds ??= new Map()).set("shared/spec-fields.mjs", "5699a234c3a6");
// Clinical and nonclinical field lists for the sample catalog, gate, request
// text and labels. Later tasks read these lists. This file holds no page logic.

export const SAMPLE_LINE =
  "Sample data. No patient data. This tool compares listed specifications. It does not decide clinical equivalence.";

export const NOT_STATED = "not_stated";

export const CLINICAL_FIELDS = [
  "category",
  "latex",
  "sterility",
  "singleUse",
  "material",
  "grade",
  "powder",
  "size",
];

export const NONCLINICAL_FIELDS = ["color", "eachesPerBox"];

export const CATEGORY_FIELDS = {
  exam_glove: ["category", "latex", "sterility", "singleUse", "material", "grade", "powder", "size"],
  iv_start_kit: ["category", "sterility", "latex", "singleUse", "contents", "size"],
  saline_flush: ["category", "size", "sterility", "latex", "singleUse", "preservative"],
  surgical_mask: ["category", "level", "fastener", "fluidResistant", "latex", "size"],
  wound_dressing: ["category", "material", "size", "sterility", "adhesiveBorder", "latex"],
};

export const ALLOWED_VALUES = {
  category: ["exam_glove", "iv_start_kit", "saline_flush", "surgical_mask", "wound_dressing"],
  latex: ["not_made_with_latex", "contains_latex"],
  sterility: ["sterile", "non_sterile"],
  singleUse: ["yes", "no"],
  material: ["nitrile", "vinyl", "chloroprene", "latex", "plastic", "foam"],
  grade: ["medical_exam", "general_purpose"],
  powder: ["powder_free", "powdered"],
  size: ["XS", "S", "M", "L", "XL", "std", "10_ml", "10_cm"],
  contents: ["tourniquet_dressing_gauze"],
  preservative: ["preservative_free", "with_preservative"],
  level: ["level_1", "level_2", "level_3"],
  fastener: ["ear_loops", "ties"],
  fluidResistant: ["yes", "no"],
  adhesiveBorder: ["yes", "no"],
};

// Request values that belong to one category only. A field that is not listed
// here uses the shared ALLOWED_VALUES list. This keeps a request in its own
// category: an exam glove request cannot ask for size 10_ml or material foam.
export const CATEGORY_VALUES = {
  exam_glove: {
    material: ["nitrile", "vinyl", "chloroprene", "latex"],
    size: ["XS", "S", "M", "L", "XL"],
  },
  iv_start_kit: {
    size: ["std"],
  },
  saline_flush: {
    size: ["10_ml"],
  },
  surgical_mask: {
    size: ["std"],
  },
  wound_dressing: {
    material: ["plastic", "foam"],
    size: ["10_cm"],
  },
};

export function fieldsFor(category) {
  return CATEGORY_FIELDS[category] || CLINICAL_FIELDS;
}

/**
 * List the request values one category may use in a field.
 *
 * :param category: Category name.
 * :param field: Clinical field name.
 * :return: Allowed values. Empty when the field is unknown.
 */
export function requestValuesFor(category, field) {
  if (field === "category") {
    return Object.hasOwn(CATEGORY_FIELDS, category) ? [category] : [];
  }
  const scoped = Object.hasOwn(CATEGORY_VALUES, category) ? CATEGORY_VALUES[category] : null;
  if (scoped && Object.hasOwn(scoped, field)) {
    return scoped[field];
  }
  return Object.hasOwn(ALLOWED_VALUES, field) ? ALLOWED_VALUES[field] : [];
}

export const REQUEST_FORBIDDEN = NOT_STATED;

/**
 * Tell whether a supplier item may use this value in a clinical field.
 *
 * :param field: Clinical field name.
 * :param value: Field value.
 * :return: True when the value is allowed, or not_stated outside category.
 */
export function supplierValueAllowed(field, value) {
  if (!Object.hasOwn(ALLOWED_VALUES, field)) {
    return false;
  }
  if (field !== "category" && value === NOT_STATED) {
    return true;
  }
  return (ALLOWED_VALUES[field] || []).includes(value);
}

/**
 * Tell whether a request may use this value. A request never uses not_stated.
 * With a category, the value must also belong to that category.
 *
 * :param field: Clinical field name.
 * :param value: Field value.
 * :param category: Optional category that scopes the allowed list.
 * :return: True when the value is in the allowed list.
 */
export function requestValueAllowed(field, value, category) {
  if (category === undefined) {
    return (ALLOWED_VALUES[field] || []).includes(value);
  }
  return requestValuesFor(category, field).includes(value);
}
