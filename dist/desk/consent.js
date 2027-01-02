;(globalThis.deskBuilds ??= new Map()).set("consent.js", "a69bef946a27");
// Consent cards for quote, hold and held-back requests.
// One component draws all three in AI mode and no-key mode.
// Card text comes from shared/copy.mjs. There is no Always allow button.

import { COPY } from "./shared/copy.mjs?v=a69bef946a27";

function copyText(entry) {
  return entry && entry.text ? entry.text : "";
}

function fill(template, values) {
  return String(template).replace(/\{([a-zA-Z]+)\}/g, (_, key) => (
    Object.hasOwn(values, key) ? String(values[key]) : ""
  ));
}

function supplierLabel(supplierId) {
  const common = COPY["desk.common"];
  if (supplierId === "a" || supplierId === "A") {
    return copyText(common.supplierA);
  }
  if (supplierId === "b" || supplierId === "B") {
    return copyText(common.supplierB);
  }
  if (supplierId === "c" || supplierId === "C") {
    return copyText(common.supplierC);
  }
  return String(supplierId || "");
}

const SUPPLIER_ORDER = ["a", "b", "c"];

/**
 * Say which of the sample suppliers a card is about, such as 2 of 3 for B.
 * The answer comes from the supplier itself, not from a running counter, so
 * it is the same in the no-key flow and in assistant mode.
 *
 * :param supplierId: a, b or c in either case.
 * :return: { n, total }, or null when the supplier is not one of the three.
 */
export function consentStep(supplierId) {
  const index = SUPPLIER_ORDER.indexOf(String(supplierId || "").toLowerCase());
  return index === -1 ? null : { n: index + 1, total: SUPPLIER_ORDER.length };
}

/**
 * Build the quote consent card. A text mismatch becomes a decline-only card.
 *
 * :param input: supplierId, host, requestText, approvedText, and mode.
 * :return: Card model with title, host, request text and buttons.
 */
export function quoteCardModel(input) {
  const consent = COPY["desk.consent"];
  const supplier = supplierLabel(input.supplierId);
  const approved = input.approvedText;
  const proposed = input.requestText;
  const matches = typeof proposed === "string" && proposed === approved;
  if (!matches) {
    return {
      kind: "held-back",
      mode: input.mode || "ai",
      title: copyText(consent.heldBackTitle),
      host: input.host || "",
      requestText: approved,
      body: copyText(consent.heldBack),
      step: consentStep(input.supplierId),
      buttons: [{ id: "decline", label: copyText(consent.declineButton) }],
    };
  }
  return {
    kind: "quote",
    mode: input.mode || "ai",
    title: fill(copyText(consent.quoteTitle), { supplier }),
    host: input.host || "",
    requestText: approved,
    body: approved,
    step: consentStep(input.supplierId),
    buttons: [
      { id: "allow", label: copyText(consent.allowButton) },
      { id: "decline", label: copyText(consent.skipButton) },
    ],
  };
}

/**
 * Build the hold consent card.
 *
 * :param input: supplierId, itemId and cases.
 * :return: Card model.
 */
export function holdCardModel(input) {
  const consent = COPY["desk.consent"];
  const supplier = supplierLabel(input.supplierId);
  return {
    kind: "hold",
    mode: input.mode || "ai",
    title: fill(copyText(consent.holdCard), {
      supplier,
      cases: input.cases,
      item: input.itemId,
    }),
    host: input.host || "",
    requestText: "",
    body: fill(copyText(consent.holdCard), {
      supplier,
      cases: input.cases,
      item: input.itemId,
    }),
    buttons: [
      { id: "open", label: fill(copyText(consent.openSupplierButton), { supplier }) },
      { id: "cancel", label: copyText(consent.cancelButton) },
    ],
  };
}

function consentSentItems(card) {
  const spec = typeof DeskConsentSpec === "function" ? DeskConsentSpec() : null;
  const reasons = COPY["desk.reasons"];
  if (spec && reasons && reasons.fields) {
    return Object.keys(spec).map((field) => {
      const label = copyText(reasons.fields[field]) || field;
      const raw = spec[field];
      const value = copyText(reasons.values?.[field]?.[raw]) || String(raw);
      return `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`;
    }).join("");
  }
  return `<div><dd>${escapeHtml(card.body)}</dd></div>`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// The card that is waiting for an answer, if any.
let waitingCard = null;

/**
 * Draw a consent card and wait for an answer.
 *
 * The card goes into the #consent-dialog modal when the page has one.
 * Escape, or the dialog closing for any other reason, counts as the card's
 * last button (Skip or Cancel), so the caller always gets an answer.
 * The dialog closes once the card is answered, unless options.keepOpen is
 * true. The no-key flow sets keepOpen because it shows the next card, and
 * then a summary, in the same dialog.
 *
 * :param card: Card model from quoteCardModel or holdCardModel.
 * :param root: Optional fallback mount. Defaults to #consent-root, then #ns-msgs.
 * :param options: { keepOpen }.
 * :return: The chosen button id.
 */
export function showConsentCard(card, root, options = {}) {
  const dialog = typeof document !== "undefined" ? document.querySelector("#consent-dialog") : null;
  const host = dialog
    || root
    || (typeof document !== "undefined" ? document.querySelector("#consent-root") : null)
    || (typeof document !== "undefined" ? document.querySelector("#ns-msgs") : null);
  if (!host) {
    return Promise.resolve("decline");
  }
  const lastButton = card.buttons[card.buttons.length - 1];
  const declineId = lastButton ? lastButton.id : "decline";
  if (waitingCard) {
    // A newer card replaces one that nobody answered. Nothing was agreed to.
    waitingCard.settle(waitingCard.declineId);
  }
  const keepOpen = options.keepOpen === true;
  if (dialog) {
    const mount = dialog.querySelector("[data-consent-card]") || dialog;
    mount.replaceChildren();
    if (!dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    }
  }
  return new Promise((resolve) => {
    const el = document.createElement("div");
    el.className = card.kind === "hold"
      ? "ns-msg bot ns-consent ns-action-window"
      : "ns-msg bot ns-consent";
    const titleHtml = `<h3 class="ns-consent-title">${escapeHtml(card.title)}</h3>`;
    const buttons = card.buttons.map((button, index) => {
      const ghost = index === card.buttons.length - 1 ? ` class="ghost"` : "";
      return `<button data-d="${escapeHtml(button.id)}"${ghost}>${escapeHtml(button.label)}</button>`;
    }).join("");
    const step = card.step || null;
    const consentCopy = COPY["desk.consent"];
    const progress = step
      ? `<p class="consent-progress">${escapeHtml(fill(copyText(consentCopy.stepLabel), { n: step.n, total: step.total }))}</p><div class="consent-dots">${Array.from({ length: step.total }, (_, index) => `<span class="${index < step.n ? "on" : ""}"></span>`).join("")}</div>`
      : "";
    el.innerHTML = progress
      + titleHtml
      + (card.body ? `<p class="consent-label">${escapeHtml(copyText(consentCopy.sentHeading))}</p><dl class="consent-sent">${consentSentItems(card)}</dl>` : "")
      + (card.host ? `<div class="ns-consent-sub">${escapeHtml(copyText(consentCopy.endpointLabel))}: ${escapeHtml(card.host)}</div>` : "")
      + `<div class="ns-consent-actions">${buttons}</div>`;
    const mount = dialog ? (dialog.querySelector("[data-consent-card]") || dialog) : host;
    mount.appendChild(el);

    let settled = false;
    const entry = { declineId, settle: null };
    const onCancel = (event) => {
      // Escape is Skip. Keep the dialog so the flow can show what comes next.
      // A browser may close the dialog anyway, for example on a second
      // Escape in a row. Then the close event below gives the answer, after
      // the dialog has closed, so the next card can open it again.
      if (!event.cancelable) return;
      event.preventDefault();
      entry.settle(declineId);
    };
    const onClose = () => {
      // A close event arrives a moment after the dialog closed. If the
      // dialog is open, the event belongs to an earlier card or summary that
      // closed just before this card opened it again, so it is not an answer.
      if (dialog.open) return;
      // The answer is given on the next turn, after the browser has finished
      // closing the dialog, so a following card can open it again.
      setTimeout(() => entry.settle(declineId), 0);
    };
    entry.settle = (decision) => {
      if (settled) return;
      settled = true;
      if (waitingCard === entry) waitingCard = null;
      if (dialog) {
        dialog.removeEventListener("cancel", onCancel);
        dialog.removeEventListener("close", onClose);
      }
      const done = document.createElement("div");
      done.className = "ns-consent-done";
      done.textContent = decision;
      el.querySelector(".ns-consent-actions")?.replaceWith(done);
      if (dialog && !keepOpen && dialog.open) {
        if (typeof dialog.close === "function") dialog.close();
        else dialog.removeAttribute("open");
      }
      resolve(decision);
    };
    waitingCard = entry;
    if (dialog) {
      dialog.addEventListener("cancel", onCancel);
      dialog.addEventListener("close", onClose);
    }
    el.querySelectorAll("button").forEach((button) => {
      button.addEventListener("click", () => entry.settle(button.dataset.d), { once: true });
    });
  });
}

/**
 * Ask the visitor on a quote card. A mismatch answers decline and never allows.
 *
 * :param input: Card input plus an optional show function for tests.
 * :return: allow or decline.
 */
export async function askQuoteConsent(input) {
  const card = quoteCardModel(input);
  const show = input.show || showConsentCard;
  const decision = await show(card);
  if (card.kind === "held-back") {
    return "decline";
  }
  return decision === "allow" ? "allow" : "decline";
}
