// Page actions for a sample supplier. quote_by_spec is a stub until later tasks.

const SPEC_FIELDS = [
  "category",
  "latex",
  "sterility",
  "singleUse",
  "material",
  "grade",
  "powder",
  "size",
];

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.quoteAction());
  }

  static quoteAction() {
    return {
      name: "quote_by_spec",
      description: "Return listed sample items for a category and size. The supplier does not judge a match. Call it before answering about listed items.",
      effect: "read",
      inputSchema: SiteActions.specSchema(),
      execute: SiteActions.quoteBySpec,
    };
  }

  static specSchema() {
    const properties = {};
    for (const field of SPEC_FIELDS) {
      properties[field] = {
        type: "string",
        minLength: 1,
        maxLength: 40,
        description: `Spec field ${field}.`,
      };
    }
    return {
      type: "object",
      additionalProperties: false,
      required: SPEC_FIELDS,
      properties,
    };
  }

  static quoteBySpec(args) {
    return {
      stub: true,
      supplierId: "%%SUPPLIER_LETTER%%",
      quotedAt: new Date().toISOString(),
      spec: args,
      items: [],
      note: "Foundation stub. Catalog rows come in later tasks.",
    };
  }
}

export const registerActions = SiteActions.registerActions;
