;(globalThis.deskBuilds ??= new Map()).set("site.js", "456258d3884e");
// Mounts the assistant on the buyer desk. Load with:
//   <script type="module" src="site.js"></script>

import "./build-check.js?v=456258d3884e";
import { fitDashboard, startSections } from "./sections.js?v=456258d3884e";
import { watchRedWords } from "./shared/red-words.mjs?v=456258d3884e";
import { COPY } from "./shared/copy.mjs?v=456258d3884e";
import { buildRequestText } from "./shared/request.mjs?v=456258d3884e";
import { askQuoteConsent, quoteCardModel } from "./consent.js?v=456258d3884e";
import { QuoteStore } from "./quotes.js?v=456258d3884e";
import { wrapRegistry } from "./registry.js?v=456258d3884e";
import { SiteActions } from "./site-actions.js?v=456258d3884e";
import { DeskScreens } from "./screens.js?v=456258d3884e";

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
      const { boot } = await import("./runtime/index.js?v=456258d3884e");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js?v=456258d3884e", siteBase).href,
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
      // The settings start closed to keep the section short. The status line
      // says where to add a key.
      document.querySelector("#agent-app .ns-settings")?.removeAttribute("open");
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

  /**
   * Find which sample supplier an origin or host belongs to.
   * The three supplier links on the page are the source of truth, so this
   * works for the public sites and for a local demo on any ports.
   *
   * :param host: Origin such as https://example.org, or a bare host name.
   * :return: a, b or c, or an empty string when it is not a supplier.
   */
  static supplierIdForHost(host) {
    const text = String(host || "");
    for (const id of ["a", "b", "c"]) {
      const link = document.querySelector("#link-" + id);
      if (!link) continue;
      try {
        const url = new URL(link.href);
        if (url.origin === text || url.host === text) return id;
      } catch {
        // Ignore a link that is not an absolute URL.
      }
    }
    if (text.includes("supplier-a")) return "a";
    if (text.includes("supplier-b")) return "b";
    if (text.includes("supplier-c")) return "c";
    return "";
  }

  /**
   * Consent hook for assistant mode. The card opens in the consent dialog
   * and the dialog closes as soon as the visitor answers, so the chat is
   * usable again.
   *
   * :param info: { peerOrigin, requestText } from the runtime.
   * :return: allow or decline.
   */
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
    AssistantMount.keepFocusInChat();
    if (decision !== "allow") {
      if (supplierId) {
        DeskSession.store.decline(supplierId);
      }
      return "decline";
    }
    return "allow";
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
    const response = await fetch(new URL("./scenarios.json?v=456258d3884e", import.meta.url));
    const data = await response.json();
    DeskScreens.examples = data.examples || [];
  } catch {
    DeskScreens.examples = [];
  }
  DeskScreens.catalogs = {};
  for (const letter of ["a", "b", "c"]) {
    try {
      const response = await fetch(new URL("./saved/" + letter + ".json?v=456258d3884e", import.meta.url));
      DeskScreens.catalogs[letter] = await response.json();
    } catch {
      DeskScreens.catalogs[letter] = { items: [] };
    }
  }
  try {
    const response = await fetch(new URL("./internal-sites.json?v=456258d3884e", import.meta.url));
    DeskScreens.internal = await response.json();
  } catch {
    DeskScreens.internal = { scenarios: {} };
  }
  DeskScreens.requestedTransfers = new Set();
  DeskScreens.scenarioId = "gloves";
  if (location.hostname === "127.0.0.1" || location.hostname === "localhost") {
    // Local demo: the three supplier sites sit on the next three ports after
    // the desk. The desk on 8081 gives 8082, 8083 and 8084.
    const deskPort = Number(location.port);
    if (Number.isInteger(deskPort) && deskPort > 0) {
      ["a", "b", "c"].forEach((id, index) => {
        const link = document.querySelector("#link-" + id);
        if (link) link.href = "http://localhost:" + (deskPort + index + 1) + "/";
      });
    }
  }
  window.DeskConsentSpec = () => DeskScreens.session?.request?.spec || null;
  startSections();
  DeskScreens.start(DeskSession);
  fitDashboard();
  watchRedWords();
  document.fonts?.ready.then(fitDashboard);
  addEventListener("resize", () => requestAnimationFrame(fitDashboard));
  document.body.classList.add("is-arriving");
  setTimeout(() => document.body.classList.remove("is-arriving"), 1400);
  await AssistantMount.start();
}

export { quoteCardModel };
