// Builds the supplier request text from the eight clinical fields.
// Nobody types this text and the AI does not write it.

import { ALLOWED_VALUES, CLINICAL_FIELDS, fieldsFor, requestValueAllowed } from "./spec-fields.mjs";

const REQUEST_WORDS = {
  category: {
    exam_glove: "Exam glove",
    iv_start_kit: "IV kit",
    saline_flush: "Saline",
    surgical_mask: "Mask",
    wound_dressing: "Dressing",
  },
  material: {
    nitrile: "nitrile",
    vinyl: "vinyl",
    chloroprene: "chloroprene",
    latex: "latex",
    plastic: "plastic",
    foam: "foam",
  },
  latex: {
    not_made_with_latex: "no latex",
    contains_latex: "contains latex",
  },
  sterility: {
    sterile: "sterile",
    non_sterile: "non-sterile",
  },
  singleUse: {
    yes: "single use",
    no: "no single use",
  },
  powder: {
    powder_free: "powder-free",
    powdered: "powdered",
  },
  grade: {
    medical_exam: "medical exam grade",
    general_purpose: "general purpose",
  },
};

/**
 * Tell whether a spec has exactly the eight allowed request values.
 *
 * :param spec: Candidate spec object.
 * :return: True when every clinical field is an allowed request value.
 */
export function requestSpecAllowed(spec) {
  if (!spec || typeof spec !== "object") {
    return false;
  }
  const fields = fieldsFor(spec.category);
  return fields.every((field) => requestValueAllowed(field, spec[field]))
    && Object.keys(spec).every((key) => fields.includes(key));
}

/**
 * Build the consent-card request sentence from a spec.
 *
 * :param spec: The eight clinical fields.
 * :return: The exact request text.
 */
export function buildRequestText(spec) {
  if (!requestSpecAllowed(spec)) {
    throw new Error("Request spec is not allowed");
  }
  if (spec.category !== "exam_glove") {
    return categoryRequestText(spec);
  }
  return REQUEST_WORDS.category[spec.category]
    + ": " + REQUEST_WORDS.material[spec.material]
    + ", " + REQUEST_WORDS.latex[spec.latex]
    + ", " + REQUEST_WORDS.sterility[spec.sterility]
    + ", " + REQUEST_WORDS.singleUse[spec.singleUse]
    + ", size " + spec.size
    + ", " + REQUEST_WORDS.powder[spec.powder]
    + ", " + REQUEST_WORDS.grade[spec.grade]
    + ". Specs only, no quantity.";
}

function categoryRequestText(spec) {
  const size = spec.size === "10_ml" ? "10 ml" : spec.size === "10_cm" ? "10 cm" : spec.size === "std" ? "standard" : spec.size;
  const latex = spec.latex === "contains_latex" ? "contains latex" : "no latex";
  if (spec.category === "iv_start_kit") {
    return "IV kit: " + spec.sterility + ", " + latex + ", single use, tourniquet dressing gauze, size " + size + ". Specs only, no quantity.";
  }
  if (spec.category === "saline_flush") {
    const preservative = spec.preservative === "with_preservative" ? "with preservative" : "preservative-free";
    return "Saline: " + size + ", " + spec.sterility + ", " + latex + ", single use, " + preservative + ". Specs only, no quantity.";
  }
  if (spec.category === "surgical_mask") {
    const level = String(spec.level || "").replace("level_", "level ");
    const fastener = spec.fastener === "ties" ? "ties" : "ear loops";
    const fluid = spec.fluidResistant === "yes" ? "fluid resistant" : "not fluid resistant";
    return "Mask: " + level + ", " + fastener + ", " + fluid + ", " + latex + ", size " + size + ". Specs only, no quantity.";
  }
  const border = spec.adhesiveBorder === "yes" ? "adhesive border" : "no adhesive border";
  return "Dressing: " + spec.material + ", " + size + ", " + spec.sterility + ", " + border + ", " + latex + ". Specs only, no quantity.";
}

/**
 * Build the eight bridge arguments from a spec. Specs only.
 *
 * :param spec: The eight clinical fields.
 * :return: quote_by_spec arguments.
 */
export function buildQuoteArgs(spec) {
  if (!requestSpecAllowed(spec)) {
    throw new Error("Request spec is not allowed");
  }
  const args = {};
  for (const field of fieldsFor(spec.category)) {
    args[field] = spec[field];
  }
  return args;
}

/**
 * Check an AI-proposed request against the code-built text, word for word.
 *
 * :param proposed: Text the AI or caller proposed.
 * :param spec: The eight clinical fields.
 * :return: True only when the texts match exactly.
 */
export function requestTextMatches(proposed, spec) {
  return typeof proposed === "string" && proposed === buildRequestText(spec);
}

/**
 * List every allowed request spec. There are 640 combinations.
 *
 * :return: Array of spec objects.
 */
export function allRequestSpecs() {
  const specs = [];
  const walk = (index, current) => {
    if (index === CLINICAL_FIELDS.length) {
      specs.push({ ...current });
      return;
    }
    const field = CLINICAL_FIELDS[index];
    const values = field === "category" ? ["exam_glove"] : ALLOWED_VALUES[field];
    for (const value of values) {
      current[field] = value;
      walk(index + 1, current);
    }
  };
  walk(0, {});
  return specs;
}
