;(globalThis.deskBuilds ??= new Map()).set("shared/gate.mjs", "949949f71eee");
// Substitution spec gate. Pure module: no page, network, or model calls.
// Compares the eight clinical fields, then color and pack size.

import {
  ALLOWED_VALUES,
  fieldsFor,
  NOT_STATED,
} from "./spec-fields.mjs?v=949949f71eee";

const REVIEW = "Send to clinical review.";

const REASON_ORDER = [
  "latex",
  "sterility",
  "singleUse",
  "material",
  "grade",
  "powder",
  "size",
  "category",
];

const FIELD_LABELS = {
  category: "Category",
  latex: "Latex",
  sterility: "Sterility",
  singleUse: "Single use",
  material: "Material",
  grade: "Grade",
  powder: "Powder",
  size: "Size",
  contents: "Contents",
  preservative: "Preservative",
  level: "Level",
  fastener: "Fastener",
  fluidResistant: "Fluid resistant",
  adhesiveBorder: "Adhesive border",
};

const VALUE_LABELS = {
  category: {
    exam_glove: "exam glove",
    iv_start_kit: "IV start kit",
    saline_flush: "saline flush syringe",
    surgical_mask: "surgical mask",
    wound_dressing: "wound dressing",
  },
  latex: {
    not_made_with_latex: "not made with latex",
    contains_latex: "contains latex",
  },
  sterility: { sterile: "sterile", non_sterile: "non-sterile" },
  singleUse: { yes: "yes", no: "no" },
  material: {
    nitrile: "nitrile",
    vinyl: "vinyl",
    chloroprene: "chloroprene",
    latex: "latex",
    plastic: "plastic",
    foam: "foam",
  },
  grade: {
    medical_exam: "medical exam grade",
    general_purpose: "general purpose",
  },
  powder: { powder_free: "powder-free", powdered: "powdered" },
  size: { XS: "XS", S: "S", M: "M", L: "L", XL: "XL", std: "standard", "10_ml": "10 ml", "10_cm": "10 cm" },
  contents: { tourniquet_dressing_gauze: "tourniquet, dressing, gauze" },
  preservative: { preservative_free: "preservative-free", with_preservative: "with preservative" },
  level: { level_1: "level 1", level_2: "level 2", level_3: "level 3" },
  fastener: { ear_loops: "ear loops", ties: "ties" },
  fluidResistant: { yes: "yes", no: "no" },
  adhesiveBorder: { yes: "yes", no: "no" },
};

function fieldLabel(field) {
  return FIELD_LABELS[field] || field;
}

function valueLabel(field, value) {
  if (value === NOT_STATED || value == null || value === "") {
    return "not stated";
  }
  const labels = VALUE_LABELS[field] || {};
  return labels[value] || String(value);
}

function listedValue(field, value) {
  if (value == null || value === "") {
    return NOT_STATED;
  }
  if (value === NOT_STATED) {
    return NOT_STATED;
  }
  const allowed = ALLOWED_VALUES[field] || [];
  if (!allowed.includes(value)) {
    return NOT_STATED;
  }
  return value;
}

function packSizeMissing(item) {
  const eachesPerBox = item ? item.eachesPerBox : undefined;
  const boxesPerCase = item ? item.boxesPerCase : undefined;
  return !Number.isInteger(eachesPerBox) || eachesPerBox <= 0
    || !Number.isInteger(boxesPerCase) || boxesPerCase <= 0;
}

function colorLabel(value) {
  if (value == null || value === "" || value === NOT_STATED) {
    return "not stated";
  }
  return String(value);
}

function nonclinicalNotes(request, item) {
  const notes = [];
  const requestColor = request ? request.color : undefined;
  const itemColor = item ? item.color : undefined;
  if (itemColor !== requestColor) {
    notes.push("color " + colorLabel(itemColor) + " not " + colorLabel(requestColor));
  }
  const requestBox = request ? request.eachesPerBox : undefined;
  const itemBox = item ? item.eachesPerBox : undefined;
  if (itemBox !== requestBox) {
    notes.push("box of " + itemBox + " not " + requestBox);
  }
  return notes;
}

/**
 * Compare one catalog item with the request spec.
 *
 * :param request: { spec, color, eachesPerBox, boxesPerCase }.
 * :param item: Catalog item with spec and nonclinical fields.
 * :return: { result, reasons, nonclinical, review }.
 */
export function gateItem(request, item) {
  const requestSpec = (request && request.spec) || {};
  const itemSpec = (item && item.spec) || {};
  const reasons = [];

  const fields = fieldsFor(requestSpec.category);
  const order = requestSpec.category && requestSpec.category !== "exam_glove" ? fields : REASON_ORDER;
  for (const field of order) {
    const requested = requestSpec[field];
    const listed = listedValue(field, itemSpec[field]);
    if (listed === NOT_STATED) {
      reasons.push({
        field,
        text: fieldLabel(field) + ": not stated",
      });
      continue;
    }
    if (listed !== requested) {
      reasons.push({
        field,
        text: fieldLabel(field) + ": " + valueLabel(field, listed)
          + ", requested " + valueLabel(field, requested),
      });
    }
  }

  if (packSizeMissing(item)) {
    reasons.push({
      field: "packSize",
      text: "Pack size not stated.",
    });
  }

  const nonclinical = nonclinicalNotes(request, item);

  if (reasons.length > 0) {
    return {
      result: "blocked",
      reasons,
      nonclinical,
      review: REVIEW,
    };
  }

  if (nonclinical.length > 0) {
    return {
      result: "nonclinical_differences",
      reasons: [],
      nonclinical,
      review: null,
    };
  }

  return {
    result: "meets_all_listed_specs",
    reasons: [],
    nonclinical: [],
    review: null,
  };
}
