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

export function fieldsFor(category) {
  return CATEGORY_FIELDS[category] || CLINICAL_FIELDS;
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
 *
 * :param field: Clinical field name.
 * :param value: Field value.
 * :return: True when the value is in the allowed list.
 */
export function requestValueAllowed(field, value) {
  return (ALLOWED_VALUES[field] || []).includes(value);
}
