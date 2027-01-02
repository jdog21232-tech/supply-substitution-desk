;(globalThis.deskBuilds ??= new Map()).set("screens.js", "ee803bce3edf");
// Desk screens 1 to 5. Decisions come from shared gate, units, coverage and plan.

import { COPY, countEntry } from "./shared/copy.mjs?v=ee803bce3edf";
import { gateItem } from "./shared/gate.mjs?v=ee803bce3edf";
import { coverSupply, coverageSpans } from "./shared/coverage.mjs?v=ee803bce3edf";
import { casesToEaches, formatCostPerEach, formatDollarsFromCents } from "./shared/units.mjs?v=ee803bce3edf";
import { quoteBySpec } from "./shared/quote.mjs?v=ee803bce3edf";
import { buildRequestText } from "./shared/request.mjs?v=ee803bce3edf";
import { quoteCardModel, showConsentCard } from "./consent.js?v=ee803bce3edf";
import { askSupplier } from "./registry.js?v=ee803bce3edf";
import { ActionBridgeClient } from "./runtime/action-transport.js?v=ee803bce3edf";
import { SiteActions, buildPlanSummary, planLineText } from "./site-actions.js?v=ee803bce3edf";
import { QuoteStore } from "./quotes.js?v=ee803bce3edf";
import { CONTRACTS, changeRows, contractFirst, isOnContract, replacesItem } from "./shared/contracts.mjs?v=ee803bce3edf";
import { reveal } from "./sections.js?v=ee803bce3edf";
import { barRule, barStatus, meterMarkup, statusWord, whyButton } from "./shared/bars.mjs?v=ee803bce3edf";
import { bindWhyDialog } from "./shared/why-dialog.mjs?v=ee803bce3edf";
import { productDetail, supplierRows } from "./shared/supply-detail.mjs?v=ee803bce3edf";
import { planCostDelta } from "./shared/plan-cost.mjs?v=ee803bce3edf";
import { Dashboard, dayRuns } from "./dashboard.js?v=ee803bce3edf";
import { deskDay } from "./shared/day.mjs?v=ee803bce3edf";
import { itemOnDay } from "./shared/dashboard.mjs?v=ee803bce3edf";

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const PRESETS = {
  M: {
    size: "M",
    spec: {
      category: "exam_glove",
      latex: "not_made_with_latex",
      sterility: "non_sterile",
      singleUse: "yes",
      material: "nitrile",
      grade: "medical_exam",
      powder: "powder_free",
      size: "M",
    },
    color: "blue",
    eachesPerBox: 100,
    boxesPerCase: 10,
    onHandEaches: 4000,
    dailyUseEaches: 1000,
    restockEaches: 14000,
    daysLeft: 4,
    restockDay: 12,
    safetyMarginDays: 3,
    targetDay: 15,
    usualPriceCentsPerCase: 8400,
  },
  L: {
    size: "L",
    spec: {
      category: "exam_glove",
      latex: "not_made_with_latex",
      sterility: "non_sterile",
      singleUse: "yes",
      material: "nitrile",
      grade: "medical_exam",
      powder: "powder_free",
      size: "L",
    },
    color: "blue",
    eachesPerBox: 100,
    boxesPerCase: 10,
    onHandEaches: 2000,
    dailyUseEaches: 500,
    restockEaches: 7000,
    daysLeft: 4,
    restockDay: 10,
    safetyMarginDays: 3,
    targetDay: 13,
    usualPriceCentsPerCase: 8400,
  },
};

function formatCount(value) {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function copyText(entry) {
  return entry && entry.text ? entry.text : "";
}

function daysLeftValue(n) {
  const bars = COPY["desk.bars"];
  return fill(copyText(countEntry(bars.daysLeftValue, bars.daysLeftValueOne, n)), { n });
}

function displayValue(field, value) {
  if (value === "not_stated" || value == null || value === "") {
    return copyText(COPY["desk.reasons"].values.not_stated);
  }
  const labels = COPY["desk.reasons"].values[field];
  if (labels && labels[value]) return copyText(labels[value]);
  return String(value);
}

function fill(template, values) {
  return String(template).replace(/\{([a-zA-Z]+)\}/g, (_, key) => (
    Object.hasOwn(values, key) ? String(values[key]) : ""
  ));
}

function moneyFromCents(cents) {
  return formatDollarsFromCents(cents);
}

function barWords() {
  const bars = COPY["desk.bars"];
  return {
    ok: copyText(bars.statusOk),
    low: copyText(bars.statusLow),
    critical: copyText(bars.statusCritical),
  };
}

function whyStatusLine(label, valueText, targetText, statusText, rule, daysLeft) {
  const bars = COPY["desk.bars"];
  const ruleShort = rule === "daysCritical"
    ? copyText(bars.whyRuleDays)
    : rule === "coverageLow"
      ? copyText(bars.whyRuleLow)
      : copyText(bars.whyRuleCritical);
  if (daysLeft) {
    const days = String(valueText).match(/\d+/);
    return fill(copyText(bars.whyStatusDays), {
      days: days ? days[0] : valueText,
      target: targetText,
      status: statusText,
      rule: ruleShort,
    });
  }
  return fill(copyText(bars.whyStatusBar), {
    bar: label,
    value: valueText,
    status: statusText,
    rule: ruleShort,
  });
}

function ruleText(rule) {
  const bars = COPY["desk.bars"];
  if (rule === "daysCritical") return copyText(bars.ruleDays);
  if (rule === "coverageLow") return copyText(bars.ruleLow);
  return copyText(bars.ruleCritical);
}

function meterDetail({ label, valueText, value, target, daysLeft = false, targetText }) {
  const bars = COPY["desk.bars"];
  const status = barStatus(value, target, { daysLeft });
  const statusText = statusWord(status, barWords());
  const rule = barRule(value, target, { daysLeft });
  return {
    status,
    statusText,
    whyLabel: status === "low" ? copyText(bars.whyLow) : copyText(bars.whyCritical),
    detail: {
      bar: fill(copyText(bars.triggeredBy), { bar: label }),
      value: fill(copyText(bars.valueVsTarget), { value: valueText, day: targetText }),
      target: "",
      rule: ruleText(rule),
      statusWord: statusText,
      statusLine: whyStatusLine(label, valueText, targetText, statusText, rule, daysLeft),
    },
  };
}

function deskMeter({ label, valueText, value, target, start = 0, end, daysLeft = false, targetText }) {
  const { status, statusText, whyLabel, detail } = meterDetail({ label, valueText, value, target, daysLeft, targetText });
  const ariaLabel = fill(copyText(COPY["desk.bars"].ariaLabel), { value: valueText, status: statusText });
  return meterMarkup({ label, valueText, status, statusText, ariaLabel, start, end, target, whyLabel, detail });
}

function icon(kind) {
  if (kind === "stop") {
    return '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor"/><rect x="4" y="7" width="8" height="2" class="icon-cut"/></svg>';
  }
  if (kind === "check") {
    return '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M4.5 8.2 7 10.6 11.6 5.4" fill="none" class="icon-stroke" stroke-width="1.8"/></svg>';
  }
  return '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor"/><rect x="7.2" y="4" width="1.6" height="5.2" class="icon-cut"/><rect x="7.2" y="10.4" width="1.6" height="1.6" class="icon-cut"/></svg>';
}

function supplierOrigin(id) {
  const link = document.querySelector("#link-" + id);
  return link ? new URL(link.href).origin : "";
}

function hostOf(origin) {
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
}

function contractChip(itemId) {
  const copy = COPY["desk.contract"];
  return isOnContract(itemId)
    ? `<span class="chip chip-contract">${escapeHtml(fill(copyText(copy.on), { number: CONTRACTS[itemId].number }))}</span>`
    : `<span class="chip chip-off">${copyText(copy.off)}</span>`;
}

export class DeskScreens {
  static session = null;

  static start(session) {
    DeskScreens.session = session;
    DeskScreens.size = "M";
    DeskScreens.applyPreset("M");
    DeskScreens.renderAll();
    DeskScreens.bindScenarioPicker();
    bindWhyDialog(
      document.body,
      document.querySelector("#why-dialog"),
      () => DeskScreens.nextStepText(),
      () => DeskScreens.whyExtra(),
    );
    DeskScreens.bindTransferDialog();
    DeskScreens.bindV5();
    Dashboard.bind(DeskScreens);
    // Labels on the day line are fitted again once the section is on screen.
    document.querySelector("#group-plan")?.addEventListener?.("toggle", () => DeskScreens.fitTimelineLabels());
  }

  static nextStepText() {
    const summary = DeskScreens.computedPlanSummary();
    if (!summary) return copyText(COPY["desk.bars"].seePlan);
    return fill(copyText(COPY["desk.bars"].nextPlan), { plan: summary });
  }

  static computedPlanSummary() {
    if (Dashboard.day > 0) return DeskScreens.daySummary(DeskScreens.picture());
    const current = DeskScreens.currentPlan();
    if (!current) return "";
    if (current.fromAnswers) return SiteActions.readComparison().planSummary;
    return buildPlanSummary(current.plan);
  }

  /**
   * The plan to show before the visitor opens the plan screen. Supplier
   * answers are used once there are any. Until then the plan is worked out
   * from the saved sample catalogs.
   *
   * :return: { plan, items, fromAnswers }, or null when there is no data.
   */
  static currentPlan() {
    const session = DeskScreens.session;
    if (!session || !session.store) return null;
    const source = DeskScreens.planSource();
    if (!source) return null;
    const { store, fromAnswers } = source;
    const { plan } = store.decisions({ request: session.request, scenario: session.scenario });
    return { plan, items: store.usableItems(), fromAnswers };
  }

  /** The quotes the plan is built from: supplier answers, else the saved catalogs. */
  static planSource() {
    const session = DeskScreens.session;
    if (session.store.usableItems().length > 0) return { store: session.store, fromAnswers: true };
    if (!DeskScreens.catalogs) return null;
    const store = new QuoteStore();
    for (const letter of ["a", "b", "c"]) {
      const catalog = DeskScreens.catalogs[letter];
      if (!catalog) return null;
      store.keep(letter, quoteBySpec(session.request.spec, catalog), session.request.spec);
    }
    return { store, fromAnswers: false };
  }

  /** The listed items for this request, each with its supplier letter. */
  static listedRows() {
    if (!DeskScreens.catalogs) return [];
    return supplierRows(DeskScreens.requestContext(), DeskScreens.catalogs).map((row) => ({
      ...row,
      supplierId: ["a", "b", "c"].find((id) => (DeskScreens.catalogs[id]?.items || []).some((item) => item.itemId === row.itemId)) || "",
    }));
  }

  /**
   * The one place the desk reads a day's figures: shared/day.mjs, given what
   * is on the page. The same inputs give the same kept answer.
   *
   * :param day: The selected day.
   * :return: The picture from deskDay.
   */
  static picture(day = Dashboard.day) {
    const session = DeskScreens.session;
    const source = DeskScreens.planSource();
    // Sample quotes are rebuilt on each read, so leave their time out of the key.
    const items = source ? source.store.usableItems().map(({ arrivalDate, ...item }) => item) : [];
    const input = {
      scenario: session.scenario,
      request: session.request,
      items,
      sites: DeskScreens.internalSites(),
      listed: DeskScreens.listedRows(),
      source: source?.fromAnswers ? "answers" : "saved",
      contacts: Object.fromEntries(["a", "b", "c"].map((id) => [id, session.store.supplierState(id).status])),
      restockLabel: copyText(COPY["desk.dash"].restockName),
      transferLabel: copyText(COPY["desk.v5"].sourceInHouse),
    };
    const key = JSON.stringify(input);
    if (key !== DeskScreens.pictureKey) {
      DeskScreens.pictureKey = key;
      DeskScreens.pictures = new Map();
    }
    if (!DeskScreens.pictures.has(day)) DeskScreens.pictures.set(day, deskDay({ ...input, day }));
    return DeskScreens.pictures.get(day);
  }

  /** The plan of a later day in words, from the day picture alone. */
  static daySummary(pic, sample = false) {
    const copy = COPY["desk.plan"];
    const { day } = pic;
    if (!pic.lines.length) return fill(copyText(pic.noHelp ? copy.dayNoHelp : copy.dayNotNeeded), { day });
    const head = fill(copyText(sample ? copy.daySample : copy.dayPlan), {
      day,
      lines: planLineText(pic.lines),
      reach: pic.reachDay,
      total: moneyFromCents(pic.totalCents),
    });
    return pic.emptyDays ? head + " " + DeskScreens.emptyLine(pic) : head;
  }

  static emptyLine(pic) {
    const copy = COPY["desk.plan"];
    return fill(copyText(countEntry(copy.dayEmpty, copy.dayEmptyOne, pic.emptyDays)), { n: pic.emptyDays, days: dayRuns(pic.emptyRuns) });
  }

  /** Draw the sections again for the day on the bar, keeping the reader's place. */
  static followDay() {
    const root = document.querySelector("#sections");
    const active = root?.contains(document.activeElement) ? document.activeElement : null;
    const marks = ["data-supplier-card", "data-transfer", "data-ask-supplier", "data-jump"];
    const mark = active && marks.find((name) => active.hasAttribute(name));
    const again = active?.id ? "#" + active.id : mark ? `[${mark}="${CSS.escape(active.getAttribute(mark))}"]` : "";
    const folds = () => [...document.querySelectorAll("#screen-results details, #screen-plan details")];
    const open = folds().map((fold) => fold.open);
    DeskScreens.renderBlock();
    DeskScreens.renderShortageLine();
    DeskScreens.renderInternal();
    DeskScreens.renderResults();
    DeskScreens.renderPlan();
    folds().forEach((fold, index) => { fold.open = Boolean(open[index]); });
    if (again) document.querySelector(again)?.focus({ preventScroll: true });
  }

  /**
   * Status of the days-left figure, with its Why button.
   *
   * :return: { status, statusText, why }.
   */
  static daysLeftStatus(day = Dashboard.day) {
    const { scenario } = DeskScreens.session;
    const { targetDay, dailyUseEaches } = scenario;
    const pic = day > 0 ? DeskScreens.picture(day) : null;
    const value = (pic ? pic.stock : scenario.onHandEaches) / dailyUseEaches;
    const goal = pic ? pic.goalDays : targetDay;
    const { status, statusText, whyLabel, detail } = meterDetail({
      label: copyText(COPY["desk.shortage"].daysLeft),
      valueText: daysLeftValue(Math.floor(value)),
      value,
      target: goal,
      daysLeft: true,
      targetText: String(targetDay),
    });
    return { status, statusText, why: whyButton(status, whyLabel, detail), value, goal };
  }

  /**
   * Each sample item with its days left and status on a day. The current item
   * uses the edited numbers. No order is counted for any of them: by a day,
   * each one has only used its stock and taken its own regular restock.
   */
  static watchItems(day = 0) {
    return (DeskScreens.examples || []).map((example) => {
      const gloves = example.id === "gloves";
      const current = example.id === (DeskScreens.scenarioId || "gloves");
      const size = gloves && current && DeskScreens.size === "L" ? "L" : "M";
      const row = current ? DeskScreens.session.scenario : gloves ? PRESETS.M : example;
      const { daysLeft, status } = itemOnDay({ scenario: row, targetDay: row.restockDay + row.safetyMarginDays, day });
      const name = gloves ? COPY["desk.block"][size === "L" ? "headingL" : "heading"] : COPY["desk.scenarios"][example.headingKey];
      return {
        id: example.id,
        size,
        name: copyText(name),
        current,
        daysLeft,
        status,
      };
    });
  }

  static bindScenarioPicker() {
    const picker = document.querySelector("#scenario-picker");
    if (!picker || picker.dataset.bound === "1") return;
    picker.dataset.bound = "1";
    picker.addEventListener("change", () => {
      DeskScreens.applyExample(picker.value);
    });
  }

  static applyExample(id) {
    const examples = DeskScreens.examples || [];
    const example = examples.find((item) => item.id === id) || examples[0];
    DeskScreens.size = "M";
    if (!example || example.id === "gloves") {
      DeskScreens.scenarioId = "gloves";
      DeskScreens.applyPreset("M");
    } else {
      DeskScreens.applyScenario(example);
    }
    DeskScreens.clearAnswers();
    DeskScreens.requestedTransfers = new Set();
    DeskScreens.renderAll();
  }

  /**
   * Load one non-glove sample scenario: its spec, product and numbers.
   *
   * :param example: Scenario row from scenarios.json.
   */
  static applyScenario(example) {
    const session = DeskScreens.session;
    DeskScreens.scenarioId = example.id;
    session.spec = { ...example.spec };
    session.request = {
      spec: { ...example.spec },
      color: example.color,
      eachesPerBox: example.eachesPerBox,
      boxesPerCase: example.boxesPerCase,
    };
    DeskScreens.productName = example.name;
    DeskScreens.productNumber = example.itemNumber;
    session.scenario = {
      onHandEaches: example.onHandEaches,
      dailyUseEaches: example.dailyUseEaches,
      restockEaches: example.restockEaches,
      restockDay: example.restockDay,
      safetyMarginDays: example.safetyMarginDays,
      targetDay: example.restockDay + example.safetyMarginDays,
      usualPriceCentsPerCase: example.usualPriceCentsPerCase,
    };
    SiteActions.spec = session.spec;
    SiteActions.request = session.request;
    SiteActions.scenario = session.scenario;
    SiteActions.store = session.store;
  }

  /**
   * Put the current scenario back to its sample numbers.
   * Gloves keep the chosen size. Any other scenario reloads its own data,
   * so the heading, product, numbers and suppliers stay one scenario.
   */
  static reloadScenario() {
    const id = DeskScreens.scenarioId || "gloves";
    const example = (DeskScreens.examples || []).find((item) => item.id === id);
    if (example && example.id !== "gloves") {
      DeskScreens.applyScenario(example);
      return;
    }
    DeskScreens.scenarioId = "gloves";
    DeskScreens.applyPreset(DeskScreens.size === "L" ? "L" : "M");
  }

  /**
   * Forget every supplier answer and the saved-answers choice.
   */
  static clearAnswers() {
    const session = DeskScreens.session;
    session.store.raw.clear();
    session.store.state.clear();
    session.store.log = [];
    DeskScreens.useSaved = false;
    session.savedAnswers = false;
    document.querySelector("#consent-root")?.replaceChildren();
  }

  static applyPreset(size) {
    const preset = PRESETS[size];
    const session = DeskScreens.session;
    session.size = size;
    DeskScreens.productName = size === "L" ? "Blue nitrile exam glove, size L" : "Blue nitrile exam glove, size M";
    DeskScreens.productNumber = size === "L" ? "H-201" : "H-101";
    session.spec = { ...preset.spec };
    session.request = {
      spec: { ...preset.spec },
      color: preset.color,
      eachesPerBox: preset.eachesPerBox,
      boxesPerCase: preset.boxesPerCase,
    };
    session.scenario = {
      onHandEaches: preset.onHandEaches,
      dailyUseEaches: preset.dailyUseEaches,
      restockEaches: preset.restockEaches,
      restockDay: preset.restockDay,
      safetyMarginDays: preset.safetyMarginDays,
      targetDay: preset.restockDay + preset.safetyMarginDays,
      usualPriceCentsPerCase: preset.usualPriceCentsPerCase,
    };
    SiteActions.spec = session.spec;
    SiteActions.request = session.request;
    SiteActions.scenario = session.scenario;
    SiteActions.store = session.store;
  }

  static renderAll() {
    Dashboard.syncDay(DeskScreens);
    const consentHeading = document.querySelector("#consent-heading");
    if (consentHeading) {
      consentHeading.textContent = copyText(COPY["desk.consent"].heading);
    }
    const consentIntro = document.querySelector("#consent-intro");
    if (consentIntro) consentIntro.textContent = copyText(COPY["desk.dash"].consentIntro);
    DeskScreens.renderBlock();
    DeskScreens.renderShortage();
    DeskScreens.renderChanges();
    DeskScreens.renderInternal();
    DeskScreens.renderResults();
    DeskScreens.renderPlan();
    DeskScreens.renderHolds();
    DeskScreens.renderPrivacy();
    Dashboard.render(DeskScreens);
  }

  static renderBlock() {
    const block = COPY["desk.block"];
    const root = document.querySelector("#screen-block");
    const example = (DeskScreens.examples || []).find((item) => item.id === DeskScreens.scenarioId);
    const custom = example && example.id !== "gloves";
    const heading = custom
      ? copyText(COPY["desk.scenarios"][example.headingKey])
      : copyText(DeskScreens.size === "L" ? block.headingL : block.heading);
    const days = DeskScreens.daysLeftStatus();
    root.innerHTML = `
      <h2 id="block-heading">${heading}</h2>
      ${DeskScreens.regularItemDetail()}
      <div class="desk-split">
        <div class="card days-card" data-level="${days.status}">
          <div class="timeline">${deskMeter({
            label: copyText(COPY["desk.shortage"].daysLeft),
            valueText: daysLeftValue(Math.floor(days.value)),
            value: days.value,
            target: days.goal,
            end: days.value,
            daysLeft: true,
            targetText: String(DeskScreens.session.scenario.targetDay),
          })}</div>
        </div>
        ${DeskScreens.sideSummary()}
      </div>
      <h3 id="supplier-list">${copyText(COPY["desk.v5"].suppliersHeading)}</h3>
      <div class="supplier-card-grid">${DeskScreens.supplierCards()}</div>
      <div class="actions block-actions">
        <p class="quiet" id="saved-example"${DeskScreens.session.store.log.length ? " hidden" : ""}>${copyText(block.savedExample)}</p>
        <button type="button" id="walkthrough-button" class="ghost">${copyText(block.walkthroughButton)}</button>
        <button type="button" id="ask-suppliers-button" hidden>${copyText(block.askSuppliersButton)}</button>
      </div>
    `;
    const ask = root.querySelector("#ask-suppliers-button");
    const walk = root.querySelector("#walkthrough-button");
    if (!ask.dataset.bound) {
      ask.dataset.bound = "1";
      ask.addEventListener("click", () => {
        DeskScreens.useSaved = false;
        DeskScreens.session.savedAnswers = false;
        DeskScreens.askSuppliers();
      });
    }
    if (!walk.dataset.bound) {
      walk.dataset.bound = "1";
      walk.addEventListener("click", () => {
        DeskScreens.startWalkthrough();
      });
    }
  }

  static renderShortage() {
    const shortage = COPY["desk.shortage"];
    const session = DeskScreens.session;
    const scenario = session.scenario;
    const root = document.querySelector("#screen-shortage");
    root.innerHTML = `
      <h2 id="shortage-heading">${copyText(shortage.heading)}</h2>
      ${DeskScreens.scenarioId && DeskScreens.scenarioId !== "gloves" ? "" : `<div class="actions">
        <button type="button" id="size-m" class="${DeskScreens.size === "M" ? "" : "ghost"}">${copyText(shortage.sizeM)}</button>
        <button type="button" id="size-l" class="${DeskScreens.size === "L" ? "" : "ghost"}">${copyText(shortage.sizeL)}</button>
      </div>`}
      <div class="shortage-grid">
        <div class="shortage-form">
          <div><label for="on-hand">${copyText(shortage.onHand)}</label>
          <input id="on-hand" type="number" min="0" step="1" value="${scenario.onHandEaches}"></div>
          <div><label for="daily-use">${copyText(shortage.dailyUse)}</label>
          <input id="daily-use" type="number" min="0" step="1" value="${scenario.dailyUseEaches}"></div>
          <div><label for="restock-day">${copyText(shortage.restockDay)}</label>
          <input id="restock-day" type="number" min="0" step="1" value="${scenario.restockDay}"></div>
          <div><label for="safety-margin">${copyText(shortage.safetyMargin)}</label>
          <input id="safety-margin" type="number" min="0" step="1" value="${scenario.safetyMarginDays}"></div>
        </div>
        <div>
          <p class="shortage-line" id="shortage-line"></p>
          <p id="daily-use-error" class="card-blocked" hidden>${copyText(shortage.dailyUseError)}</p>
        </div>
      </div>
    `;
    DeskScreens.renderShortageLine();
    root.querySelector("#size-m")?.addEventListener("click", () => {
      DeskScreens.size = "M";
      DeskScreens.scenarioId = "gloves";
      DeskScreens.applyPreset("M");
      DeskScreens.renderAll();
    });
    root.querySelector("#size-l")?.addEventListener("click", () => {
      DeskScreens.size = "L";
      DeskScreens.scenarioId = "gloves";
      DeskScreens.applyPreset("L");
      DeskScreens.renderAll();
    });
    for (const id of ["on-hand", "daily-use", "restock-day", "safety-margin"]) {
      root.querySelector("#" + id).addEventListener("change", () => DeskScreens.readShortageForm());
    }
  }

  // Only this line follows the day, so typed numbers stay in their boxes.
  static renderShortageLine() {
    const line = document.querySelector("#shortage-line");
    if (!line) return;
    const shortage = COPY["desk.shortage"];
    const scenario = DeskScreens.session.scenario;
    const day = Dashboard.day;
    const left = day > 0 ? DeskScreens.picture(day).daysLeft : Math.floor(scenario.onHandEaches / scenario.dailyUseEaches);
    const target = scenario.restockDay + scenario.safetyMarginDays;
    const when = day > 0 ? fill(copyText(shortage.onDay), { day }) + " " : "";
    line.innerHTML = `<b>${when}${daysLeftValue(left)}.</b> ${fill(copyText(shortage.summary), { target, price: moneyFromCents(scenario.usualPriceCentsPerCase) })} <span class="quiet">${copyText(shortage.staysHere)}${day > 0 ? " " + copyText(shortage.formToday) : ""}</span>`;
  }

  static readShortageForm() {
    const session = DeskScreens.session;
    const daily = Number(document.querySelector("#daily-use").value);
    const error = document.querySelector("#daily-use-error");
    if (!(daily > 0)) {
      error.hidden = false;
      return;
    }
    error.hidden = true;
    session.scenario.onHandEaches = Number(document.querySelector("#on-hand").value);
    session.scenario.dailyUseEaches = daily;
    session.scenario.restockDay = Number(document.querySelector("#restock-day").value);
    session.scenario.safetyMarginDays = Number(document.querySelector("#safety-margin").value);
    session.scenario.targetDay = session.scenario.restockDay + session.scenario.safetyMarginDays;
    SiteActions.scenario = session.scenario;
    Dashboard.syncDay(DeskScreens);
    // Every screen that shows a number computed from the form is drawn again:
    // the days-left card and plan teaser on the first screen, the transfer
    // source on the in-house screen, then results and plan.
    DeskScreens.renderBlock();
    DeskScreens.renderShortage();
    DeskScreens.renderChanges();
    DeskScreens.renderInternal();
    DeskScreens.renderResults();
    DeskScreens.renderPlan();
    Dashboard.render(DeskScreens);
  }

  static async askSuppliers() {
    if (DeskScreens.asking) return;
    DeskScreens.asking = true;
    try {
      // Asking is a real action, so it happens today.
      Dashboard.goToday();
      const session = DeskScreens.session;
      const root = document.querySelector("#consent-root");
      root.replaceChildren();
      DeskScreens.consentDecisions = [];
      const dialog = document.querySelector("#consent-dialog");
      if (dialog && !dialog.open) dialog.showModal?.();
      const approvedText = buildRequestText(session.spec);
      for (const supplierId of ["a", "b", "c"]) {
        const origin = supplierOrigin(supplierId);
        await askSupplier({
          supplierId,
          host: hostOf(origin),
          spec: session.spec,
          proposed: approvedText,
          mode: "nokey",
          store: session.store,
          show: async (card) => {
            // The dialog stays open between cards. The summary closes it.
            const decision = await showConsentCard(card, root, { keepOpen: true });
            DeskScreens.consentDecisions.push({ title: card.title, decision, supplierId });
            return decision;
          },
          callQuote: (id, args) => DeskScreens.callQuote(id, args),
        });
      }
      DeskScreens.renderResults();
      DeskScreens.renderPlan();
      DeskScreens.renderHolds();
      DeskScreens.renderPrivacy();
      Dashboard.render(DeskScreens);
      const savedExample = document.querySelector("#saved-example");
      if (savedExample) savedExample.hidden = session.store.log.length > 0;
      DeskScreens.renderSavedOffer();
      DeskScreens.showConsentSummary();
      reveal("#screen-results");
    } finally {
      DeskScreens.asking = false;
    }
  }

  static showConsentSummary() {
    const dialog = document.querySelector("#consent-dialog");
    const mount = dialog?.querySelector("[data-consent-card]");
    if (!dialog || !mount) return;
    const copy = COPY["desk.consent"];
    const allowed = (DeskScreens.consentDecisions || []).filter((row) => row.decision === "allow").map((row) => String(row.supplierId || "").toUpperCase());
    const skipped = (DeskScreens.consentDecisions || []).filter((row) => row.decision !== "allow").map((row) => String(row.supplierId || "").toUpperCase());
    mount.innerHTML = `<h3>${copyText(copy.summaryHeading)}</h3>
      <p>${fill(copyText(copy.summaryAllowedList), { list: allowed.join(", ") || copyText(copy.declined) })}</p>
      <p>${fill(copyText(copy.summarySkippedList), { list: skipped.join(", ") || copyText(copy.summaryNone) })}</p>
      <button type="button" data-consent-done>${copyText(copy.summaryDone)}</button>`;
    mount.querySelector("[data-consent-done]")?.addEventListener("click", () => dialog.close());
    if (typeof dialog.showModal === "function" && !dialog.open) dialog.showModal();
  }

  static renderSavedOffer() {
    const walk = COPY["desk.walkthrough"];
    const session = DeskScreens.session;
    const host = document.querySelector("#walkthrough-saved");
    const unreachable = ["a", "b", "c"].filter((id) => session.store.supplierState(id).status === "unreachable");
    if (!unreachable.length) {
      host.replaceChildren();
      return;
    }
    const names = unreachable.map((id) => copyText(COPY["desk.common"]["supplier" + id.toUpperCase()]));
    host.innerHTML = `
      <p>${names.map((name) => fill(copyText(walk.unreachable), { supplier: name })).join(" ")}</p>
      <button type="button" id="use-saved-button">${copyText(walk.useSavedButton)}</button>
      <p class="quiet">${copyText(walk.savedLabel)}</p>
    `;
    host.querySelector("#use-saved-button").addEventListener("click", () => {
      DeskScreens.loadSavedAnswers();
    });
  }

  static async loadSavedAnswers() {
    const session = DeskScreens.session;
    DeskScreens.clearAnswers();
    DeskScreens.useSaved = true;
    session.savedAnswers = true;
    await DeskScreens.askSuppliers();
  }

  static async callQuote(supplierId, args) {
    if (DeskScreens.useSaved) {
      return DeskScreens.savedQuote(supplierId, args);
    }
    const origin = supplierOrigin(supplierId);
    const client = new ActionBridgeClient(origin + "/bridge/action-bridge.html", supplierId);
    try {
      await client.connect();
      return await client.request("execute", {
        name: "quote_by_spec",
        args,
        requestId: "desk-" + supplierId + "-" + Date.now(),
        slyData: {},
      });
    } finally {
      client.dispose();
    }
  }

  static async savedQuote(supplierId, args) {
    const response = await fetch(new URL("./saved/" + supplierId + ".json?v=ee803bce3edf", import.meta.url));
    if (!response.ok) {
      throw new Error("saved");
    }
    const catalog = await response.json();
    return quoteBySpec(args, catalog);
  }

  static itemById(itemId) {
    return DeskScreens.session.store.usableItems().find((item) => item.itemId === itemId);
  }

  static resultLabel(gate) {
    const results = COPY["desk.results"];
    if (gate.result === "meets_all_listed_specs") return copyText(results.meetsAllListedSpecs);
    if (gate.result === "nonclinical_differences") return copyText(results.nonclinicalDifferences);
    const first = gate.reasons[0] && gate.reasons[0].text;
    if (first && first.includes("contains latex")) return copyText(results.blockedContainsLatex);
    if (first && first.includes("Latex") && first.includes("not stated")) return copyText(results.blockedLatexNotStated);
    if (first && first.includes("Powder") && first.includes("not stated")) return copyText(results.blockedPowderNotStated);
    return copyText(results.blocked);
  }

  static resultClass(gate) {
    if (gate.result === "meets_all_listed_specs") return "card-meets";
    if (gate.result === "nonclinical_differences") return "card-note";
    return "card-blocked";
  }

  static resultIcon(gate) {
    if (gate.result === "meets_all_listed_specs") return icon("check");
    if (gate.result === "nonclinical_differences") return icon("note");
    return icon("stop");
  }

  static fieldsCompared(item, gate) {
    const reasons = COPY["desk.reasons"];
    const request = DeskScreens.session.request;
    const parts = [];
    const fields = Object.keys(item.spec || {});
    for (const field of fields) {
      const label = reasons.fields[field] ? copyText(reasons.fields[field]) : field;
      parts.push(label + ": " + displayValue(field, item.spec[field]));
    }
    parts.push(copyText(reasons.fields.color) + ": " + item.color);
    parts.push(copyText(reasons.fields.eachesPerBox) + ": " + item.eachesPerBox);
    if (gate.nonclinical && gate.nonclinical.length) {
      parts.push(gate.nonclinical.map((note) => note.text || note).join(", "));
    }
    if (gate.reasons && gate.reasons.length) {
      parts.push(gate.reasons.map((reason) => reason.text).join(", "));
    }
    parts.push(copyText(reasons.fields.latex) + " requested " + displayValue("latex", request.spec.latex));
    return parts.join("; ");
  }

  static daysAdded(item, scenario = DeskScreens.session.scenario) {
    const before = coverSupply({
      onHandEaches: scenario.onHandEaches,
      dailyUseEaches: scenario.dailyUseEaches,
      deliveries: [],
    });
    const after = coverSupply({
      onHandEaches: scenario.onHandEaches,
      dailyUseEaches: scenario.dailyUseEaches,
      deliveries: [{
        arrivalDays: item.arrivalDays,
        eaches: casesToEaches(item.casesAvailable, item.eachesPerBox, item.boxesPerCase),
      }],
    });
    // On a later day the days without stock before arrival are not days added.
    const empty = Dashboard.day > 0 ? after.gap : 0;
    return Math.floor(after.reach - empty) - Math.floor(before.reach);
  }

  static renderResults() {
    const results = COPY["desk.results"];
    const session = DeskScreens.session;
    const root = document.querySelector("#screen-results");
    const waiting = session.store.usableItems().length === 0;
    root.classList?.toggle("is-short", waiting);
    const day = Dashboard.day;
    const scenario = day > 0 ? DeskScreens.picture(day).planScenario : session.scenario;
    const decisions = session.store.decisions({ request: session.request, scenario });
    const rankedRows = decisions.ranked.ranked.map((row) => {
      const item = DeskScreens.itemById(row.itemId);
      if (!item) return "";
      const gate = gateItem(session.request, item);
      const eaches = casesToEaches(item.casesAvailable, item.eachesPerBox, item.boxesPerCase);
      return `<tr>
        <td><span class="item-code">${escapeHtml(item.itemId)}</span>${contractChip(item.itemId)}<details class="notice-fold"><summary>${copyText(COPY["desk.v5"].comparedFields)}</summary>${DeskScreens.fieldChips(item, gate)}</details></td>
        <td>${escapeHtml(item.supplierId.toUpperCase())}</td>
        <td class="result-${gate.result === "meets_all_listed_specs" ? "pass" : "note"}">${DeskScreens.resultIcon(gate)}${DeskScreens.resultLabel(gate)}</td>
        <td>${gate.nonclinical && gate.nonclinical.length ? gate.nonclinical.map((note) => `<span class="chip chip-diff">${escapeHtml(note.text || note)}</span>`).join(" ") : ""}</td>
        <td>${fill(copyText(results.arrivesDay), { day: day + item.arrivalDays })}</td>
        <td>${item.casesAvailable}</td>
        <td>${eaches}</td>
        <td>${formatCostPerEach(item.priceCentsPerCase, casesToEaches(1, item.eachesPerBox, item.boxesPerCase))}</td>
        <td>${DeskScreens.daysAdded(item, scenario)}</td>
        <td class="quote-time">${DeskScreens.quoteTime(session.store.rawQuote(item.supplierId)?.quotedAt)}</td>
      </tr>`;
    }).join("");
    const blockedRows = decisions.blocked.map((row) => {
      const item = DeskScreens.itemById(row.itemId);
      if (!item) return "";
      const gate = gateItem(session.request, item);
      return `<tr>
        <td><span class="item-code">${escapeHtml(item.itemId)}</span> ${contractChip(item.itemId)}</td>
        <td>${escapeHtml(item.supplierId.toUpperCase())}</td>
        <td class="result-blocked">${icon("stop")}${DeskScreens.resultLabel(gate)}</td>
        <td>${(gate.reasons || []).map((reason) => `<span class="chip chip-blocked">${escapeHtml(reason.text)}</span>`).join(" ")} <span class="latex-chip">${copyText(COPY["desk.reasons"].fields.latex)}: ${copyText(COPY["desk.reasons"].values.latex.not_made_with_latex)}</span></td>
        <td>${fill(copyText(results.arrivesDay), { day: day + item.arrivalDays })}</td>
        <td>${item.casesAvailable}</td>
        <td>${casesToEaches(item.casesAvailable, item.eachesPerBox, item.boxesPerCase)}</td>
        <td>${formatCostPerEach(item.priceCentsPerCase, casesToEaches(1, item.eachesPerBox, item.boxesPerCase))}</td>
        <td>${DeskScreens.daysAdded(item, scenario)}</td>
        <td class="quote-time">${DeskScreens.quoteTime(session.store.rawQuote(item.supplierId)?.quotedAt)}</td>
      </tr>`;
    }).join("");
    const statusLines = ["a", "b", "c"].map((id) => {
      const state = session.store.supplierState(id);
      if (state.status === "declined") {
        return `<p>${copyText(COPY["desk.common"]["supplier" + id.toUpperCase()])}: ${copyText(results.notAsked)}</p>`;
      }
      if (state.status === "unreachable" || state.status === "bad") {
        return `<p>${state.message}</p>`;
      }
      return "";
    }).join("");
    root.innerHTML = `
      <h2 id="results-heading">${copyText(results.heading)}</h2>
      ${waiting ? `<p>${copyText(COPY["desk.dash"].waitingResults)}</p>` : ""}
      ${statusLines}
      ${session.store.usableItems().length ? `<h3>${copyText(results.rankedHeading)}</h3>
      <p class="quiet">${copyText(COPY["desk.contract"].ranking)}</p>
      ${rankedRows ? `<div class="table-wrap"><table class="result-table"><thead><tr>
        <th>${copyText(results.colItem)}</th>
        <th>${copyText(results.colSupplier)}</th>
        <th>${copyText(results.colResult)}</th>
        <th>${copyText(COPY["desk.v5"].notesColumn)}</th>
        <th>${copyText(results.colArrival)}</th>
        <th>${copyText(results.colCases)}</th>
        <th>${copyText(results.colEaches)}</th>
        <th>${copyText(results.colCostPerEach)}</th>
        <th>${copyText(results.colDaysAdded)}</th>
        <th>${copyText(results.colQuotedAt)}</th>
      </tr></thead><tbody>${rankedRows}</tbody></table></div>` : `<p>${copyText(results.emptyRanked)}</p>`}
      <h3>${copyText(results.blockedHeading)}</h3>
      ${blockedRows ? `<div class="table-wrap"><table class="result-table"><thead><tr>
        <th>${copyText(results.colItem)}</th>
        <th>${copyText(results.colSupplier)}</th>
        <th>${copyText(results.colResult)}</th>
        <th>${copyText(COPY["desk.v5"].notesColumn)}</th>
        <th>${copyText(results.colArrival)}</th>
        <th>${copyText(results.colCases)}</th>
        <th>${copyText(results.colEaches)}</th>
        <th>${copyText(results.colCostPerEach)}</th>
        <th>${copyText(results.colDaysAdded)}</th>
        <th>${copyText(results.colQuotedAt)}</th>
      </tr></thead><tbody>${blockedRows}</tbody></table></div>` : `<p>${copyText(results.emptyBlocked)}</p>`}
      <div class="actions">
        <button type="button" id="see-plan-button">${copyText(results.seePlan)}</button>
      </div>` : ""}
    `;
    // On a phone each row is a card, so every cell carries its column name.
    for (const table of root.querySelectorAll?.(".result-table") || []) {
      const names = [...table.querySelectorAll("th")].map((th) => th.textContent);
      for (const row of table.querySelectorAll("tbody tr")) [...row.children].forEach((td, index) => { td.dataset.label = names[index]; });
    }
    root.querySelector("#see-plan-button")?.addEventListener("click", () => {
      reveal("#screen-plan");
    });
  }

  static changes() {
    const items = ["a", "b", "c"].flatMap((id) => DeskScreens.catalogs?.[id]?.items || []);
    return changeRows(items);
  }

  /** The weekly notice as plain text. It is only copied, never sent. */
  static noticeText(rows) {
    const copy = COPY["desk.changes"];
    const contract = COPY["desk.contract"];
    const lines = rows.map((row) => {
      const where = [
        row.usageEaches ? copyText(copy.whereUsage) : "",
        row.openPos ? fill(copyText(countEntry(copy.wherePo, copy.wherePoOne, row.openPos)), { n: row.openPos }) : "",
        row.parPlaces ? fill(copyText(countEntry(copy.wherePar, copy.whereParOne, row.parPlaces)), { n: row.parPlaces }) : "",
      ].filter(Boolean).join(", ") || copyText(copy.whereNone);
      return "- " + fill(copyText(row.next ? copy.noticeLine : copy.noticeNone), {
        old: row.oldItem,
        name: copyText(copy.names[row.kind]),
        next: row.newItem,
        contract: (row.onContract ? fill(copyText(contract.on), { number: CONTRACTS[row.newItem].number }) : copyText(contract.off)).toLowerCase().replace("sc-", "SC-"),
        where,
      });
    });
    return [copyText(copy.noticeTitle), ...lines].join("\n");
  }

  static renderChanges() {
    const root = document.querySelector("#screen-changes");
    if (!root) return;
    const copy = COPY["desk.changes"];
    // What needs a decision comes first, then what needs updating.
    const rank = (row) => (!row.next ? 0 : row.places > 0 ? 1 : 2);
    const rows = DeskScreens.changes().sort((a, b) => rank(a) - rank(b));
    const reasons = { pack: copy.reasonPack, maker: copy.reasonMaker, contract: copy.reasonContract };
    const body = rows.map((row) => {
      const state = !row.next
        ? copyText(copy.pick)
        : row.places === 0
          ? copyText(copy.clean)
          : fill(copyText(countEntry(copy.places, copy.placesOne, row.places)), { n: row.places });
      const cells = [
        [copy.colOld, `<span class="item-code old-item">${escapeHtml(row.oldItem)}</span> <span class="quiet">${copyText(copy.names[row.kind])}</span>`],
        [copy.colReason, copyText(reasons[row.reason])],
        [copy.colNew, row.next
          ? `<span class="path-arrow" aria-hidden="true"></span><span class="item-code">${escapeHtml(row.newItem)}</span> ${contractChip(row.newItem)}${row.betterItem ? ` <span class="better">${escapeHtml(fill(copyText(copy.better), { item: row.betterItem }))}</span>` : ""}`
          : copyText(copy.noNew)],
        [copy.colUsage, formatCount(row.usageEaches)],
        [copy.colPo, row.openPos],
        [copy.colPar, row.parPlaces],
        [copy.colState, row.next && row.places === 0 ? `<span class="chip chip-passed">${state}</span>` : `<span class="flag" data-level="${row.next ? "low" : "critical"}">${state}</span>`],
      ];
      const level = !row.next ? "critical" : row.places > 0 ? "low" : "";
      return `<tr${level ? ` data-level="${level}"` : ""}>${cells.map(([label, html]) => `<td data-label="${copyText(label)}">${html}</td>`).join("")}</tr>`;
    }).join("");
    root.innerHTML = `
      <h2 id="changes-heading" class="sr-only">${copyText(copy.heading)}</h2>
      <div class="table-wrap"><table class="supply-table change-table"><thead><tr>${[copy.colOld, copy.colReason, copy.colNew, copy.colUsage, copy.colPo, copy.colPar, copy.colState]
        .map((label) => `<th scope="col">${copyText(label)}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div>
      <details class="notice-fold"><summary>${copyText(copy.noticeLabel)}</summary>
      <pre class="notice" id="change-notice" tabindex="0">${escapeHtml(DeskScreens.noticeText(rows))}</pre>
      <div class="actions">
        <button type="button" class="ghost" id="copy-notice">${copyText(copy.copyNotice)}</button>
        <p class="quiet" id="copy-notice-status" role="status"></p>
      </div></details>`;
    root.querySelector("#copy-notice").addEventListener("click", async () => {
      const status = root.querySelector("#copy-notice-status");
      try {
        await navigator.clipboard.writeText(root.querySelector("#change-notice").textContent);
        status.textContent = copyText(copy.copied);
      } catch {
        status.textContent = copyText(copy.copyFailed);
      }
    });
  }

  static renderPlan() {
    const planCopy = COPY["desk.plan"];
    const session = DeskScreens.session;
    const root = document.querySelector("#screen-plan");
    const day = Dashboard.day;
    const pic = day > 0 ? DeskScreens.picture(day) : null;
    const decisions = session.store.decisions({
      request: session.request,
      scenario: session.scenario,
    });
    SiteActions.store = session.store;
    SiteActions.request = session.request;
    SiteActions.scenario = session.scenario;
    const waiting = session.store.usableItems().length === 0;
    // Before any supplier is asked, this section shows the same sample plan as
    // the dashboard and its tile, and says what in-house stock does alone.
    const asked = ["a", "b", "c"].some((id) => session.store.supplierState(id).status !== "idle");
    // Asked and nothing usable came back: there is no plan to show on any day.
    const silent = waiting && asked;
    const dayPlan = pic && !silent ? { lines: pic.lines, totalCents: pic.totalCents, reach: pic.reachDay, message: null } : null;
    const plan = dayPlan && !waiting ? dayPlan : decisions.plan;
    const samplePlan = waiting && !asked ? dayPlan || DeskScreens.currentPlan()?.plan : null;
    const sample = samplePlan?.lines.length ? samplePlan : null;
    const shown = sample || plan;
    const briefs = COPY["desk.briefs"];
    const headline = pic && !silent ? DeskScreens.daySummary(pic, Boolean(sample))
      : sample
        ? fill(copyText(briefs.planSaved), { day: Math.min(Math.floor(sample.reach), session.scenario.targetDay), cost: moneyFromCents(sample.totalCents) })
        : SiteActions.readComparison().planSummary;
    // Said where the day figures cover days that the plan does not count.
    const restockNote = pic && !silent && pic.planEmptyAhead !== pic.emptyAhead ? `<p class="quiet">${copyText(planCopy.noRestockCount)}</p>` : "";
    const cost = planCostDelta(shown, session.scenario.usualPriceCentsPerCase);
    const lines = shown.lines.map((line) => escapeHtml(fill(copyText(countEntry(planCopy.planCases, planCopy.planCasesOne, line.cases)), {
      item: line.itemId,
      cases: line.cases,
    }))).join(", ");
    root.innerHTML = `
      <h2 id="plan-heading">${copyText(planCopy.heading)}</h2>
      <section class="recommendation" id="recommendation"${plan.message && session.store.usableItems().length ? ' data-level="critical"' : ""}>
        <p class="plan-headline" id="plan-headline">${escapeHtml(headline)}</p>
        ${sample ? `<p class="plan-headline plan-in-house" id="plan-in-house">${DeskScreens.inHouseOnlyLine()}</p>` : ""}
        ${waiting ? `<p class="quiet">${copyText(COPY["desk.dash"].waitingPlan)}</p>` : ""}${restockNote}
        <ol class="step-list">
          <li><span class="step-badge">1</span><div><b>${copyText(COPY["desk.v5"].stepTransfer)}</b><p>${DeskScreens.inHouseSentence()}</p></div></li>${waiting && !sample ? "" : `
          <li><span class="step-badge">2</span><div><b>${copyText(COPY["desk.v5"].stepHold)}</b><p>${lines || copyText(planCopy.noPlan)}</p></div></li>
          <li><span class="step-badge">3</span><div><b>${copyText(COPY["desk.v5"].stepTotal)}</b><p class="price-cell"><strong>${moneyFromCents(cost.totalCents)}</strong></p>${DeskScreens.costLine(cost)}</div></li>`}
        </ol>
      </section>
      <section class="card" id="timeline-card">
        <h3>${copyText(sample ? briefs.timelineInHouse : COPY["desk.v5"].timelineHeading)}</h3>
        <div class="day-strip" id="day-strip">${DeskScreens.dayStrip()}</div>
      </section>
      ${plan.message && !sample && !pic ? `<p>${plan.message}</p>` : ""}
      ${DeskScreens.session.savedAnswers ? `<p class="quiet">${copyText(COPY["desk.walkthrough"].savedLabel)}</p>` : ""}
      ${DeskScreens.holdButtons(plan)}
    `;
    DeskScreens.fitTimelineLabels();
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => DeskScreens.fitTimelineLabels());
    if (!DeskScreens.timelineFitBound && typeof window !== "undefined") {
      DeskScreens.timelineFitBound = true;
      window.addEventListener("resize", () => DeskScreens.fitTimelineLabels());
    }
  }

  /**
   * Say how the plan total compares with the same case count at the usual
   * price. No plan gives no line, because there is nothing to compare.
   *
   * :param cost: Result of planCostDelta.
   * :return: HTML for the line, or an empty string.
   */
  static costLine(cost) {
    const planCopy = COPY["desk.plan"];
    if (cost.direction === "none") return "";
    if (cost.direction === "same") return `<p id="plan-cost-line">${copyText(planCopy.costsSame)}</p>`;
    const entry = cost.direction === "less" ? planCopy.costsLess : planCopy.costsMore;
    return `<p id="plan-cost-line">${fill(copyText(entry), { amount: moneyFromCents(Math.abs(cost.deltaCents)) })}</p>`;
  }

  /**
   * Label for one hold button, with "1 case" when the line has one case.
   *
   * :param line: Plan line with cases and supplierId.
   * :return: Button text.
   */
  static holdLabel(line) {
    const planCopy = COPY["desk.plan"];
    return fill(copyText(countEntry(planCopy.holdButton, planCopy.holdButtonOne, line.cases)), {
      cases: line.cases,
      supplier: copyText(COPY["desk.common"]["supplier" + String(line.supplierId || "").toUpperCase()]),
    });
  }

  /**
   * One button per plan line, labeled from the plan itself.
   * The buttons are disabled: this sample has no hold step yet, so a button
   * that looked ready would do nothing. No plan lines gives no buttons.
   *
   * :param plan: Current plan.
   * :return: HTML for the button row, or an empty string.
   */
  static holdButtons(plan) {
    if (!plan.lines.length) return "";
    const buttons = plan.lines.map((line, index) => (
      `<button type="button" id="hold-${escapeHtml(line.supplierId || index)}" class="${index ? "ghost" : ""}" disabled>${escapeHtml(DeskScreens.holdLabel(line))}</button>`
    )).join("\n        ");
    return `<div class="actions" id="hold-actions">
        ${buttons}
      </div>
      <p class="quiet">${copyText(COPY["desk.dash"].holdsOff)}</p>`;
  }

  static fitTimelineLabels() {
    if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") return;
    document.querySelectorAll("#day-strip .source-seg").forEach((segment) => {
      const full = segment.dataset.full || "";
      const short = segment.dataset.short || full;
      segment.classList.remove("is-wrapped");
      segment.textContent = full;
      if (segment.scrollWidth > segment.clientWidth + 1) segment.textContent = short;
      if (segment.scrollWidth > segment.clientWidth + 1) segment.classList.add("is-wrapped");
    });
  }

  static renderHolds() {
    const holds = COPY["desk.holds"];
    const root = document.querySelector("#screen-holds");
    if (!root) return;
    root.innerHTML = `
      <h2 id="holds-heading">${copyText(holds.heading)}</h2>
      <p>${copyText(holds.empty)}</p>
    `;
  }

  static localTime(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
      return iso;
    }
    const label = date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    return `<time datetime="${iso}" title="${iso}">${label}</time>`;
  }

  static renderPrivacy() {
    const privacy = COPY["desk.privacy"];
    const session = DeskScreens.session;
    const root = document.querySelector("#screen-privacy");
    const rows = session.store.privacyRows();
    const body = rows.length
      ? rows.map((row) => `<tr>
          <td>${row.who}</td>
          <td>${row.received}${row.text ? ": " + buildRequestText(row.text) : ""}${row.at ? " " + DeskScreens.localTime(row.at) : ""}</td>
          <td>${copyText(privacy.supplierNotSent)}</td>
        </tr>`).join("")
      : "";
    const aiUsed = DeskScreens.aiUsed();
    root.classList?.add("is-short");
    root.innerHTML = `
      <h2 id="privacy-heading">${copyText(privacy.heading)}</h2>
      ${rows.length ? `<p>${fill(copyText(privacy.sentTo), { names: [...new Set(rows.map((row) => row.who))].join(", ") })}</p>
      <details class="notice-fold"><summary>${copyText(privacy.logLabel)}</summary><div class="table-wrap"><table><thead><tr>
        <th>${copyText(privacy.colWho)}</th>
        <th>${copyText(privacy.colReceived)}</th>
        <th>${copyText(privacy.colNotSent)}</th>
      </tr></thead><tbody>
        ${body}
        <tr>
          <td>${copyText(privacy.aiProvider)}</td>
          <td>${aiUsed ? copyText(privacy.aiReceived) : copyText(privacy.aiNotUsed)}</td>
          <td>${aiUsed ? copyText(privacy.aiNotSent) : ""}</td>
        </tr>
      </tbody></table></div></details>` : `<p>${copyText(privacy.empty)}</p>
        <p>${copyText(privacy.aiProvider)}: ${aiUsed ? copyText(privacy.aiReceived) : copyText(privacy.aiNotUsed)}</p>`}
      <details class="notice-fold"><summary>${copyText(privacy.foldLabel)}</summary><p class="quiet">${copyText(privacy.fixedLine)}</p></details>
    `;
  }

  static aiUsed() {
    const engine = typeof window !== "undefined" ? window.__nsweb && window.__nsweb.engine : null;
    if (!engine) {
      return false;
    }
    return !(!engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo"));
  }

  static startWalkthrough() {
    DeskScreens.walkthrough = true;
    DeskScreens.walkStep = 1;
    DeskScreens.useSaved = false;
    DeskScreens.session.savedAnswers = false;
    DeskScreens.showWalkthroughStep();
  }

  static showWalkthroughStep() {
    const walk = COPY["desk.walkthrough"];
    const bar = document.querySelector("#walkthrough-bar");
    bar.hidden = false;
    document.body.classList.add("walkthrough-open");
    const labels = [walk.step1, walk.step2, walk.step3, walk.step4, walk.step5, walk.step6, walk.step7];
    document.querySelector("#walkthrough-progress").textContent = fill(copyText(walk.stepOf), { n: DeskScreens.walkStep });
    document.querySelector("#walkthrough-step").textContent = copyText(labels[DeskScreens.walkStep - 1]);
    document.querySelector("#walkthrough-stepper").innerHTML = labels.map((label, index) => {
      const current = index + 1 === DeskScreens.walkStep ? ' aria-current="step"' : "";
      return `<li${current}>${index + 1}. ${copyText(label)}</li>`;
    }).join("");
    document.querySelector("#walkthrough-back").textContent = copyText(walk.backButton);
    document.querySelector("#walkthrough-next").textContent = copyText(walk.nextButton);
    document.querySelector("#walkthrough-reset").textContent = copyText(walk.resetButton);
    document.querySelector("#walkthrough-back").onclick = () => {
      if (DeskScreens.walkStep > 1) {
        DeskScreens.walkStep -= 1;
        DeskScreens.showWalkthroughStep();
      }
    };
    document.querySelector("#walkthrough-next").onclick = () => {
      if (DeskScreens.walkStep < 7) {
        DeskScreens.walkStep += 1;
        DeskScreens.showWalkthroughStep();
      }
    };
    document.querySelector("#walkthrough-reset").onclick = () => {
      DeskScreens.resetWalkthrough();
    };
    const targets = {
      1: "#screen-block",
      2: "#screen-shortage",
      3: "#screen-consent",
      4: "#screen-results",
      5: "#screen-plan",
      6: "#screen-holds",
      7: "#screen-privacy",
    };
    reveal(targets[DeskScreens.walkStep]);
    if (DeskScreens.walkStep === 3) {
      DeskScreens.askSuppliers();
    }
  }

  static resetWalkthrough() {
    DeskScreens.clearAnswers();
    document.querySelector("#walkthrough-saved").replaceChildren();
    DeskScreens.reloadScenario();
    DeskScreens.renderAll();
    DeskScreens.walkStep = 1;
    DeskScreens.showWalkthroughStep();
  }

  static requestContext() {
    const session = DeskScreens.session;
    return {
      spec: session.request.spec,
      color: session.request.color,
      eachesPerBox: session.request.eachesPerBox,
      boxesPerCase: session.request.boxesPerCase,
      name: DeskScreens.productName,
      itemNumber: DeskScreens.productNumber,
      dailyUseEaches: session.scenario.dailyUseEaches,
    };
  }

  static whyExtra() {
    if (!DeskScreens.catalogs) return null;
    const copy = COPY["desk.whyDetail"];
    const request = DeskScreens.requestContext();
    const product = productDetail(request, DeskScreens.catalogs);
    const rows = supplierRows(request, DeskScreens.catalogs);
    const wrap = document.createElement("div");
    wrap.className = "why-extra";
    const alternate = product.alternates.length
      ? product.alternates.map((item) => fill(copyText(copy.listedAlternateValue), { item: item.itemId, name: item.name })).join("; ")
      : copyText(copy.noAlternate);
    wrap.innerHTML = `
      <h3>${copyText(copy.productHeading)}</h3>
      <dl class="product-block">
        <div><dt>${copyText(copy.itemName)}</dt><dd>${escapeHtml(product.name || "")}</dd></div>
        <div><dt>${copyText(copy.itemNumber)}</dt><dd>${escapeHtml(product.itemId)}</dd></div>
        <div><dt>${copyText(copy.packSize)}</dt><dd>${fill(copyText(copy.packSizeValue), { box: product.eachesPerBox, boxes: product.boxesPerCase })}</dd></div>
        <div><dt>${copyText(copy.usagePerDay)}</dt><dd>${DeskScreens.usageText()}</dd></div>
        <div><dt>${copyText(copy.listedAlternate)}</dt><dd>${escapeHtml(alternate)}</dd></div>
        <div><dt>${copyText(COPY["desk.reasons"].fields.latex)}</dt><dd><span class="latex-chip">${copyText(COPY["desk.reasons"].fields.latex)}: ${copyText(COPY["desk.reasons"].values.latex.not_made_with_latex)}</span></dd></div>
      </dl>
      <h3>${copyText(copy.suppliersHeading)}</h3>
      <table class="supply-table">
        <thead><tr>
          <th>${copyText(copy.colSupplier)}</th>
          <th>${copyText(copy.colItem)}</th>
          <th>${copyText(copy.colCases)}</th>
          <th>${copyText(copy.colReady)}</th>
          <th>${copyText(copy.colPrice)}</th>
          <th>${copyText(copy.colStatus)}</th>
        </tr></thead>
        <tbody>
          ${rows.map((row) => `<tr>
            <td data-label="${copyText(copy.colSupplier)}">${escapeHtml(row.supplierName)}</td>
            <td data-label="${copyText(copy.colItem)}"><span class="item-code">${escapeHtml(row.itemId)}</span></td>
            <td data-label="${copyText(copy.colCases)}">${row.casesAvailable}</td>
            <td data-label="${copyText(copy.colReady)}">${fill(copyText(copy.readyDay), { day: Dashboard.day + row.arrivalDays })}</td>
            <td data-label="${copyText(copy.colPrice)}" class="price-cell">${fill(copyText(copy.pricePerCase), { price: moneyFromCents(row.priceCentsPerCase) })}</td>
            <td data-label="${copyText(copy.colStatus)}">${row.blocked ? (row.reasons || []).map((part) => `<span class="chip chip-blocked">${escapeHtml(part)}</span>`).join(" ") : `<span class="chip chip-passed">${copyText(copy.listsIt)}</span>`}</td>
          </tr>`).join("")}
        </tbody>
      </table>`;
    return wrap;
  }

  static regularItemDetail() {
    const copy = COPY["desk.v5"];
    const reasons = COPY["desk.reasons"];
    const { request } = DeskScreens.session;
    return `<dl class="product-block">
      <div><dt>${copyText(copy.internalNumber)}</dt><dd class="item-code">${escapeHtml(DeskScreens.productNumber || "")}</dd></div>
      <div><dt>${copyText(copy.pack)}</dt><dd>${fill(copyText(COPY["desk.whyDetail"].packSizeValue), { box: request.eachesPerBox, boxes: request.boxesPerCase })}</dd></div>
      <div><dt>${copyText(copy.usage)}</dt><dd>${DeskScreens.usageText()}</dd></div>
      <div><dt>${copyText(copy.usualSupplier)}</dt><dd>${copyText(copy.usualSupplierValue)}</dd></div>
      <div><dt>${copyText(reasons.fields.latex)}</dt><dd>${copyText(reasons.values.latex.not_made_with_latex)}</dd></div>
    </dl>`;
  }

  static unitWord() {
    const unitKey = {
      exam_glove: "unitGloves",
      iv_start_kit: "unitKits",
      saline_flush: "unitSyringes",
      surgical_mask: "unitMasks",
      wound_dressing: "unitDressings",
    }[DeskScreens.session.request.spec.category] || "unitGloves";
    return copyText(COPY["desk.whyDetail"][unitKey]);
  }

  static usageText() {
    const session = DeskScreens.session;
    const boxes = session.request.eachesPerBox > 0 ? session.scenario.dailyUseEaches / session.request.eachesPerBox : 0;
    return fill(copyText(COPY["desk.v5"].usageLine), {
      n: formatCount(session.scenario.dailyUseEaches),
      unit: DeskScreens.unitWord(),
      boxes: formatCount(boxes),
    });
  }

  static sideSummary() {
    if (!DeskScreens.catalogs) return "";
    const teaser = DeskScreens.computedPlanSummary() || copyText(COPY["desk.plan"].noPlan);
    return `<div class="card side-summary">
      <p class="side-label">${copyText(COPY["desk.v5"].recommendation)}</p>
      <p>${escapeHtml(teaser)}</p>
    </div>`;
  }

  static supplierCards() {
    if (!DeskScreens.catalogs) return "";
    const copy = COPY["desk.v5"];
    const rows = contractFirst(supplierRows(DeskScreens.requestContext(), DeskScreens.catalogs));
    const maxCases = Math.max(...rows.map((row) => row.casesAvailable), 1);
    const day = Dashboard.day;
    const daysLeft = Math.floor(DeskScreens.daysLeftStatus().value);
    return rows.map((row) => {
      const width = Math.max(8, Math.round((row.casesAvailable / maxCases) * 100));
      const status = row.blocked
        ? `<span class="chip chip-blocked">${copyText(copy.specBlocked)}: ${escapeHtml((row.blockReason || "").split(", ")[0])}</span>`
        : `<span class="chip chip-passed">${copyText(copy.specPassed)}</span>`;
      const late = !row.blocked && row.arrivalDays > daysLeft;
      return `<article class="card supplier-card"${row.blocked || late ? ' data-level="low"' : ""} data-supplier-card="${escapeHtml(row.itemId)}" tabindex="0" aria-label="${escapeHtml(copyText(copy.openDetail) + ": " + row.supplierName + " " + row.itemId)}">
      <p class="supplier-title"><b>${escapeHtml(row.supplierName)}</b> <span class="item-code">${escapeHtml(row.itemId)}</span></p>
      <div class="mini-bar" aria-hidden="true"><span class="bar-${barStatus(row.casesAvailable, maxCases)}" style="width:${width}%"></span></div>
      <p class="supplier-facts"><span>${fill(copyText(countEntry(copy.casesAvailable, copy.casesAvailableOne, row.casesAvailable)), { n: row.casesAvailable })}</span> <span class="label-chip"><span>${copyText(copy.readyLabel)}</span> ${day + row.arrivalDays}</span> <span class="label-chip">${fill(copyText(copy.priceSlash), { price: moneyFromCents(row.priceCentsPerCase) })}</span></p>
      <p>${contractChip(row.itemId)} ${status}${late ? ` <span class="flag" data-level="low">${copyText(COPY["desk.briefs"].cardLate)}</span>` : ""}</p>
      <button type="button" class="textish" data-ask-supplier="${escapeHtml(row.supplierName)}">${copyText(copy.askAssistant)}</button>
    </article>`;
    }).join("");
  }

  /** How far stock on hand plus the best in-house transfer goes with no supplier. */
  static inHouseOnlyLine() {
    const pic = DeskScreens.picture();
    const { targetDay } = DeskScreens.session.scenario;
    const cover = pic.transfer;
    const day = Math.max(pic.view.none.reachDay, cover && cover.gap === 0 ? cover.reachDay : 0);
    const copy = COPY["desk.briefs"];
    return fill(copyText(day >= targetDay ? copy.inHouseOnlyFull : copy.inHouseOnly), { day, target: targetDay });
  }

  static inHouseSentence() {
    const copy = COPY["desk.plan"];
    const internal = COPY["desk.internal"];
    const cover = DeskScreens.picture().transfer;
    if (!cover) return "";
    const site = copyText(internal[cover.nameKey]);
    if (cover.coversTarget) return copyText(copy.inHouseFull);
    if (cover.gap > 0) return fill(copyText(copy.inHouseGap), { site });
    return fill(copyText(countEntry(copy.inHousePartial, copy.inHousePartialOne, cover.cases)), {
      cases: cover.cases,
      site,
      day: cover.reachDay,
    });
  }

  static quoteTime(iso) {
    if (!iso) return "";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    const time = date.toLocaleTimeString("en-US", { timeZone: "America/Chicago", hour: "numeric", minute: "2-digit" });
    return fill(copyText(COPY["desk.v5"].quoteTime), { time });
  }

  static fieldChips(item, gate) {
    const parts = DeskScreens.fieldsCompared(item, gate).split("; ");
    const diffs = (gate.nonclinical || []).map((note) => String(note.text || note));
    return `<div class="chip-grid">${parts.map((part) => {
      const diff = diffs.some((note) => part.toLowerCase().includes(note.split(" ")[0]));
      const latex = part.startsWith(copyText(COPY["desk.reasons"].fields.latex) + ":") && part.includes(copyText(COPY["desk.reasons"].values.latex.not_made_with_latex));
      const cls = latex ? "latex-chip" : diff ? "chip chip-diff" : "chip";
      return `<span class="${cls}">${escapeHtml(part)}</span>`;
    }).join("")}</div>`;
  }

  static dayStrip() {
    const session = DeskScreens.session;
    const target = session.scenario.targetDay;
    const copy = COPY["desk.v5"];
    // Supplier lines once a supplier has answered, else the in-house transfer
    // that arrives in time: what the plan steps above describe.
    const pic = DeskScreens.picture();
    const spans = pic.source === "answers" ? pic.spans : pic.inHouseSpans;
    const spanText = (span) => {
      if (span.kind === "onhand") return fill(copyText(copy.segmentOnHand), { start: span.start, end: span.end });
      if (span.kind === "restock") return fill(copyText(COPY["desk.plan"].segmentRestock), { start: span.start, end: span.end });
      if (span.kind === "inhouse") return fill(copyText(copy.segmentTransfer), { start: span.start, end: span.end });
      if (span.kind === "supplier") return fill(copyText(copy.segmentSupplier), { item: span.label, start: span.start, end: span.end });
      return fill(copyText(copy.segmentGap), { start: span.start, end: span.end });
    };
    const labels = spans.map((span) => escapeHtml(spanText(span))).join(" \u00b7 ");
    const bands = spans.map((span) => {
      const width = span.end - span.start + 1;
      const text = spanText(span);
      let short = copyText(copy.sourceGap);
      let tone = span.kind;
      if (span.kind === "onhand") {
        short = copyText(copy.sourceOnHand);
      } else if (span.kind === "restock") {
        short = copyText(COPY["desk.plan"].sourceRestock);
      } else if (span.kind === "inhouse") {
        short = copyText(copy.sourceInHouse);
      } else if (span.kind === "supplier") {
        short = span.label;
        tone = String(span.label).startsWith("C-") ? "supplier-c" : String(span.label).startsWith("B-") ? "supplier-b" : "supplier-a";
      }
      return `<span class="source-seg day-${tone}" style="flex:${width}" data-full="${escapeHtml(text)}" data-short="${escapeHtml(short)}" title="${escapeHtml(text)}" aria-label="${escapeHtml(text)}">${escapeHtml(text)}</span>`;
    }).join("");
    const ticks = Array.from({ length: target }, (_, index) => `<span>${index + 1}</span>`).join("");
    return `<div class="timeline-bar-wrap">
      <span class="today-flag">${pic.day > 0 ? fill(copyText(COPY["desk.plan"].stripOrder), { day: pic.day }) : copyText(copy.todayMarker)}</span>
      <div class="bar-with-marker">
        <span class="target-flag">${fill(copyText(copy.targetMarker), { day: target })}</span>
        <div class="source-bar">${bands}</div>
        <span class="target-line" aria-hidden="true"></span>
      </div>
    </div>
      <div class="day-ticks" aria-hidden="true">${ticks}</div>
      <p class="sr-only">${labels}</p>`;
  }

  static askAssistant(question) {
    const input = document.querySelector("#ns-input");
    reveal("#assistant");
    if (!input) return;
    input.value = question;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
  }

  static internalSites() {
    const id = DeskScreens.scenarioId || "gloves";
    return (DeskScreens.internal && DeskScreens.internal.scenarios[id]) || [];
  }

  static transferLabel(hours) {
    const copy = COPY["desk.internal"];
    if (hours === 1) return copyText(copy.transferHourOne);
    if (hours < 24) return fill(copyText(copy.transferHours), { n: hours });
    const days = Math.ceil(hours / 24);
    return fill(copyText(countEntry(copy.transferDays, copy.transferDayOne, days)), { n: days });
  }

  static renderInternal() {
    const root = document.querySelector("#screen-internal");
    if (!root) return;
    const copy = COPY["desk.internal"];
    const requested = DeskScreens.requestedTransfers || new Set();
    root.innerHTML = `
      <h2 id="internal-heading">${copyText(copy.heading)}</h2>
      <div class="internal-grid">
        ${DeskScreens.internalSites().map((site) => {
          const done = requested.has(site.id);
          return `<article class="site-row" data-internal-site="${site.id}">
            <p><b>${copyText(copy[site.nameKey])}</b><span>${fill(copyText(countEntry(copy.qty, copy.qtyOne, site.cases)), { n: site.cases })}. ${DeskScreens.transferLabel(site.transferHours)}, ${fill(copyText(countEntry(copy.distance, copy.distanceOne, site.distanceMiles)), { n: site.distanceMiles })}.</span></p>
            ${done
              ? `<p class="quiet">${copyText(copy.requested)}</p>`
              : `<button type="button" class="ghost" data-transfer="${site.id}">${copyText(Dashboard.day > 0 ? copy.backToToday : copy.requestTransfer)}</button>`}
          </article>`;
        }).join("")}
      </div>`;
    root.querySelectorAll("[data-transfer]").forEach((button) => {
      button.addEventListener("click", () => DeskScreens.openTransfer(button.dataset.transfer));
    });
  }

  static bindV5() {
    if (document.body.dataset.v5Bound === "1") return;
    document.body.dataset.v5Bound = "1";
    document.body.addEventListener("click", (event) => {
      const ask = event.target.closest("[data-ask-supplier], [data-why-ask], [data-supplier-ask]");
      if (ask) {
        const supplier = ask.dataset.askSupplier || "";
        const item = DeskScreens.productName || "";
        const question = supplier
          ? fill(copyText(COPY["desk.whyDetail"].askSupplierQuestion), { supplier, item })
          : fill(copyText(COPY["desk.whyDetail"].askSupplierQuestion), { supplier: copyText(COPY["desk.common"].supplierA), item });
        document.querySelector("#why-dialog")?.close();
        document.querySelector("#supplier-dialog")?.close();
        DeskScreens.askAssistant(question);
        return;
      }
      if (event.target.closest("[data-why-contact]")) {
        document.querySelector("#why-dialog")?.close();
        DeskScreens.askSuppliers();
        return;
      }
      const card = event.target.closest("[data-supplier-card]");
      if (card && !event.target.closest("button")) {
        DeskScreens.openSupplierCard(card);
      }
      if (event.target.closest("[data-supplier-close]")) {
        document.querySelector("#supplier-dialog")?.close();
      }
    });
    document.body.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      // Only the card itself opens the detail. A key pressed on a button
      // inside the card belongs to that button.
      const card = event.target.closest("[data-supplier-card]");
      if (!card || event.target !== card) return;
      event.preventDefault();
      DeskScreens.openSupplierCard(card);
    });
  }

  static openSupplierCard(card) {
    const dialog = document.querySelector("#supplier-dialog");
    const detail = dialog?.querySelector("[data-supplier-detail]");
    if (detail) {
      // The card's own markup without its button: the dialog has its own.
      const copy = card.cloneNode(true);
      copy.querySelectorAll("button").forEach((button) => button.remove());
      detail.replaceChildren(...copy.childNodes);
    }
    dialog?.showModal?.();
  }

  static bindTransferDialog() {
    const dialog = document.querySelector("#transfer-dialog");
    if (!dialog || dialog.dataset.bound === "1") return;
    dialog.dataset.bound = "1";
    const close = dialog.querySelector("[data-transfer-close]");
    close?.addEventListener("click", () => dialog.close());
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      dialog.close();
    });
    dialog.addEventListener("close", () => {
      const opener = DeskScreens.transferOpener;
      DeskScreens.renderInternal();
      const siteId = opener && opener.dataset ? opener.dataset.transfer : "";
      const again = siteId ? document.querySelector(`[data-internal-site="${siteId}"]`) : null;
      if (again) again.setAttribute("tabindex", "-1");
      (again || opener)?.focus();
    });
  }

  static openTransfer(siteId) {
    // A request is made today: on another day the button only goes back.
    if (Dashboard.day > 0) {
      Dashboard.goToday();
      document.querySelector(`[data-transfer="${siteId}"]`)?.focus();
      return;
    }
    const dialog = document.querySelector("#transfer-dialog");
    const copy = COPY["desk.internal"];
    DeskScreens.transferOpener = document.querySelector(`[data-transfer="${siteId}"]`);
    dialog.querySelector("[data-transfer-title]").textContent = copyText(copy.confirmTitle);
    dialog.querySelector("[data-transfer-body]").textContent = copyText(copy.confirmBody);
    dialog.querySelector("[data-transfer-close]").textContent = copyText(copy.confirmClose);
    if (!DeskScreens.requestedTransfers) DeskScreens.requestedTransfers = new Set();
    DeskScreens.requestedTransfers.add(siteId);
    DeskScreens.renderInternal();
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    dialog.querySelector("[data-transfer-close]")?.focus();
  }
}

export { quoteCardModel };
