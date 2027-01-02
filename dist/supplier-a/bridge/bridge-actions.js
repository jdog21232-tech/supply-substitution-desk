// Shared reads for a sample supplier. quote_by_spec returns listed items.
// callerOrigins is "*" because the public page shows the same facts.

import { quoteBySpec, quoteInputSchema } from "../shared/quote.mjs?v=73c1146038ba";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.quoteAction());
  }

  static quoteAction() {
    return {
      name: "quote_by_spec",
      description: "Return listed sample items for a category and size. The supplier does not judge a match.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: quoteInputSchema(),
      execute: BridgeActions.quoteBySpec,
    };
  }

  static async loadCatalog() {
    const response = await fetch(new URL("../catalog.json?v=73c1146038ba", import.meta.url));
    if (!response.ok) {
      throw new Error("Could not read this quote");
    }
    return response.json();
  }

  static async quoteBySpec(args) {
    const catalog = await BridgeActions.loadCatalog();
    return quoteBySpec(args, catalog);
  }
}

export const registerActions = BridgeActions.registerActions;
