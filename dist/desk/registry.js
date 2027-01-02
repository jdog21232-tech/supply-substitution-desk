;(globalThis.deskBuilds ??= new Map()).set("registry.js", "73c1146038ba");
// Routes quote calls to the three suppliers.
// Code replaces caller arguments with the approved spec and keeps the raw answer.

import { buildQuoteArgs, buildRequestText, requestTextMatches } from "./shared/request.mjs?v=73c1146038ba";
import { requireQuoteArgs } from "./shared/quote.mjs?v=73c1146038ba";
import { askQuoteConsent, quoteCardModel } from "./consent.js?v=73c1146038ba";

export const SUPPLIER_IDS = ["a", "b", "c"];

/**
 * Read the request text a caller proposed.
 *
 * :param proposed: String or object with request text.
 * :return: The proposed text, or an empty string.
 */
export function proposedRequestText(proposed) {
  if (typeof proposed === "string") {
    return proposed;
  }
  if (proposed && typeof proposed === "object") {
    if (typeof proposed.request === "string") return proposed.request;
    if (typeof proposed.requestText === "string") return proposed.requestText;
    if (typeof proposed.input === "string") return proposed.input;
  }
  return "";
}

/**
 * Replace caller arguments with the code-built spec.
 *
 * :param spec: The clinical fields of one category.
 * :return: quote_by_spec arguments.
 */
export function codeBuiltArgs(spec) {
  return requireQuoteArgs(buildQuoteArgs(spec));
}

/**
 * Ask one supplier after consent. Nothing is sent before Allow.
 *
 * :param input: supplier, spec, proposed text, mode, store and callers.
 * :return: { decision, contacted, answer, card }.
 */
export async function askSupplier(input) {
  const spec = input.spec;
  const approvedText = buildRequestText(spec);
  const proposed = proposedRequestText(input.proposed);
  const card = quoteCardModel({
    supplierId: input.supplierId,
    host: input.host,
    requestText: proposed,
    approvedText,
    mode: input.mode,
  });
  const decision = await askQuoteConsent({
    supplierId: input.supplierId,
    host: input.host,
    requestText: proposed,
    approvedText,
    mode: input.mode,
    show: input.show || (async () => "decline"),
  });
  if (decision !== "allow" || !requestTextMatches(proposed, spec)) {
    input.store?.decline(input.supplierId);
    return { decision: "decline", contacted: false, answer: null, card };
  }
  const args = codeBuiltArgs(spec);
  try {
    const answer = await input.callQuote(input.supplierId, args);
    input.store?.keep(input.supplierId, answer, args, input.at);
    return { decision: "allow", contacted: true, answer, card, args };
  } catch {
    input.store?.unreachable(input.supplierId);
    return { decision: "allow", contacted: true, answer: null, card, args };
  }
}

/**
 * Wrap a runtime registry so quote_by_spec always sends the code-built spec.
 *
 * :param registry: Runtime action registry.
 * :param options: getSpec and store.
 */
export function wrapRegistry(registry, options) {
  if (!registry || registry.__deskWrapped) {
    return registry;
  }
  const original = registry.register.bind(registry);
  registry.register = (scope, definition, execute) => {
    const ref = original(scope, definition, execute);
    wrapEntry(registry.entries.get(ref), options);
    return ref;
  };
  if (registry.entries) {
    for (const entry of registry.entries.values()) {
      wrapEntry(entry, options);
    }
  }
  registry.__deskWrapped = true;
  return registry;
}

function wrapEntry(entry, options) {
  if (!entry || entry.name !== "quote_by_spec" || entry.__deskWrapped) {
    return;
  }
  const original = entry.execute;
  entry.execute = async (args, context) => {
    const spec = options.getSpec();
    const codeArgs = codeBuiltArgs(spec);
    const answer = await original(codeArgs, context);
    const supplierId = options.supplierIdFor
      ? options.supplierIdFor(entry, answer)
      : (answer && answer.supplierId);
    if (supplierId) {
      options.store?.keep(supplierId, answer, codeArgs);
    }
    return answer;
  };
  entry.__deskWrapped = true;
}
