;(globalThis.deskBuilds ??= new Map()).set("screens.js", "3f3c0239c735");
// Desk screens 1 to 5. Decisions come from shared gate, units, coverage and plan.

import { COPY, countEntry } from "./shared/copy.mjs?v=3f3c0239c735";
import { quoteBySpec } from "./shared/quote.mjs?v=3f3c0239c735";
import { buildRequestText } from "./shared/request.mjs?v=3f3c0239c735";
import { quoteCardModel, showConsentCard } from "./consent.js?v=3f3c0239c735";
import { askSupplier } from "./registry.js?v=3f3c0239c735";
import { ActionBridgeClient } from "./runtime/action-transport.js?v=3f3c0239c735";
import { SiteActions, buildPlanSummary, planLineText } from "./site-actions.js?v=3f3c0239c735";
import { QuoteStore } from "./quotes.js?v=3f3c0239c735";
import { CONTRACTS, changeRows, contractFirst } from "./shared/contracts.mjs?v=3f3c0239c735";
import { reveal } from "./sections.js?v=3f3c0239c735";
import { barRule, barStatus, statusWord, whyButton } from "./shared/bars.mjs?v=3f3c0239c735";
import { bindWhyDialog } from "./shared/why-dialog.mjs?v=3f3c0239c735";
import { productDetail, supplierRows } from "./shared/supply-detail.mjs?v=3f3c0239c735";
import { Dashboard, dayRuns } from "./dashboard.js?v=3f3c0239c735";
import { deskDay } from "./shared/day.mjs?v=3f3c0239c735";
import { itemOnDay } from "./shared/dashboard.mjs?v=3f3c0239c735";
import { contractChip, copyText, count as formatCount, daysLeftValue, escapeHtml, fill, moneyFromCents } from "./view-util.js?v=3f3c0239c735";
import { evaluationHtml, planHtml } from "./plan-view.js?v=3f3c0239c735";
import { itemHtml } from "./item-view.js?v=3f3c0239c735";
import { downloadSchedule } from "./export.js?v=3f3c0239c735";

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

function displayValue(field, value) {
  if (value === "not_stated" || value == null || value === "") {
    return copyText(COPY["desk.reasons"].values.not_stated);
  }
  const labels = COPY["desk.reasons"].values[field];
  if (labels && labels[value]) return copyText(labels[value]);
  return String(value);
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

  /**
   * The quotes the plan is built from: the saved catalogs until a supplier is
   * asked, then only what the suppliers answered. With no usable answer there
   * is nothing to plan from, so the dashboard and the sections say the same.
   */
  static planSource() {
    const session = DeskScreens.session;
    const asked = ["a", "b", "c"].some((id) => session.store.supplierState(id).status !== "idle");
    if (asked || session.store.usableItems().length > 0) return { store: session.store, fromAnswers: true };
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
    if (pic.noAnswers) return fill(copyText(copy.dayNoAnswer), { day });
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
    const marks = ["data-supplier-card", "data-transfer", "data-ask-supplier", "data-open-item", "data-jump"];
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
    DeskScreens.formBad = {};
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
    DeskScreens.formBad = {};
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
    const pic = DeskScreens.picture();
    root.innerHTML = itemHtml({
      pic,
      scenario: DeskScreens.session.scenario,
      heading: custom
        ? copyText(COPY["desk.scenarios"][example.headingKey])
        : copyText(DeskScreens.size === "L" ? block.headingL : block.heading),
      facts: DeskScreens.regularItemDetail(),
      usage: DeskScreens.usageText(),
      days: DeskScreens.daysLeftStatus(),
      suppliers: DeskScreens.supplierCards(),
      cost: pic.cost,
      unit: DeskScreens.unitWord(),
      saved: DeskScreens.session.store.log.length === 0,
    });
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
    const layout = COPY["desk.layout"];
    const session = DeskScreens.session;
    const scenario = session.scenario;
    const root = document.querySelector("#screen-shortage");
    const open = Boolean(root.querySelector?.("#shortage-fold")?.open);
    const active = root.contains?.(document.activeElement) ? document.activeElement.id : "";
    const field = (id, entry, value) => {
      const bad = DeskScreens.formBad && Object.hasOwn(DeskScreens.formBad, id);
      const message = copyText(id === "daily-use" ? shortage.dailyUseError : layout.wholeNumber);
      return `<div><label for="${id}">${copyText(entry)}</label>
        <input id="${id}" type="number" min="${id === "daily-use" ? 1 : 0}" step="1" value="${escapeHtml(bad ? DeskScreens.formBad[id] : value)}" aria-describedby="${id}-error"${bad ? ' aria-invalid="true"' : ""}>
        <p class="field-error" id="${id}-error" role="alert"${bad ? "" : " hidden"}>${message}</p></div>`;
    };
    const bad = Object.keys(DeskScreens.formBad || {}).length > 0;
    root.innerHTML = `
      <h2 id="shortage-heading">${copyText(shortage.heading)}</h2>
      ${DeskScreens.scenarioId && DeskScreens.scenarioId !== "gloves" ? "" : `<div class="actions">
        <button type="button" id="size-m" class="${DeskScreens.size === "M" ? "" : "ghost"}">${copyText(shortage.sizeM)}</button>
        <button type="button" id="size-l" class="${DeskScreens.size === "L" ? "" : "ghost"}">${copyText(shortage.sizeL)}</button>
      </div>`}
      <p class="shortage-line" id="shortage-line"></p>
      <details class="notice-fold" id="shortage-fold"${open || bad ? " open" : ""}>
        <summary>${copyText(layout.formSummary)}</summary>
        <div class="shortage-form">
          ${field("on-hand", shortage.onHand, scenario.onHandEaches)}
          ${field("daily-use", shortage.dailyUse, scenario.dailyUseEaches)}
          ${field("restock-day", shortage.restockDay, scenario.restockDay)}
          ${field("safety-margin", shortage.safetyMargin, scenario.safetyMarginDays)}
        </div>
      </details>
    `;
    DeskScreens.renderShortageLine();
    if (active) root.querySelector("#" + active)?.focus({ preventScroll: true });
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

  /**
   * Take the typed numbers. A box that does not hold a whole number (2.5, say)
   * shows a message and the desk keeps the last good value for it.
   */
  static readShortageForm() {
    const session = DeskScreens.session;
    const fields = { "on-hand": "onHandEaches", "daily-use": "dailyUseEaches", "restock-day": "restockDay", "safety-margin": "safetyMarginDays" };
    DeskScreens.formBad = {};
    let changed = false;
    for (const [id, key] of Object.entries(fields)) {
      const input = document.querySelector("#" + id);
      const text = String(input.value).trim();
      const value = Number(text);
      const good = /^\d+$/.test(text) && Number.isSafeInteger(value) && (id !== "daily-use" || value > 0);
      if (!good) DeskScreens.formBad[id] = input.value;
      else if (session.scenario[key] !== value) {
        session.scenario[key] = value;
        changed = true;
      }
      const error = document.querySelector("#" + id + "-error");
      if (error) error.hidden = good;
      if (good) input.removeAttribute?.("aria-invalid");
      else input.setAttribute?.("aria-invalid", "true");
    }
    if (!changed) return;
    session.scenario.targetDay = session.scenario.restockDay + session.scenario.safetyMarginDays;
    SiteActions.scenario = session.scenario;
    Dashboard.syncDay(DeskScreens);
    // Every screen that shows a number computed from the form is drawn again.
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
      DeskScreens.renderBlock();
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
    const response = await fetch(new URL("./saved/" + supplierId + ".json?v=3f3c0239c735", import.meta.url));
    if (!response.ok) {
      throw new Error("saved");
    }
    const catalog = await response.json();
    return quoteBySpec(args, catalog);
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

  static renderResults() {
    const results = COPY["desk.results"];
    const session = DeskScreens.session;
    const root = document.querySelector("#screen-results");
    const day = Dashboard.day;
    const pic = DeskScreens.picture();
    const source = DeskScreens.planSource();
    const scenario = day > 0 ? pic.planScenario : session.scenario;
    const ranked = source ? source.store.decisions({ request: session.request, scenario }).ranked.ranked.map((row) => row.itemId) : [];
    const asked = Boolean(source?.fromAnswers);
    const statusLines = ["a", "b", "c"].map((id) => {
      const state = session.store.supplierState(id);
      if (state.status === "declined") {
        return `<p class="eval-silent">${copyText(COPY["desk.common"]["supplier" + id.toUpperCase()])}: ${copyText(results.notAsked)}</p>`;
      }
      if (state.status === "unreachable" || state.status === "bad") {
        return `<p class="eval-silent">${state.message}</p>`;
      }
      return "";
    }).join("");
    root.innerHTML = evaluationHtml({
      pic,
      ranked,
      items: source ? source.store.usableItems() : [],
      request: session.request,
      asked,
      statusLines,
      quotedAt: (id) => (asked ? DeskScreens.quoteTime(session.store.rawQuote(id)?.quotedAt) : ""),
      fields: (item, gate) => DeskScreens.fieldChips(item, gate),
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
    const session = DeskScreens.session;
    const root = document.querySelector("#screen-plan");
    const pic = DeskScreens.picture();
    const { day } = pic;
    SiteActions.store = session.store;
    SiteActions.request = session.request;
    SiteActions.scenario = session.scenario;
    const answered = pic.source === "answers" && !pic.noAnswers;
    // Before any supplier is asked, this section shows the same sample plan as
    // the dashboard and its tile, and says what in-house stock does alone.
    const sample = pic.source === "saved" && pic.lines.length > 0;
    const headline = day > 0 ? DeskScreens.daySummary(pic, sample)
      : sample
        ? fill(copyText(COPY["desk.briefs"].planSaved), { day: Math.min(pic.reachDay, pic.targetDay), cost: moneyFromCents(pic.totalCents) })
        : SiteActions.readComparison().planSummary;
    root.innerHTML = planHtml({
      pic,
      scenario: session.scenario,
      headline,
      sample,
      critical: Boolean((answered && pic.message) || pic.noHelp),
      inHouse: DeskScreens.inHouseSentence(),
      inHouseOnly: sample && day === 0 ? DeskScreens.inHouseOnlyLine() : "",
      unit: DeskScreens.unitWord(),
      runs: dayRuns(pic.view.plan.out),
      cost: pic.cost,
      // Said where the day figures count days that the plan does not.
      restockNote: pic.planEmptyAhead !== pic.emptyAhead ? `<p class="quiet">${copyText(COPY["desk.plan"].noRestockCount)}</p>` : "",
      savedNote: Boolean(session.savedAnswers),
      message: answered && day === 0 && pic.message !== headline ? pic.message : "",
      asked: answered,
    });
  }

  static renderHolds() {
    const holds = COPY["desk.holds"];
    const root = document.querySelector("#screen-holds");
    if (!root) return;
    root.innerHTML = `
      <h2 id="holds-heading">${copyText(holds.heading)}</h2>
      <p>${copyText(holds.empty)} ${copyText(COPY["desk.dash"].holdsOff)}</p>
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

  static supplierCards() {
    if (!DeskScreens.catalogs) return "";
    const copy = COPY["desk.v5"];
    const layout = COPY["desk.layout"];
    const rows = contractFirst(supplierRows(DeskScreens.requestContext(), DeskScreens.catalogs));
    const pic = DeskScreens.picture();
    return rows.map((row) => {
      const status = row.blocked
        ? `<span class="chip chip-blocked">${copyText(copy.specBlocked)}: ${escapeHtml((row.blockReason || "").split(", ")[0])}</span>`
        : `<span class="chip chip-passed">${copyText(copy.specPassed)}</span>`;
      const line = pic.lines.find((each) => each.itemId === row.itemId);
      const late = !line && pic.suppliers.some((each) => each.itemId === row.itemId && each.late);
      const planned = line
        ? fill(copyText(countEntry(layout.planned, layout.plannedOne, line.cases)), { n: line.cases })
        : copyText(layout.notPlanned);
      return `<article class="card supplier-card"${row.blocked || late ? ' data-level="low"' : ""} data-supplier-card="${escapeHtml(row.itemId)}" tabindex="0" aria-label="${escapeHtml(copyText(copy.openDetail) + ": " + row.supplierName + " " + row.itemId)}">
      <p class="supplier-title"><b>${escapeHtml(row.supplierName)}</b> <span class="item-code">${escapeHtml(row.itemId)}</span></p>
      <p class="supplier-plan${line ? " is-planned" : ""}">${planned}</p>
      <p class="supplier-facts"><span>${fill(copyText(countEntry(copy.casesAvailable, copy.casesAvailableOne, row.casesAvailable)), { n: row.casesAvailable })}</span> <span class="label-chip"><span>${copyText(copy.readyLabel)}</span> ${pic.day + row.arrivalDays}</span> <span class="label-chip">${fill(copyText(copy.priceSlash), { price: moneyFromCents(row.priceCentsPerCase) })}</span></p>
      <p class="supplier-flags">${contractChip(row.itemId)} ${status}${late ? ` <span class="flag" data-level="low">${copyText(COPY["desk.briefs"].cardLate)}</span>` : ""}</p>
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
      if (event.target.closest("[data-plan-today]")) {
        Dashboard.goToday();
        document.querySelector("#plan-main")?.focus();
        return;
      }
      if (event.target.closest("#export-schedule")) {
        downloadSchedule(DeskScreens.picture(), { name: DeskScreens.productName, itemNumber: DeskScreens.productNumber });
        return;
      }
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
