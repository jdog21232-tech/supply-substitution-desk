// Page actions for the buyer desk. Later tasks fill in the real desk reads.

import { buildRequestText } from "./shared/request.mjs";

const SIZE_M = {
  category: "exam_glove",
  latex: "not_made_with_latex",
  sterility: "non_sterile",
  singleUse: "yes",
  material: "nitrile",
  grade: "medical_exam",
  powder: "powder_free",
  size: "M",
};

class SiteActions {
  static spec = { ...SIZE_M };

  static registerActions(actions) {
    actions.register(SiteActions.deskStateAction());
    actions.register(SiteActions.buildSupplierRequestAction());
  }

  static deskStateAction() {
    return {
      name: "get_desk_state",
      description: "Read the sample desk page status. Changes nothing. Call it before answering about this page.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.readDeskState,
    };
  }

  static readDeskState() {
    return {
      sample: true,
      ready: true,
      note: "Foundation build. Catalog and coverage screens come later.",
    };
  }

  static buildSupplierRequestAction() {
    return {
      name: "build_supplier_request",
      description: "Return the exact supplier request text built from the eight spec fields. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.buildSupplierRequest,
    };
  }

  static buildSupplierRequest() {
    return {
      requestText: buildRequestText(SiteActions.spec),
      spec: { ...SiteActions.spec },
    };
  }
}

export { SiteActions };
export const registerActions = SiteActions.registerActions;
