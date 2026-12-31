// Mounts the assistant on the buyer desk. Load with:
//   <script type="module" src="site.js"></script>

import { COPY } from "./shared/copy.mjs";
import { buildRequestText } from "./shared/request.mjs";
import { askQuoteConsent, quoteCardModel } from "./consent.js";
import { QuoteStore } from "./quotes.js";
import { wrapRegistry } from "./registry.js";
import { SiteActions } from "./site-actions.js";
import { DeskScreens } from "./screens.js";

function copyText(entry) {
  return entry && entry.text ? entry.text : "";
}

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

export const DeskSession = {
  spec: { ...SIZE_M },
  store: new QuoteStore(),
};

/**
 * Boots the browser runtime in the page's assistant section.
 */
export class AssistantMount {
  static GREETING = "I can read this sample desk and ask the three sample supplier sites after you agree on a card.";

  static DIALOGS = {};

  /**
   * Boot the runtime and report the result in the status line.
   *
   * :return: The runtime engine, or null when boot failed.
   */
  static async start() {
    const common = COPY["supplier.common"];
    const note = document.querySelector("#assistant-note");
    const status = document.querySelector("#assistant-status");
    const optional = document.querySelector("#assistant-optional");
    if (optional) {
      optional.textContent = copyText(COPY["desk.assistant"].optionalNote);
    }
    if (note) {
      note.textContent = copyText(common.assistantDataNotice);
    }
    if (status) {
      status.textContent = copyText(common.assistantConnecting);
    }
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      booted.engine.onConsent = AssistantMount.consent;
      if (booted.engine.actions) {
        wrapRegistry(booted.engine.actions, {
          getSpec: () => DeskSession.spec,
          store: DeskSession.store,
        });
      }
      const needsKey = AssistantMount.needsKey(booted.engine);
      status.textContent = needsKey
        ? copyText(common.assistantNeedsKey)
        : copyText(common.assistantConnected);
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      status.textContent = copyText(common.assistantLoadFailed);
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  static needsKey(engine) {
    return !engine.mockLLM
      && !engine.publisherFundedLLM
      && (!engine.byokKey || engine.byokKey === "demo");
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  static async review(items) {
    const confirmed = await AssistantMount.defaultReview(items);
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  static supplierIdForHost(host) {
    const links = document.querySelectorAll("a[href]");
    for (const link of links) {
      try {
        if (new URL(link.href).host === host) {
          if (host.includes("supplier-a")) return "a";
          if (host.includes("supplier-b")) return "b";
          if (host.includes("supplier-c")) return "c";
        }
      } catch {
        // Ignore links that are not absolute URLs.
      }
    }
    if (String(host).includes("supplier-a")) return "a";
    if (String(host).includes("supplier-b")) return "b";
    if (String(host).includes("supplier-c")) return "c";
    return "";
  }

  static async consent(info) {
    const approvedText = buildRequestText(DeskSession.spec);
    const supplierId = AssistantMount.supplierIdForHost(info.peerOrigin);
    const decision = await askQuoteConsent({
      supplierId,
      host: info.peerOrigin,
      requestText: info.requestText,
      approvedText,
      mode: "ai",
    });
    AssistantMount.focusConsentCard();
    AssistantMount.keepFocusInChat();
    if (decision !== "allow") {
      if (supplierId) {
        DeskSession.store.decline(supplierId);
      }
      return "decline";
    }
    return "allow";
  }

  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return;
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    title.tabIndex = -1;
    title.focus();
  }

  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

if (typeof window !== "undefined") {
  const skip = document.querySelector("#skip-link");
  const theme = document.querySelector("#theme-toggle");
  if (skip) skip.textContent = copyText(COPY["desk.common"].skipToContent);
  if (theme) theme.setAttribute("aria-label", copyText(COPY["desk.common"].themeToggle));
  SiteActions.spec = DeskSession.spec;
  SiteActions.store = DeskSession.store;
  try {
    const response = await fetch(new URL("./scenarios.json", import.meta.url));
    const data = await response.json();
    DeskScreens.examples = data.examples || [];
  } catch {
    DeskScreens.examples = [];
  }
  DeskScreens.catalogs = {};
  for (const letter of ["a", "b", "c"]) {
    try {
      const response = await fetch(new URL("./saved/" + letter + ".json", import.meta.url));
      DeskScreens.catalogs[letter] = await response.json();
    } catch {
      DeskScreens.catalogs[letter] = { items: [] };
    }
  }
  try {
    const response = await fetch(new URL("./internal-sites.json", import.meta.url));
    DeskScreens.internal = await response.json();
  } catch {
    DeskScreens.internal = { scenarios: {} };
  }
  DeskScreens.requestedTransfers = new Set();
  DeskScreens.scenarioId = "gloves";
  if (location.hostname === "127.0.0.1" || location.hostname === "localhost") {
    const local = { a: "http://localhost:8082/", b: "http://localhost:8083/", c: "http://localhost:8084/" };
    for (const [id, href] of Object.entries(local)) {
      const link = document.querySelector("#link-" + id);
      if (link) link.href = href;
    }
  }
  window.DeskConsentStep = () => ({ n: DeskScreens.consentIndex || 1, total: 3 });
  window.DeskConsentSpec = () => DeskScreens.session?.request?.spec || null;
  DeskScreens.start(DeskSession);
  await AssistantMount.start();
}

export { quoteCardModel };
