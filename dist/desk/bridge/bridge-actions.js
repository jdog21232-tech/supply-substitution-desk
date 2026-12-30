// Actions this desk shares with other agent sites. The foundation exposes a stub read.

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.deskStateAction());
  }

  static deskStateAction() {
    return {
      name: "get_desk_state",
      description: "Read the sample desk page status. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: BridgeActions.readDeskState,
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

export const registerActions = BridgeActions.registerActions;
