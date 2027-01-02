;(globalThis.deskBuilds ??= new Map()).set("shared/request.mjs", "dc5c08babf25");
// Builds the supplier request text from the clinical fields of the item's category.
// Nobody types this text and the AI does not write it.

import { CATEGORY_FIELDS, fieldsFor, requestValueAllowed, requestValuesFor } from "./spec-fields.mjs?v=dc5c08babf25";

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
  size: {
    std: "standard",
    "10_ml": "10 ml",
    "10_cm": "10 cm",
  },
  contents: {
    tourniquet_dressing_gauze: "tourniquet dressing gauze",
  },
  preservative: {
    preservative_free: "preservative-free",
    with_preservative: "with preservative",
  },
  level: {
    level_1: "level 1",
    level_2: "level 2",
    level_3: "level 3",
  },
  fastener: {
    ear_loops: "ear loops",
    ties: "ties",
  },
  fluidResistant: {
    yes: "fluid resistant",
    no: "not fluid resistant",
  },
  adhesiveBorder: {
    yes: "adhesive border",
    no: "no adhesive border",
  },
};

/**
 * Tell whether a spec has exactly the fields of its category, each with a
 * value that category allows.
 *
 * :param spec: Candidate spec object.
 * :return: True when every clinical field is an allowed request value.
 */
export function requestSpecAllowed(spec) {
  if (!spec || typeof spec !== "object") {
    return false;
  }
  if (!Object.hasOwn(CATEGORY_FIELDS, spec.category)) {
    return false;
  }
  const fields = fieldsFor(spec.category);
  return fields.every((field) => requestValueAllowed(field, spec[field], spec.category))
    && Object.keys(spec).every((key) => fields.includes(key));
}

/**
 * Build the consent-card request sentence from a spec.
 *
 * :param spec: The clinical fields of one category.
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
  const size = REQUEST_WORDS.size[spec.size];
  const latex = REQUEST_WORDS.latex[spec.latex];
  if (spec.category === "iv_start_kit") {
    return "IV kit: " + REQUEST_WORDS.sterility[spec.sterility]
      + ", " + latex
      + ", " + REQUEST_WORDS.singleUse[spec.singleUse]
      + ", " + REQUEST_WORDS.contents[spec.contents]
      + ", size " + size
      + ". Specs only, no quantity.";
  }
  if (spec.category === "saline_flush") {
    return "Saline: " + size
      + ", " + REQUEST_WORDS.sterility[spec.sterility]
      + ", " + latex
      + ", " + REQUEST_WORDS.singleUse[spec.singleUse]
      + ", " + REQUEST_WORDS.preservative[spec.preservative]
      + ". Specs only, no quantity.";
  }
  if (spec.category === "surgical_mask") {
    return "Mask: " + REQUEST_WORDS.level[spec.level]
      + ", " + REQUEST_WORDS.fastener[spec.fastener]
      + ", " + REQUEST_WORDS.fluidResistant[spec.fluidResistant]
      + ", " + latex
      + ", size " + size
      + ". Specs only, no quantity.";
  }
  return "Dressing: " + REQUEST_WORDS.material[spec.material]
    + ", " + size
    + ", " + REQUEST_WORDS.sterility[spec.sterility]
    + ", " + REQUEST_WORDS.adhesiveBorder[spec.adhesiveBorder]
    + ", " + latex
    + ". Specs only, no quantity.";
}

/**
 * Build the bridge arguments from a spec. Specs only.
 *
 * :param spec: The clinical fields of one category.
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
 * :param spec: The clinical fields of one category.
 * :return: True only when the texts match exactly.
 */
export function requestTextMatches(proposed, spec) {
  return typeof proposed === "string" && proposed === buildRequestText(spec);
}

/**
 * List every allowed request spec for one category.
 * Exam gloves have 640 combinations, IV start kits 8, saline flush syringes 16,
 * surgical masks 24 and wound dressings 16.
 *
 * :param category: Category name. Defaults to exam_glove.
 * :return: Array of spec objects.
 */
export function allRequestSpecs(category = "exam_glove") {
  const fields = Object.hasOwn(CATEGORY_FIELDS, category) ? CATEGORY_FIELDS[category] : [];
  const specs = [];
  if (fields.length === 0) {
    return specs;
  }
  const walk = (index, current) => {
    if (index === fields.length) {
      specs.push({ ...current });
      return;
    }
    const field = fields[index];
    for (const value of requestValuesFor(category, field)) {
      current[field] = value;
      walk(index + 1, current);
    }
  };
  walk(0, {});
  return specs;
}
