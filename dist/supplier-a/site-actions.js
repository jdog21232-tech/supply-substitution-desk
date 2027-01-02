// Page actions for a sample supplier. quote_by_spec returns listed items.

import { quoteBySpec, quoteInputSchema } from "./shared/quote.mjs?v=73c1146038ba";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.quoteAction());
  }

  static quoteAction() {
    return {
      name: "quote_by_spec",
      description: "Return listed sample items for a category and size. The supplier does not judge a match. Call it before answering about listed items.",
      effect: "read",
      inputSchema: quoteInputSchema(),
      execute: SiteActions.quoteBySpec,
    };
  }

  static async loadCatalog() {
    const response = await fetch(new URL("./catalog.json?v=73c1146038ba", import.meta.url));
    if (!response.ok) {
      throw new Error("Could not read this quote");
    }
    return response.json();
  }

  static async quoteBySpec(args) {
    const catalog = await SiteActions.loadCatalog();
    return quoteBySpec(args, catalog);
  }
}

export const registerActions = SiteActions.registerActions;
