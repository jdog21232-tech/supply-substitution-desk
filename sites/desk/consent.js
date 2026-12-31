// Consent cards for quote, hold and held-back requests.
// One component draws all three in AI mode and no-key mode.
// Card text comes from shared/copy.mjs. There is no Always allow button.

import { COPY } from "./shared/copy.mjs";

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
      return `<li>${escapeHtml(fill(copyText(COPY["desk.consent"].sentField), { field: label, value }))}</li>`;
    }).join("");
  }
  return `<li>${escapeHtml(card.body)}</li>`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Draw a consent card into the chat and wait for a button.
 *
 * :param card: Card model from quoteCardModel or holdCardModel.
 * :param root: Optional message list. Defaults to #ns-msgs.
 * :return: The chosen button id.
 */
export function showConsentCard(card, root) {
  const dialog = typeof document !== "undefined" ? document.querySelector("#consent-dialog") : null;
  const host = dialog
    || root
    || (typeof document !== "undefined" ? document.querySelector("#consent-root") : null)
    || (typeof document !== "undefined" ? document.querySelector("#ns-msgs") : null);
  if (!host) {
    return Promise.resolve(card.kind === "held-back" ? "decline" : "decline");
  }
  if (dialog) {
    const mount = dialog.querySelector("[data-consent-card]") || dialog;
    mount.replaceChildren();
    if (typeof dialog.showModal === "function" && !dialog.open) dialog.showModal();
    else dialog.setAttribute("open", "");
  }
  return new Promise((resolve) => {
    const el = document.createElement("div");
    el.className = card.kind === "hold"
      ? "ns-msg bot ns-consent ns-action-window"
      : "ns-msg bot ns-consent";
    const titleHtml = card.kind === "quote"
      ? `<div class="ns-consent-title">${escapeHtml(card.title).replace(escapeHtml(supplierLabelFromTitle(card.title)), "<b>" + escapeHtml(supplierLabelFromTitle(card.title)) + "</b>")}</div>`
      : `<div class="ns-consent-title">${escapeHtml(card.title)}</div>`;
    const buttons = card.buttons.map((button, index) => {
      const ghost = index === card.buttons.length - 1 ? ` class="ghost"` : "";
      return `<button data-d="${escapeHtml(button.id)}"${ghost}>${escapeHtml(button.label)}</button>`;
    }).join("");
    const step = typeof DeskConsentStep === "function" ? DeskConsentStep() : null;
    const consentCopy = COPY["desk.consent"];
    const progress = step
      ? `<p class="consent-progress">${escapeHtml(fill(copyText(consentCopy.stepLabel), { n: step.n, total: step.total }))}</p><div class="consent-dots">${Array.from({ length: step.total }, (_, index) => `<span class="${index < step.n ? "on" : ""}"></span>`).join("")}</div>`
      : "";
    el.innerHTML = progress
      + titleHtml
      + (card.body ? `<p class="consent-label">${escapeHtml(copyText(consentCopy.sentHeading))}</p><ul class="consent-sent">${consentSentItems(card)}</ul>` : "")
      + (card.host ? `<div class="ns-consent-sub">${escapeHtml(copyText(consentCopy.endpointLabel))}: ${escapeHtml(card.host)}</div>` : "")
      + `<div class="ns-consent-actions">${buttons}</div>`;
    const mount = dialog ? (dialog.querySelector("[data-consent-card]") || dialog) : host;
    mount.appendChild(el);
    el.querySelectorAll("button").forEach((button) => {
      button.addEventListener("click", () => {
        const decision = button.dataset.d;
        const done = document.createElement("div");
        done.className = "ns-consent-done";
        done.textContent = decision;
        el.querySelector(".ns-consent-actions")?.replaceWith(done);
        resolve(decision);
      }, { once: true });
    });
  });
}

function supplierLabelFromTitle(title) {
  for (const id of ["a", "b", "c"]) {
    const label = supplierLabel(id);
    if (title.includes(label)) {
      return label;
    }
  }
  return "";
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
