// Supplier home page: sample catalog table, then the assistant.

import { CONTRACTS, contractFirst, isOnContract, replacesItem } from "./shared/contracts.mjs?v=dc5c08babf25";
import { watchRedWords } from "./shared/red-words.mjs?v=dc5c08babf25";
import { COPY, countEntry } from "./shared/copy.mjs?v=dc5c08babf25";
import { casesToEaches, formatCostPerEach } from "./shared/units.mjs?v=dc5c08babf25";
import { barRule, barStatus, statusWord, stockMeterMarkup } from "./shared/bars.mjs?v=dc5c08babf25";
import { bindWhyDialog } from "./shared/why-dialog.mjs?v=dc5c08babf25";

const LETTER = "b";

function itemDrawing(category, itemId) {
  const ink = "stroke=\"var(--jg-ink)\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"";
  if (category === "surgical_mask") {
    return `<svg class="item-drawing" viewBox="0 0 96 72" aria-hidden="true"><path d="M8 30c-6 2-8 12-2 16" fill="none" ${ink}/><path d="M88 30c6 2 8 12 2 16" fill="none" ${ink}/><path d="M18 22c10-8 50-8 60 1v26c-10 9-50 9-60 0z" fill="var(--jg-solid)" ${ink}/><path d="M24 32h48M24 40h48M24 48h48" fill="none" stroke="var(--jg-muted)" stroke-width="2"/><path d="M20 26c12-4 44-4 56 1" fill="none" stroke="var(--jg-muted)" stroke-width="3"/></svg>`;
  }
  if (category === "saline_flush") {
    return `<svg class="item-drawing" viewBox="0 0 96 72" aria-hidden="true"><rect x="34" y="8" width="22" height="42" rx="4" fill="var(--jg-solid)" ${ink}/><rect x="38" y="14" width="14" height="8" fill="var(--jg-muted)"/><path d="M38 28h14M38 34h14M38 40h10" stroke="var(--jg-muted)" stroke-width="2"/><rect x="30" y="4" width="30" height="8" rx="2" fill="var(--jg-muted)" ${ink}/><path d="M45 50v14" ${ink}/><path d="M40 64h10" ${ink}/></svg>`;
  }
  if (category === "iv_start_kit") {
    return `<svg class="item-drawing" viewBox="0 0 96 72" aria-hidden="true"><path d="M28 8h28c4 0 6 4 6 8v28c0 6-6 10-14 10h-12c-8 0-14-4-14-10V16c0-4 2-8 6-8z" fill="var(--jg-bg-2)" ${ink}/><path d="M34 18h20" stroke="var(--jg-muted)" stroke-width="2"/><path d="M42 54c0 8 8 10 16 8" fill="none" ${ink}/><circle cx="64" cy="60" r="5" fill="var(--jg-muted)" ${ink}/><rect x="18" y="28" width="10" height="16" rx="2" fill="var(--jg-muted)" ${ink}/></svg>`;
  }
  if (category === "wound_dressing") {
    return `<svg class="item-drawing" viewBox="0 0 96 72" aria-hidden="true"><rect x="12" y="16" width="72" height="40" rx="8" fill="var(--jg-bg-2)" ${ink}/><rect x="30" y="26" width="36" height="20" rx="4" fill="var(--jg-solid)" ${ink}/><path d="M18 24h8M70 48h8" stroke="var(--jg-muted)" stroke-width="2"/><circle cx="48" cy="36" r="3" fill="var(--jg-muted)"/></svg>`;
  }
  if (String(itemId).includes("102")) {
    return `<svg class="item-drawing" viewBox="0 0 96 72" aria-hidden="true"><path d="M16 18h64v42H16z" fill="var(--jg-bg-2)" ${ink}/><path d="M16 18l8-8h64l-8 8" fill="var(--jg-muted)" ${ink}/><rect x="28" y="30" width="40" height="16" rx="2" fill="var(--jg-solid)" ${ink}/><path d="M32 38h32" stroke="var(--jg-muted)" stroke-width="2"/><circle cx="70" cy="24" r="4" fill="var(--jg-muted)" ${ink}/></svg>`;
  }
  return `<svg class="item-drawing" viewBox="0 0 96 72" aria-hidden="true"><path d="M30 62c-4-12-2-22 4-28l2-18c1-5 7-5 8 0l1 16 3-20c1-5 7-5 8 1l1 18 3-16c1-4 7-4 7 2l-1 16 4-12c2-4 7-2 6 3l-3 16c8 3 10 12 6 18-10 6-34 8-49 4z" fill="var(--jg-bg-2)" ${ink}/><path d="M28 50h40" stroke="var(--jg-solid)" stroke-width="3"/><path d="M34 56h28" stroke="var(--jg-ink)" stroke-width="2"/></svg>`;
}

function copyText(entry) {
  return entry && entry.text ? entry.text : "";
}

function fill(template, values) {
  return String(template).replace(/\{([a-zA-Z]+)\}/g, (_, key) => (
    Object.hasOwn(values, key) ? String(values[key]) : ""
  ));
}

// Catalog text goes through this before it is written as HTML.
function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function valueLabel(field, value) {
  const values = COPY["desk.reasons"].values;
  if (value === undefined || value === null) {
    return "";
  }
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
    document.querySelector("#site-tagline").textContent = copyText(site.tagline);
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
      const response = await fetch(new URL("./catalog.json?v=dc5c08babf25", import.meta.url));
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

  /**
   * Build one item card. Catalog text is escaped before it becomes HTML.
   *
   * :param item: Catalog item.
   * :param common: COPY["supplier.common"].
   * :param stockTarget: Largest cases-available count on the page.
   * :return: HTML for the card.
   */
  static cardHtml(item, common, stockTarget) {
    const eaches = casesToEaches(1, item.eachesPerBox, item.boxesPerCase);
    const cases = Number(item.casesAvailable) || 0;
    const status = barStatus(cases, stockTarget);
    const width = Math.max(8, Math.round((cases / stockTarget) * 100));
    const size = item.spec && (item.spec.size === "m" || item.spec.size === "l" || item.spec.size === "M" || item.spec.size === "L")
      ? String(item.spec.size).toUpperCase()
      : "";
    const latex = item.spec && item.spec.latex ? valueLabel("latex", item.spec.latex) : "";
    const drawing = item.spec.category === "exam_glove" && size
      ? itemDrawing(item.spec.category, item.itemId).replace("</svg>", `<text x="68" y="58" font-size="14" font-weight="700" fill="var(--jg-ink)">${size}</text></svg>`)
      : itemDrawing(item.spec.category, item.itemId);
    const deal = CONTRACTS[item.itemId];
    const old = replacesItem(item.itemId);
    const boxCents = Math.round(item.priceCentsPerCase / item.boxesPerCase);
    const each = formatCostPerEach(item.priceCentsPerCase, eaches);
    const spec = [
      [common.specCategory, copyText(common.categories[item.spec.category])],
      ...[["size", common.colSize], ["material", common.colMaterial], ["latex", common.colLatex], ["sterility", common.colSterility], ["singleUse", common.colSingleUse], ["grade", common.colGrade], ["powder", common.colPowder]]
        .filter(([field]) => item.spec[field])
        .map(([field, label]) => [label, valueLabel(field, item.spec[field])]),
      [common.colColor, item.color],
      [common.specMaker, fill(copyText(common.maker), { letter: LETTER.toUpperCase() })],
      [common.specMakerItem, "SM-" + item.itemId.replace("-", "")],
    ];
    const packs = [
      [common.unitEach, 1, each],
      [common.unitBox, item.eachesPerBox, moneyFromCents(boxCents)],
      [common.unitCase, eaches, moneyFromCents(item.priceCentsPerCase)],
    ];
    return `<article class="card item-card" data-contract="${Boolean(deal)}" data-arrives="${Number(item.arrivalDays)}">
        ${drawing}
        <p class="item-tags">${deal
          ? `<span class="chip chip-contract">${copyText(common.contractTag)}</span>`
          : `<span class="chip chip-off">${copyText(common.listTag)}</span>`}${latex ? `<span class="chip">${escapeHtml(fill(copyText(common.specLatex), { value: latex }))}</span>` : ""}</p>
        <p class="item-kind">${copyText(common.categories[item.spec.category])}</p>
        <p><b class="item-code">${escapeHtml(item.itemId)}</b> ${escapeHtml(item.name)}</p>
        <p><span class="price-label">${copyText(deal ? common.contractPrice : common.listPrice)}</span><br><span class="price-now">${moneyFromCents(item.priceCentsPerCase)}</span> ${copyText(common.perCase)}
          <br><span class="price-was">${each} ${copyText(common.perEach)}${deal ? `. ${copyText(common.listPrice)} <s>${moneyFromCents(deal.listPriceCents)}</s>. ${escapeHtml(fill(copyText(common.contractNumber), { number: deal.number }))}` : ""}</span></p>
        <div class="mini-bar" aria-hidden="true"><span class="bar-${status}" style="width:${width}%"></span></div>
        <p>${escapeHtml(fill(copyText(countEntry(common.stockLine, common.stockLineOne, cases)), { n: cases, day: item.arrivalDays }))}</p>
        ${old ? `<p class="price-was">${escapeHtml(fill(copyText(common.replaces), { item: old.oldItem }))}</p>` : ""}
        <details class="item-more"><summary>${copyText(common.details)}</summary>
          <h3>${copyText(common.specHeading)}</h3>
          <table><tbody>${spec.map(([label, value]) => `<tr><th scope="row">${copyText(label)}</th><td>${escapeHtml(value)}</td></tr>`).join("")}</tbody></table>
          <h3>${copyText(common.packHeading)}</h3>
          <table><thead><tr><th scope="col">${copyText(common.colUnit)}</th><th scope="col">${copyText(common.colEaches)}</th><th scope="col">${copyText(common.colPrice)}</th></tr></thead>
            <tbody>${packs.map(([unit, n, price]) => `<tr><td>${copyText(unit)}</td><td>${n}</td><td>${price}</td></tr>`).join("")}</tbody></table>
          <h3>${copyText(common.docsHeading)}</h3><p class="price-was">${copyText(common.docs)}</p>
        </details>
      </article>`;
  }

  static render(root, catalog, common) {
    const items = contractFirst(catalog.items || []);
    if (!items.length) {
      root.textContent = copyText(common.empty);
      return;
    }
    const table = document.createElement("table");
    table.setAttribute("aria-labelledby", "items-heading");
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
      th.scope = "col";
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
      [...row.children].forEach((td, index) => { td.dataset.label = copyText(columns[index]); });
      body.append(row);
    }
    table.append(body);
    const tableWrap = document.createElement("div");
    tableWrap.className = "table-wrap";
    tableWrap.append(table);
    const cards = document.createElement("div");
    cards.className = "supplier-card-grid";
    const cardStockTarget = Math.max(...items.map((item) => Number(item.casesAvailable) || 0), 1);
    cards.innerHTML = items.map((item) => CatalogPage.cardHtml(item, common, cardStockTarget)).join("");
    // The cards give the quick view. The table under them keeps the spec
    // columns and the stock bars with their status word and Why button.
    root.replaceChildren(CatalogPage.facts(items, common), CatalogPage.filter(items, cards, common), cards, tableWrap);
  }

  static facts(items, common) {
    const list = document.createElement("dl");
    list.className = "store-facts";
    const facts = [
      [common.statItems, items.length],
      [common.statContract, items.filter((item) => isOnContract(item.itemId)).length],
      [common.statFast, fill(copyText(common.arrivesDay), { day: Math.min(...items.map((item) => item.arrivalDays)) })],
      [common.statCutoff, copyText(common.cutoff)],
    ];
    list.innerHTML = facts.map(([label, value]) => `<div><dt>${copyText(label)}</dt><dd>${value}</dd></div>`).join("");
    return list;
  }

  /** Buttons that show all cards, contract cards, or cards that arrive soon. */
  static filter(items, cards, common) {
    const bar = document.createElement("div");
    bar.className = "store-filter";
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", copyText(common.filterLabel));
    bar.innerHTML = [["all", common.filterAll], ["contract", common.filterContract], ["fast", common.filterStock]]
      .map(([id, label]) => `<button type="button" data-filter="${id}" aria-pressed="${id === "all"}">${copyText(label)}</button>`).join("")
      + '<p role="status"></p>';
    const show = (id) => {
      let n = 0;
      for (const card of cards.children) {
        const fits = id === "all" || (id === "contract" ? card.dataset.contract === "true" : Number(card.dataset.arrives) <= 2);
        card.hidden = !fits;
        if (fits) n += 1;
      }
      for (const button of bar.querySelectorAll("button")) button.setAttribute("aria-pressed", String(button.dataset.filter === id));
      bar.querySelector("p").textContent = fill(copyText(countEntry(common.shown, common.shownOne, n)), { n });
    };
    bar.addEventListener("click", (event) => {
      const button = event.target.closest("[data-filter]");
      if (button) show(button.dataset.filter);
    });
    show("all");
    return bar;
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
      const { boot } = await import("./runtime/index.js?v=dc5c08babf25");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js?v=dc5c08babf25", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      // Settings start closed, the same as on the desk. The status line says where to add a key.
      document.querySelector("#agent-app .ns-settings")?.removeAttribute("open");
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
  watchRedWords();
  await AssistantMount.start();
}
