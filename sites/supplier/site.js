// Supplier home page: sample catalog table, then the assistant.

import { COPY, countEntry } from "./shared/copy.mjs";
import { casesToEaches, formatCostPerEach } from "./shared/units.mjs";
import { barRule, barStatus, statusWord, stockMeterMarkup } from "./shared/bars.mjs";
import { bindWhyDialog } from "./shared/why-dialog.mjs";

const LETTER = "%%SUPPLIER_LETTER%%";

function copyText(entry) {
  return entry && entry.text ? entry.text : "";
}

function fill(template, values) {
  return String(template).replace(/\{([a-zA-Z]+)\}/g, (_, key) => (
    Object.hasOwn(values, key) ? String(values[key]) : ""
  ));
}

function valueLabel(field, value) {
  const values = COPY["desk.reasons"].values;
  if (field === "size") {
    if (value === "std") return "standard";
    if (value === "10_ml") return "10 ml";
    if (value === "10_cm") return "10 cm";
    return value;
  }
  if (values[field] && values[field][value]) {
    return copyText(values[field][value]);
  }
  if (value === "not_stated") {
    return copyText(values.not_stated);
  }
  return value;
}

function moneyFromCents(cents) {
  const whole = Math.floor(cents / 100);
  const fraction = String(cents % 100).padStart(2, "0");
  return "$" + whole + "." + fraction;
}

function cell(text) {
  const td = document.createElement("td");
  td.textContent = text;
  return td;
}

export class CatalogPage {
  static async start() {
    const common = COPY["supplier.common"];
    const site = COPY["supplier." + LETTER] || {};
    const skip = document.querySelector("#skip-link");
    const theme = document.querySelector("#theme-toggle");
    if (skip) skip.textContent = copyText(common.skipToContent);
    if (theme) theme.setAttribute("aria-label", copyText(common.themeToggle));
    document.querySelector("#site-name").textContent = copyText(site.siteName) || document.querySelector("#site-name").textContent;
    document.querySelector("#sample-line").textContent = copyText(site.sampleLine) || copyText(common.sampleLine);
    document.querySelector("#items-heading").textContent = copyText(common.itemsHeading);
    document.querySelector("#supplier-note").textContent = copyText(common.supplierDoesNotJudge);
    document.querySelector("#back-to-desk").textContent = copyText(common.backToDesk);
    document.querySelector("#assistant-heading").textContent = fill(copyText(common.assistantHeading), {
      supplier: copyText(site.siteName),
    });
    document.querySelector("#assistant-intro").textContent = copyText(common.assistantIntro);
    document.querySelector("#assistant-note").textContent = copyText(common.assistantDataNotice);
    document.querySelector("#assistant-status").textContent = copyText(common.assistantConnecting);

    const root = document.querySelector("#catalog-root");
    try {
      const response = await fetch(new URL("./catalog.json", import.meta.url));
      if (!response.ok) {
        throw new Error("catalog");
      }
      const catalog = await response.json();
      CatalogPage.render(root, catalog, common);
      const dialog = document.querySelector("#why-dialog");
      if (dialog) {
        dialog.dataset.title = copyText(common.dialogTitle);
        const close = dialog.querySelector("[data-why-close]");
        if (close) close.textContent = copyText(common.dialogClose);
      }
      bindWhyDialog(document.body, dialog, () => copyText(common.deskPlanNote));
    } catch {
      root.textContent = copyText(common.empty);
    }
  }

  static render(root, catalog, common) {
    const items = catalog.items || [];
    if (!items.length) {
      root.textContent = copyText(common.empty);
      return;
    }
    const table = document.createElement("table");
    const head = document.createElement("thead");
    const headRow = document.createElement("tr");
    const columns = [
      common.colItem,
      common.colSize,
      common.colMaterial,
      common.colLatex,
      common.colSterility,
      common.colSingleUse,
      common.colGrade,
      common.colPowder,
      common.colColor,
      common.colEachesPerBox,
      common.colBoxesPerCase,
      common.colCasesAvailable,
      common.colPricePerCase,
      common.colCostPerEach,
      common.colArrives,
    ];
    for (const column of columns) {
      const th = document.createElement("th");
      th.textContent = copyText(column);
      headRow.append(th);
    }
    head.append(headRow);
    table.append(head);
    const body = document.createElement("tbody");
    const stockTarget = Math.max(...items.map((item) => Number(item.casesAvailable) || 0), 0);
    const words = {
      ok: copyText(common.statusOk),
      low: copyText(common.statusLow),
      critical: copyText(common.statusCritical),
    };
    for (const item of items) {
      const row = document.createElement("tr");
      const eaches = casesToEaches(1, item.eachesPerBox, item.boxesPerCase);
      const cases = Number(item.casesAvailable) || 0;
      const status = barStatus(cases, stockTarget);
      const statusText = statusWord(status, words);
      const valueText = fill(copyText(countEntry(common.casesLeft, common.casesLeftOne, cases)), { n: cases });
      const rule = barRule(cases, stockTarget);
      const stockCell = document.createElement("td");
      stockCell.innerHTML = stockMeterMarkup({
        valueText,
        status,
        statusText,
        ariaLabel: fill(copyText(common.barAriaLabel), { value: valueText, status: statusText }),
        ratio: stockTarget > 0 ? cases / stockTarget : 0,
        whyLabel: status === "low" ? copyText(common.whyLow) : copyText(common.whyCritical),
        detail: {
          bar: fill(copyText(common.triggeredBy), { bar: item.itemId }),
          value: fill(copyText(common.valueVsTarget), { value: valueText, target: String(stockTarget) + " left" }),
          target: "",
          rule: rule === "coverageLow" ? copyText(common.ruleLow) : copyText(common.ruleCritical),
        },
      });
      row.append(
        cell(item.itemId),
        cell(valueLabel("size", item.spec.size)),
        cell(valueLabel("material", item.spec.material)),
        cell(valueLabel("latex", item.spec.latex)),
        cell(valueLabel("sterility", item.spec.sterility)),
        cell(valueLabel("singleUse", item.spec.singleUse)),
        cell(valueLabel("grade", item.spec.grade)),
        cell(valueLabel("powder", item.spec.powder)),
        cell(item.color),
        cell(String(item.eachesPerBox)),
        cell(String(item.boxesPerCase)),
        stockCell,
        cell(moneyFromCents(item.priceCentsPerCase)),
        cell(formatCostPerEach(item.priceCentsPerCase, eaches)),
        cell(fill(copyText(common.arrivesDay), { day: item.arrivalDays })),
      );
      body.append(row);
    }
    table.append(body);
    const drawings = document.createElement("div");
    drawings.className = "supplier-card-grid";
    drawings.innerHTML = items.slice(0, 4).map((item) => `<article class="card"><svg class="item-drawing" viewBox="0 0 72 56" aria-hidden="true"><rect x="8" y="10" width="56" height="36" rx="8" fill="none" stroke="#1f6b4a" stroke-width="2"/><path d="M16 28h40" stroke="#143d2b" stroke-width="2"/><circle cx="24" cy="22" r="3" fill="#f2c14e"/></svg><p>${item.itemId}</p></article>`).join("");
    root.replaceChildren(drawings, table);
  }
}

// Mounts the assistant on a sample supplier page.
export class AssistantMount {
  static GREETING = COPY["supplier.common"].assistantIntro.text;

  static DIALOGS = {};

  static async start() {
    const status = document.querySelector("#assistant-status");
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
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      const needsKey = AssistantMount.needsKey(booted.engine);
      const common = COPY["supplier.common"];
      status.textContent = needsKey
        ? copyText(common.assistantNeedsKey)
        : copyText(common.assistantConnected);
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      status.textContent = copyText(COPY["supplier.common"].assistantLoadFailed);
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

  static async consent(info) {
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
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
  await CatalogPage.start();
  await AssistantMount.start();
}
