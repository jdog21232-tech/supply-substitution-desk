// Supplier home page: sample catalog table, then the assistant.

import { COPY, countEntry } from "./shared/copy.mjs";
import { casesToEaches, formatCostPerEach } from "./shared/units.mjs";
import { barRule, barStatus, statusWord, stockMeterMarkup } from "./shared/bars.mjs";
import { bindWhyDialog } from "./shared/why-dialog.mjs";

const LETTER = "%%SUPPLIER_LETTER%%";

function itemDrawing(category, itemId) {
  const wobble = "stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\" stroke-width=\"2.2\"";
  if (category === "surgical_mask") {
    return `<svg class="item-drawing" viewBox="0 0 88 64" aria-hidden="true"><path d="M14 24c8-10 52-10 60 0v18c-8 10-52 10-60 0z" stroke="#1f6b4a" ${wobble}/><path d="M14 28c-8 2-10 10-4 14M74 28c8 2 10 10 4 14" stroke="#143d2b" ${wobble}/><path d="M22 34h44" stroke="#f2c14e" ${wobble}/></svg>`;
  }
  if (category === "saline_flush") {
    return `<svg class="item-drawing" viewBox="0 0 88 64" aria-hidden="true"><rect x="28" y="8" width="18" height="40" rx="4" stroke="#1f6b4a" ${wobble}/><path d="M37 48v10" stroke="#143d2b" ${wobble}/><path d="M32 16h10M32 24h10M32 32h10" stroke="#f2c14e" ${wobble}/><path d="M46 18h16" stroke="#1f6b4a" ${wobble}/></svg>`;
  }
  if (category === "iv_start_kit") {
    return `<svg class="item-drawing" viewBox="0 0 88 64" aria-hidden="true"><rect x="12" y="12" width="64" height="40" rx="6" stroke="#1f6b4a" ${wobble}/><path d="M22 32h18M50 22v20" stroke="#143d2b" ${wobble}/><circle cx="58" cy="32" r="6" stroke="#f2c14e" ${wobble}/></svg>`;
  }
  if (category === "wound_dressing") {
    return `<svg class="item-drawing" viewBox="0 0 88 64" aria-hidden="true"><rect x="16" y="14" width="56" height="36" rx="10" stroke="#1f6b4a" ${wobble}/><rect x="30" y="24" width="28" height="16" rx="4" stroke="#f2c14e" ${wobble}/><path d="M16 22h8M64 42h8" stroke="#143d2b" ${wobble}/></svg>`;
  }
  if (String(itemId).includes("102") || String(itemId).startsWith("C-")) {
    return `<svg class="item-drawing" viewBox="0 0 88 64" aria-hidden="true"><rect x="18" y="10" width="52" height="44" rx="4" stroke="#1f6b4a" ${wobble}/><path d="M26 22h36M26 32h36M26 42h28" stroke="#143d2b" ${wobble}/><circle cx="62" cy="18" r="4" fill="#f2c14e"/></svg>`;
  }
  return `<svg class="item-drawing" viewBox="0 0 88 64" aria-hidden="true"><path d="M28 54c-2-10 0-18 4-24l2-16c1-4 5-4 6 0l1 14 3-18c1-4 5-4 6 1l1 17 3-16c1-4 5-3 5 1l0 16 3-12c1-3 5-2 4 2l-2 14c6 2 8 8 6 14-8 4-28 6-42 7z" stroke="#1f6b4a" ${wobble}/><path d="M30 36c-8 2-12 8-8 14" stroke="#143d2b" ${wobble}/><path d="M34 46h22" stroke="#f2c14e" ${wobble}/></svg>`;
}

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
      document.body.dataset.supplier = LETTER;
      const header = document.querySelector(".site-header");
      if (header && !header.querySelector(".site-logo")) {
        const mark = document.createElement("span");
        mark.className = "site-logo";
        mark.setAttribute("aria-hidden", "true");
        mark.textContent = LETTER.toUpperCase();
        header.prepend(mark);
      }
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
    const cards = document.createElement("div");
    cards.className = "supplier-card-grid";
    const cardStockTarget = Math.max(...items.map((item) => Number(item.casesAvailable) || 0), 1);
    cards.innerHTML = items.map((item) => {
      const eaches = casesToEaches(1, item.eachesPerBox, item.boxesPerCase);
      const cases = Number(item.casesAvailable) || 0;
      const status = barStatus(cases, cardStockTarget);
      const width = Math.max(8, Math.round((cases / cardStockTarget) * 100));
      const size = item.spec && (item.spec.size === "m" || item.spec.size === "l" || item.spec.size === "M" || item.spec.size === "L")
        ? String(item.spec.size).toUpperCase()
        : "";
      const latex = item.spec && item.spec.latex ? valueLabel("latex", item.spec.latex) : "";
      const drawing = item.spec.category === "exam_glove" && size
        ? itemDrawing(item.spec.category, item.itemId).replace("</svg>", `<text x="68" y="58" font-size="14" font-weight="700" fill="#143d2b">${size}</text></svg>`)
        : itemDrawing(item.spec.category, item.itemId);
      return `<article class="card item-card">
        ${drawing}
        <p><b class="item-code">${item.itemId}</b></p>
        <p>${item.name}</p>
        <div class="mini-bar" aria-hidden="true"><span class="bar-${status}" style="width:${width}%"></span></div>
        <p>${fill(copyText(countEntry(common.casesLeft, common.casesLeftOne, cases)), { n: cases })}</p>
        <p>${fill(copyText(common.priceLine), { price: moneyFromCents(item.priceCentsPerCase), each: formatCostPerEach(item.priceCentsPerCase, eaches) })}</p>
        <p>${fill(copyText(common.readyDay), { day: item.arrivalDays })}</p>
        ${latex ? `<p><span class="chip">${fill(copyText(common.specLatex), { value: latex })}</span></p>` : ""}
      </article>`;
    }).join("");
    root.replaceChildren(cards);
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
