// Page actions for the buyer desk. Later tasks fill in the real desk reads.

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.deskStateAction());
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
}

export const registerActions = SiteActions.registerActions;
