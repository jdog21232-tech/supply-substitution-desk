// The dashboard: the first screen of the desk. It shows the current item's
// real figures and starts the desk's existing flows. It owns no data. Each
// number comes from the scenario, the plan, the sample catalogs or the
// arithmetic in shared/dashboard.mjs.

import { isOnContract } from "./shared/contracts.mjs";
import { reveal } from "./sections.js";
import { COPY, countEntry } from "./shared/copy.mjs";
import { groupBriefs } from "./shared/briefs.mjs";
import { BAR_THRESHOLDS, barStatus } from "./shared/bars.mjs";
import { casesForEaches, coverageFigures, gaugeSegments, peakStock, searchEntries, specCounts, watchGroups } from "./shared/dashboard.mjs";
import { transferArrivalDays } from "./shared/inhouse.mjs";
import { planCostDelta } from "./shared/plan-cost.mjs";
import { supplierRows } from "./shared/supply-detail.mjs";
import { casesToEaches, formatDollarsFromCents } from "./shared/units.mjs";
import { SCENE, project, sceneSvg } from "./scene.js";

const DASH = COPY["desk.dash"];
const GAUGE_SEGMENTS = 27;
const LETTERS = ["a", "b", "c"];

function say(entry, values = {}) {
  return entry.text.replace(/\{([a-zA-Z]+)\}/g, (_, key) => (Object.hasOwn(values, key) ? String(values[key]) : ""));
}

function sayCount(many, one, n, values = {}) {
  return say(countEntry(many, one, n), { n, ...values });
}

function esc(text) {
  return String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function count(value) {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function cases(n) {
  return sayCount(COPY["desk.v5"].caseCount, COPY["desk.v5"].caseCountOne, n);
}

const ICONS = {
  box: '<path d="M12 3 20 7.2v9.6L12 21l-8-4.2V7.2z"/><path d="m4 7.2 8 4.3 8-4.3M12 11.5V21"/>',
  flag: '<path d="M6 21V4M6 5h11l-2.4 3.6L17 12H6"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.5-.9-1.5-1.3-2.8-1.3-1.6 0-2.7.8-2.7 2s1 1.7 2.7 2.1 2.8.9 2.8 2.1-1.2 2-2.8 2c-1.4 0-2.5-.5-3-1.5M12 6.2v11.6"/>',
  check: '<path d="M12 3 19 6v5.2c0 4.4-2.9 7.8-7 9.3-4.1-1.5-7-4.9-7-9.3V6z"/><path d="m8.8 11.8 2.3 2.3 4.2-4.4"/>',
  open: '<path d="M8 16 16 8M9.5 8H16v6.5"/>',
  chat: '<path d="M5 5.5h14v10H11l-4 3.5v-3.5H5z"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  plus: '<path d="M12 6v12M6 12h12"/>',
  minus: '<path d="M6 12h12"/>',
  home: '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/>',
  chevron: '<path d="m7.5 10 4.5 4.5 4.5-4.5"/>',
};

function icon(name) {
  return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
}

function chip(status, text) {
  return `<span class="state state-${status}">${esc(text)}</span>`;
}

// A line over a 200 by 80 box. The end points sit inside the box so the
// stroke and the marked point are never cut.
function sparkline(series, { mark, aria }) {
  const top = Math.max(...series.map((row) => row.eaches), 1);
  const last = series.length - 1 || 1;
  const points = series.map((row) => [6 + (row.day / last) * 188, 70 - (row.eaches / top) * 56].map((v) => Math.round(v * 10) / 10));
  const line = points.map((point) => point.join(" ")).join("L");
  const [mx, my] = points[mark];
  return `<svg class="spark" viewBox="0 0 200 80" role="img" aria-label="${esc(aria)}">
    <path class="spark-fill" d="M${points[0][0]} 70L${line}L${points[last][0]} 70Z"/>
    <path class="spark-base" d="M6 70H194"/>
    <path class="spark-line" d="M${line}"/>
    <circle class="spark-dot" cx="${mx}" cy="${my}" r="4.5"/>
  </svg>`;
}

function gauge(filled, percent, status) {
  const point = (radius, turn) => {
    const angle = Math.PI * (1 - turn);
    return [130 + radius * Math.cos(angle), 128 - radius * Math.sin(angle)].map((v) => Math.round(v * 10) / 10).join(" ");
  };
  const marks = Array.from({ length: GAUGE_SEGMENTS }, (_, index) => {
    const turn = 0.018 + (index / (GAUGE_SEGMENTS - 1)) * 0.964;
    const on = index < filled;
    const line = `d="M${point(92, turn)}L${point(114, turn)}"/>`;
    return on ? `<path class="gauge-edge" ${line}<path class="gauge-on" ${line}` : `<path class="gauge-off" ${line}`;
  }).join("");
  const cutText = [BAR_THRESHOLDS.coverageCritical, BAR_THRESHOLDS.coverageLow].map((cut) => {
    const [x, y] = point(129, cut).split(" ");
    return `<text class="gauge-cut-text" x="${x}" y="${y}" text-anchor="${cut < 0.5 ? "end" : "start"}">${Math.round(cut * 100)}%</text>`;
  }).join("");
  const cuts = [BAR_THRESHOLDS.coverageCritical, BAR_THRESHOLDS.coverageLow].map((cut) => (
    `<path class="gauge-cut" d="M${point(119, cut)}L${point(126, cut)}"/>`
  )).join("");
  return `<svg class="gauge gauge-${status}" viewBox="0 -6 260 146" aria-hidden="true">${marks}${cuts}${cutText}
    <text class="gauge-number" x="130" y="112" text-anchor="middle">${percent}%</text></svg>`;
}

function jump(selector) {
  reveal(selector);
}

export class Dashboard {
  static day = 0;
  static mode = "plan";
  static table = false;
  static itemKey = "";

  /**
   * Collect the figures for the current item.
   *
   * :param desk: DeskScreens.
   * :return: Everything the cards and the room draw.
   */
  static figures(desk) {
    const { scenario, request, store } = desk.session;
    const current = desk.currentPlan() || { plan: { lines: [], totalCents: 0, reach: 0 }, items: [], fromAnswers: false };
    const eachesPerCase = casesToEaches(1, request.eachesPerBox, request.boxesPerCase);
    const deliveries = current.plan.lines.map((line) => {
      const item = current.items.find((row) => row.itemId === line.itemId);
      return {
        label: line.itemId,
        cases: line.cases,
        arrivalDays: item.arrivalDays,
        eaches: casesToEaches(line.cases, item.eachesPerBox, item.boxesPerCase),
      };
    });
    const cover = desk.inHouseCoverResult();
    const site = cover ? desk.internalSites().find((row) => row.id === cover.siteId) : null;
    const transfer = site ? [{
      label: COPY["desk.v5"].sourceInHouse.text,
      arrivalDays: transferArrivalDays(site.transferHours),
      eaches: casesToEaches(site.cases, request.eachesPerBox, request.boxesPerCase),
    }] : [];
    const rows = desk.catalogs ? supplierRows(desk.requestContext(), desk.catalogs).map((row) => ({
      ...row,
      supplierId: LETTERS.find((letter) => (desk.catalogs[letter]?.items || []).some((item) => item.itemId === row.itemId)) || "",
    })) : [];
    return {
      scenario,
      store,
      rows,
      site,
      deliveries,
      eachesPerCase,
      unit: desk.unitWord(),
      plan: current.plan,
      fromAnswers: current.fromAnswers,
      none: coverageFigures({ scenario, deliveries: [] }),
      withPlan: coverageFigures({ scenario, deliveries }),
      withTransfer: coverageFigures({ scenario, deliveries: transfer }),
      cost: planCostDelta(current.plan, scenario.usualPriceCentsPerCase),
      spec: specCounts(rows),
      changes: desk.changes(),
      status: desk.daysLeftStatus(),
      watch: watchGroups(desk.watchItems()),
    };
  }

  static render(desk) {
    const root = document.querySelector("#dashboard");
    if (!root) return;
    const key = desk.productNumber + ":" + desk.session.scenario.targetDay;
    if (key !== Dashboard.itemKey) {
      Dashboard.itemKey = key;
      Dashboard.day = 0;
    }
    const data = Dashboard.figures(desk);
    Dashboard.data = data;
    document.querySelector("#item-name").textContent = Dashboard.itemName(desk);
    document.querySelector("#item-number").textContent = desk.productNumber || "";
    root.querySelector("#dash-stats").innerHTML = Dashboard.statCards(data);
    root.querySelector("#dash-requests").innerHTML = Dashboard.requestCards(data);
    root.querySelector("#dash-small").innerHTML = Dashboard.smallCards(data);
    root.querySelector("#dash-gauge").innerHTML = Dashboard.gaugeCard(data);
    root.querySelector("#dash-source").textContent = say(data.fromAnswers ? DASH.fromAnswers : DASH.fromSaved);
    Dashboard.renderTrend();
    Dashboard.renderRoom();
    Dashboard.renderAlerts();
    Dashboard.renderBriefs();
  }

  /** The summary line, flags and next step on each group under the dashboard. */
  static renderBriefs() {
    const { rows, none, withPlan, status, plan, scenario, store, spec, changes, deliveries, fromAnswers, cost } = Dashboard.data;
    const copy = COPY["desk.briefs"];
    const briefs = groupBriefs({
      daysLeft: none.daysLeft,
      status: status.status,
      rows,
      unanswered: LETTERS.filter((id) => ["unreachable", "bad"].includes(store.supplierState(id).status)).length,
      answered: fromAnswers,
      hasPlan: deliveries.length > 0 || Boolean(plan.message),
      shortDays: withPlan.shortDays,
      changes,
    });
    const lines = {
      item: say(copy.item, { passed: spec.passed, listed: spec.listed }),
      plan: deliveries.length
        ? say(fromAnswers ? copy.plan : copy.planSaved, { day: Math.min(withPlan.reachDay, scenario.targetDay), target: scenario.targetDay, cost: formatDollarsFromCents(cost.totalCents) })
        : say(withPlan.shortDays > 0 ? copy.planNone : copy.planNotNeeded, { target: scenario.targetDay }),
      changes: say(copy.changes, { old: changes.length, contract: changes.filter((row) => row.onContract).length }),
      assistant: say(copy.assistant),
    };
    for (const [id, brief] of Object.entries(briefs)) {
      const group = document.querySelector("#group-" + id);
      if (!group) continue;
      const step = say(copy.steps[brief.next], { item: brief.item });
      const text = (flag) => sayCount(copy[flag.key], copy[flag.key + "One"] || copy[flag.key], flag.n);
      group.querySelector(".group-hint").textContent = lines[id];
      group.querySelector(".group-flags").innerHTML = brief.flags
        .map((flag) => `<span class="flag" data-level="${flag.level}">${esc(text(flag))}</span>`).join("");
      group.querySelector("summary").classList.toggle("has-flags", brief.flags.length > 0);
      const act = brief.next === "none" ? "" : brief.to ? `data-jump="${esc(brief.to)}"` : "data-ask";
      group.querySelector(".group-bar").innerHTML = brief.flags
        .map((flag) => `<button type="button" class="flag" data-level="${flag.level}" data-jump="${flag.to}">${esc(text(flag))}</button>`).join("")
        + (act ? `<button type="button" class="group-go" ${act}>${esc(step)}</button>` : `<span class="quiet">${esc(step)}</span>`);
    }
  }

  static itemName(desk) {
    if (desk.scenarioId === "gloves") return (desk.size === "L" ? COPY["desk.block"].headingL : COPY["desk.block"].heading).text;
    const example = (desk.examples || []).find((row) => row.id === desk.scenarioId);
    return example ? COPY["desk.scenarios"][example.headingKey].text : "";
  }

  static statCards(data) {
    const { scenario, none, withPlan, status, unit } = data;
    const target = scenario.targetDay;
    const end = none.series[target].eaches;
    const peak = peakStock(withPlan.series);
    const reachStatus = barStatus(withPlan.reachDay, target);
    const words = { ok: COPY["desk.bars"].statusOk.text, low: COPY["desk.bars"].statusLow.text, critical: COPY["desk.bars"].statusCritical.text };
    return `
      <article class="tile stat">
        <div class="tile-top">${icon("box")}${chip(status.status, status.statusText)}</div>
        <h2 class="tile-label">${say(DASH.onHand)}</h2>
        <p class="tile-number"><b>${count(scenario.onHandEaches)}</b><span>${esc(unit)}</span></p>
        <div class="well">${sparkline(none.series, {
          mark: Math.min(none.daysLeft, target),
          aria: end === 0
            ? say(DASH.burnAria, { start: count(scenario.onHandEaches), unit, day: none.series.find((row) => row.eaches === 0).day })
            : say(DASH.burnAriaLasts, { start: count(scenario.onHandEaches), unit, end: count(end), day: target }),
        })}</div>
      </article>
      <article class="tile stat">
        <div class="tile-top">${icon("flag")}${chip(reachStatus, words[reachStatus])}</div>
        <h2 class="tile-label">${say(DASH.planReach)}</h2>
        <p class="tile-number"><b>${say(DASH.dayNumber, { day: withPlan.reachDay })}</b><span>${say(DASH.ofDay, { day: target })}</span></p>
        <div class="well">${sparkline(withPlan.series, {
          mark: peak.day,
          aria: say(DASH.planAria, { start: count(scenario.onHandEaches), unit, peakDay: peak.day, peak: count(peak.eaches), end: count(withPlan.series[target].eaches), day: target }),
        })}</div>
      </article>`;
  }

  static contactStatus(data, supplierId) {
    const state = data.store.supplierState(supplierId).status;
    if (state === "quoted") return say(DASH.statusQuoted, { time: Dashboard.desk.quoteTime(data.store.rawQuote(supplierId)?.quotedAt) });
    if (state === "declined") return say(DASH.statusDeclined);
    if (state === "unreachable" || state === "bad") return say(DASH.statusUnreachable);
    return say(DASH.statusIdle);
  }

  static requestCards(data) {
    const passed = data.rows.filter((row) => !row.blocked).sort((a, b) => a.arrivalDays - b.arrivalDays).slice(0, 2);
    if (!passed.length) return `<p class="request-none">${say(DASH.requestsNone)}</p>`;
    return passed.map((row) => {
      const line = data.deliveries.find((item) => item.label === row.itemId);
      const letter = row.supplierId.toUpperCase();
      return `<article class="request">
        <div class="request-top">
          <div><p class="request-day">${say(DASH.dayNumber, { day: row.arrivalDays })}</p><p class="request-sub">${say(DASH.arrives)}</p></div>
          <button type="button" class="round" data-open-item="${esc(row.itemId)}" aria-label="${esc(say(DASH.itemDetail, { item: row.itemId }))}">${icon("open")}</button>
        </div>
        <p class="request-state">${esc(Dashboard.contactStatus(data, row.supplierId))}</p>
        <p class="request-deal${isOnContract(row.itemId) ? " is-on" : ""}">${say(isOnContract(row.itemId) ? COPY["desk.contract"].onShort : COPY["desk.contract"].off)}</p>
        <div class="request-who"><span class="face" aria-hidden="true">${letter}</span>
          <div><p class="request-name">${COPY["desk.common"]["supplier" + letter].text}</p>
          <p class="request-item">${esc(say(line ? DASH.itemHold : DASH.itemListed, { item: row.itemId, cases: line ? line.cases : row.casesAvailable }))}</p></div></div>
      </article>`;
    }).join("");
  }

  static smallCards(data) {
    const { cost, spec, none } = data;
    const delta = cost.direction === "more"
      ? say(DASH.deltaMore, { amount: formatDollarsFromCents(cost.deltaCents) })
      : cost.direction === "less"
        ? say(DASH.deltaLess, { amount: formatDollarsFromCents(-cost.deltaCents) })
        : cost.direction === "same" ? say(DASH.deltaSame) : "";
    const noPlan = none.shortDays === 0 ? DASH.planCostNotNeeded : DASH.planCostNone;
    return `
      <article class="tile small">
        <div class="tile-top">${icon("coin")}<button type="button" class="round" data-jump="#screen-plan" aria-label="${say(DASH.openPlan)}">${icon("open")}</button></div>
        <h2 class="tile-label">${say(DASH.planCost)}</h2>
        <p class="small-line"><b>${cost.direction === "none" ? say(noPlan) : formatDollarsFromCents(cost.totalCents)}</b><span>${delta}</span></p>
      </article>
      <article class="tile small">
        <div class="tile-top">${icon("check")}<button type="button" class="round" data-jump="#supplier-list" aria-label="${say(DASH.openSuppliers)}">${icon("open")}</button></div>
        <h2 class="tile-label">${say(DASH.specCheck)}</h2>
        <p class="small-line"><b>${say(DASH.specPassed, spec)}</b><span>${say(DASH.specPassedWord)}</span></p>
      </article>`;
  }

  static gaugeCard(data) {
    const { scenario, none, status } = data;
    const target = scenario.targetDay;
    const words = { critical: say(DASH.gaugeCritical), low: say(DASH.gaugeLow), ok: say(DASH.gaugeOk) };
    const watch = data.watch.map((group) => `<div class="watch-group">
        <p class="key key-${group.status}"${status.status === group.status ? ' aria-current="true"' : ""}>${say(DASH.watchGroup, { status: words[group.status], n: group.total })}</p>
        ${group.items.map((item) => `<button type="button" class="watch-item" data-watch="${esc(item.id)}" data-size="${esc(item.size)}"${item.current ? ' aria-current="true"' : ""} aria-label="${esc(say(DASH.watchAria, { name: item.name, status: words[group.status], value: sayCount(COPY["desk.bars"].daysLeftValue, COPY["desk.bars"].daysLeftValueOne, item.daysLeft) }))}"><span>${esc(item.name)}</span><b>${say(DASH.watchDays, { n: item.daysLeft })}</b></button>`).join("")}
      </div>`).join("");
    return `
      <div class="gauge-main">
        <div class="gauge-head"><h2 class="tile-title">${say(DASH.gaugeHeading)}</h2>${status.why}</div>
        <div role="img" aria-label="${esc(say(DASH.gaugeAria, { percent: none.percent, status: status.statusText }))}">
          ${gauge(gaugeSegments(scenario.onHandEaches / scenario.dailyUseEaches, target, GAUGE_SEGMENTS), none.percent, status.status)}
        </div>
        <p class="gauge-days">${say(DASH.gaugeDays, { n: none.coveredDays, day: target })}</p>
      </div>
      <section class="watch" aria-label="${say(DASH.watchHeading)}"><h2 class="tile-title">${say(DASH.watchHeading)}</h2>${watch}</section>`;
  }

  // ---------- Trend card ----------

  static trendFigures() {
    const { data, mode } = Dashboard;
    return mode === "none" ? data.none : mode === "transfer" ? data.withTransfer : data.withPlan;
  }

  static renderTrend() {
    const { data, mode, table } = Dashboard;
    const root = document.querySelector("#dash-trend");
    const figures = Dashboard.trendFigures();
    const { series } = figures;
    const { targetDay: target, restockDay } = data.scenario;
    const top = Math.max(...series.map((row) => row.eaches), 1);
    // The most useful marks first. A mark too close to a kept one is left
    // out. Its value is still in the bar's readout and the table.
    const wanted = [[target, DASH.markTarget]];
    if (figures.reachDay < target) wanted.push([figures.reachDay, DASH.markOut]);
    else wanted.push([figures.daysLeft, DASH.markOnHand]);
    wanted.push([restockDay, DASH.markRestock]);
    const room = Math.max(3, Math.ceil(target * 0.16));
    const marks = [];
    for (const [day, entry] of wanted) {
      if (day >= 0 && day <= target && marks.every((mark) => Math.abs(mark.day - day) >= room)) marks.push({ day, entry });
    }
    const options = [["plan", DASH.trendPlan], ["none", DASH.trendNone], ["transfer", DASH.trendTransfer]]
      .map(([id, entry]) => `<option value="${id}"${id === mode ? " selected" : ""}>${say(entry)}</option>`).join("");
    const at = (day) => ((day + 0.5) / series.length) * 100;
    const unitTitle = data.unit.charAt(0).toUpperCase() + data.unit.slice(1);
    const body = table
      ? `<div class="trend-table" tabindex="0" role="region" aria-label="${say(DASH.trendHeading)}"><table><thead><tr><th scope="col">${say(DASH.colDay)}</th><th scope="col">${say(DASH.colStock)}</th></tr></thead><tbody>${series.map((row) => `<tr><td>${row.day}</td><td>${count(row.eaches)}</td></tr>`).join("")}</tbody></table></div>`
      : `<div class="bars" id="trend-bars" tabindex="0" role="group" aria-label="${esc(say(DASH.trendSub, { unit: unitTitle }))}">
          <div class="bars-plot">${series.map((row) => `<span class="bar${row.received.length ? " bar-in" : ""}" data-day="${row.day}"><i style="height:${Math.round((row.eaches / top) * 1000) / 10}%"></i></span>`).join("")}</div>
          ${marks.map(({ day, entry }) => `<span class="mark mark-${entry === DASH.markTarget ? "target" : entry === DASH.markRestock ? "restock" : "out"}" style="left:${at(day)}%"><i></i><b>${say(DASH.dayNumber, { day })}</b><small>${say(entry)}</small></span>`).join("")}
          <output class="bars-tip" hidden></output>
        </div>`;
    root.innerHTML = `
      <div class="trend-head">
        <div><h2 class="tile-title">${say(DASH.trendHeading)}</h2><p class="tile-sub">${esc(say(DASH.trendSub, { unit: unitTitle }))}</p></div>
        <span class="pick"><select id="trend-mode" aria-label="${say(DASH.trendMode)}">${options}</select>${icon("chevron")}</span>
      </div>
      <div class="trend-figure"><p class="trend-number"><b>${figures.reachDay}</b>${figures.daysAdded > 0 ? `<span>${sayCount(DASH.trendAdded, DASH.trendAddedOne, figures.daysAdded)}</span>` : ""}</p>
        <button type="button" class="text-button" id="trend-table-toggle" aria-pressed="${table}">${say(table ? DASH.trendChart : DASH.trendTable)}</button></div>
      <p class="tile-sub trend-unit">${say(figures.reachDay === 1 ? DASH.trendDaysOne : DASH.trendDays)}</p>
      ${body}`;
    root.querySelector("#trend-mode").addEventListener("change", (event) => {
      Dashboard.mode = event.target.value;
      Dashboard.renderTrend();
      root.querySelector("#trend-mode").focus();
    });
    root.querySelector("#trend-table-toggle").addEventListener("click", () => {
      Dashboard.table = !Dashboard.table;
      Dashboard.renderTrend();
      root.querySelector("#trend-table-toggle").focus();
    });
    Dashboard.bindBars(root.querySelector("#trend-bars"), series);
  }

  static bindBars(chart, series) {
    if (!chart) return;
    const tip = chart.querySelector(".bars-tip");
    const bars = [...chart.querySelectorAll(".bar")];
    let shown = -1;
    const show = (day) => {
      bars[shown]?.classList.remove("is-read");
      shown = day;
      tip.hidden = day < 0;
      if (day < 0) return;
      bars[day].classList.add("is-read");
      const row = series[day];
      const strong = document.createElement("b");
      strong.textContent = say(DASH.trendValue, { n: count(row.eaches), unit: Dashboard.data.unit });
      const when = document.createElement("span");
      when.textContent = day === 0 ? say(DASH.dialToday) : say(DASH.dialDay, { day });
      tip.replaceChildren(strong, when);
      if (row.received.length) {
        const got = document.createElement("span");
        got.textContent = say(DASH.trendReceived, { items: row.received.join(", ") });
        tip.append(got);
      }
      // Keep the readout to the right of the big number.
      const share = Math.max(0.34, (day + 0.5) / series.length);
      tip.style.left = share * 100 + "%";
      tip.style.transform = `translateX(${share === 0.34 ? 0 : -Math.round(share * 100)}%)`;
    };
    chart.addEventListener("pointermove", (event) => {
      const box = chart.getBoundingClientRect();
      show(Math.min(series.length - 1, Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * series.length))));
    });
    chart.addEventListener("pointerleave", () => show(-1));
    chart.addEventListener("focus", () => show(Math.max(0, shown)));
    chart.addEventListener("blur", () => show(-1));
    chart.addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      show(Math.min(series.length - 1, Math.max(0, shown + step)));
    });
  }

  // ---------- Supply room and day dial ----------

  static renderRoom() {
    const { data, day } = Dashboard;
    const stock = data.withPlan.series[day].eaches;
    const handCases = casesForEaches(stock, data.eachesPerCase);
    const passed = data.rows.filter((row) => !row.blocked).sort((a, b) => a.arrivalDays - b.arrivalDays).slice(0, 2);
    const blocked = data.rows.filter((row) => row.blocked);
    const pallets = passed.map((row) => {
      const line = data.deliveries.find((item) => item.label === row.itemId);
      const received = Boolean(line) && day >= line.arrivalDays + 1;
      return { itemId: row.itemId, received, cases: row.casesAvailable - (received ? line.cases : 0) };
    });
    const transferCases = data.site ? data.site.cases : 0;
    const title = say(DASH.roomTitle, {
      hand: cases(handCases),
      move: data.site ? cases(transferCases) : say(DASH.roomNone),
      pass: pallets.map((row) => `${row.itemId} ${cases(row.cases)}`).join(", ") || say(DASH.roomNone),
      held: blocked.map((row) => `${row.itemId} ${cases(row.casesAvailable)}`).join(", ") || say(DASH.roomNone),
    });
    document.querySelector("#room-art").innerHTML = sceneSvg({
      onHandCases: handCases,
      transferCases,
      pallets,
      blocked: blocked.map((row) => ({ cases: row.casesAvailable })),
      labels: [say(DASH.roomStore), say(DASH.roomReceiving), say(DASH.roomHeld)],
      title: esc(title),
    });
    const pins = [];
    const pin = (point, side, text, attribute) => {
      const [x, y] = point;
      pins.push(`<button type="button" class="pin pin-${side}" style="left:${(x / SCENE.width) * 100}%;top:${(y / SCENE.height) * 100}%" ${attribute}><span class="pin-dot" aria-hidden="true"></span><span class="pin-text"><span>${esc(text).replace(", ", "<i>, </i><b>")}${text.includes(", ") ? "</b>" : ""}</span></span></button>`);
    };
    pin(project(0, 3.7, 1.1, 1.5), "right", say(DASH.pinOnHand, { cases: cases(handCases) }), 'data-jump="#screen-shortage"');
    if (data.site) pin(project(0, 3.9, 4.85, 0.75), "left", say(DASH.pinTransfer, { cases: cases(transferCases) }), 'data-jump="#screen-internal"');
    const spots = [[project(1, 5.6, 2.6, 0.95), "right"], [project(1, 3.2, 4.85, 0.6), "left"]];
    pallets.forEach((row, index) => {
      const received = row.received && row.cases === 0;
      pin(spots[index][0], spots[index][1], say(received ? DASH.pinReceived : DASH.pinItem, { item: row.itemId, cases: cases(row.cases) }), `data-open-item="${esc(row.itemId)}"`);
    });
    if (blocked.length) {
      const text = blocked.length === 1
        ? `${blocked[0].itemId}, ${COPY["desk.v5"].specBlocked.text.toLowerCase()}`
        : sayCount(COPY["desk.v5"].blockedCount, COPY["desk.v5"].blockedCountOne, blocked.length);
      pin(project(2, 5.5, 3.1, 1.15), "right", text, 'data-jump="#supplier-list"');
    }
    // Keep keyboard focus on a pin when the room is drawn again.
    document.querySelector("#room-pins").innerHTML = pins.join("");
    Dashboard.renderDial(stock);
  }

  static renderDial(stock) {
    const { data, day } = Dashboard;
    const target = data.scenario.targetDay;
    const input = document.querySelector("#day-range");
    input.max = String(target);
    input.value = String(day);
    const words = day === 0 ? say(DASH.dialToday) : say(DASH.dialDay, { day });
    const stockText = say(DASH.dialStock, { n: count(stock), unit: data.unit }) + (day > 0 && data.deliveries.length ? " " + say(DASH.dialWithPlan) : "");
    input.setAttribute("aria-valuetext", words + ". " + stockText);
    document.querySelector("#day-label").textContent = words;
    document.querySelector("#day-stock").textContent = stockText;
    // Six ticks for each day, on a shallow arc. Whole days are longer.
    const spot = (share, out) => {
      const turn = (share - 0.5) * 1.05;
      return [260 + Math.sin(turn) * (470 + out), -392 + Math.cos(turn) * (470 + out)].map((v) => Math.round(v * 10) / 10);
    };
    const steps = target * 6;
    let ticks = "";
    for (let index = 0; index <= steps; index += 1) {
      const share = index / steps;
      const whole = index % 6 === 0;
      const fade = Math.min(1, 0.25 + Math.min(share, 1 - share) * 6);
      ticks += `<path class="${index <= day * 6 && day > 0 ? "tick-on" : "tick"}" style="opacity:${Math.round(fade * 100) / 100}" d="M${spot(share, whole ? -5 : 0).join(" ")}L${spot(share, 20).join(" ")}"/>`;
    }
    const [kx, ky] = spot(day / target, 10);
    document.querySelector("#dial-art").innerHTML = `${ticks}<path class="knob-stem" d="M${kx} ${ky - 34}V${ky}"/><circle class="knob" cx="${kx}" cy="${ky}" r="15"/><circle class="knob-eye" cx="${kx}" cy="${ky}" r="5.5"/>`;
    document.querySelector("#day-earlier").disabled = day === 0;
    document.querySelector("#day-today").disabled = day === 0;
    document.querySelector("#day-later").disabled = day === target;
  }

  static setDay(day) {
    Dashboard.day = Math.min(Dashboard.data.scenario.targetDay, Math.max(0, day));
    Dashboard.renderRoom();
  }

  // ---------- Alerts and search ----------

  static alerts() {
    const { scenario, none, withPlan, spec, status, plan } = Dashboard.data;
    const bars = COPY["desk.bars"];
    const list = [];
    if (status.status !== "ok") {
      const value = sayCount(bars.daysLeftValue, bars.daysLeftValueOne, none.daysLeft);
      list.push({ title: say(DASH.alertDays, { status: status.statusText, value }), body: say(bars.valueVsTarget, { value, day: scenario.targetDay }).replace(value + ". ", ""), to: "#screen-shortage" });
    }
    if (none.daysBeforeRestock > 0) {
      list.push({
        title: sayCount(DASH.alertRestock, DASH.alertRestockOne, none.daysBeforeRestock),
        body: say(DASH.alertRestockBody, { left: none.daysLeft, restock: scenario.restockDay }),
        to: "#screen-shortage",
      });
    }
    if (plan.message) {
      list.push({
        title: sayCount(DASH.alertShort, DASH.alertShortOne, withPlan.shortDays),
        body: say(DASH.alertShortBody, { reach: withPlan.reachDay, day: scenario.targetDay }),
        to: "#screen-plan",
      });
    }
    if (spec.blocked > 0) {
      list.push({ title: sayCount(DASH.alertBlocked, DASH.alertBlockedOne, spec.blocked), body: spec.blockedItems.join(", "), to: "#supplier-list" });
    }
    const stale = Dashboard.data.changes.filter((row) => row.places > 0).length;
    if (stale > 0) {
      const contract = COPY["desk.contract"];
      list.push({ title: sayCount(contract.alert, contract.alertOne, stale), body: say(contract.alertBody), to: "#screen-changes" });
    }
    return list;
  }

  static renderAlerts() {
    const list = Dashboard.alerts();
    const button = document.querySelector("#alerts-button");
    button.setAttribute("aria-label", say(DASH.alertsCount, { n: list.length }));
    button.classList.toggle("has-alerts", list.length > 0);
    document.querySelector("#alerts-list").innerHTML = list.length
      ? list.map((row) => `<li><button type="button" data-jump="${row.to}"><b>${esc(row.title)}</b><span>${esc(row.body)}</span></button></li>`).join("")
      : `<li class="alerts-none">${say(DASH.alertsNone)}</li>`;
  }

  /**
   * Everything the search box can find: the hospital items, the supplier
   * items and the internal sites of every sample scenario.
   *
   * :param desk: DeskScreens.
   * :return: [{ text, name, note, scenarioId, size, itemId, to }, ...].
   */
  static searchIndex(desk) {
    const entries = [];
    const home = {};
    const add = (entry) => entries.push({ ...entry, text: [entry.name, entry.note].join(" ") });
    for (const example of desk.examples || []) {
      if (example.id === "gloves") {
        home["exam_glove:M"] = { scenarioId: "gloves", size: "M" };
        home["exam_glove:L"] = { scenarioId: "gloves", size: "L" };
        add({ name: COPY["desk.block"].heading.text, note: `${say(DASH.searchItem)} H-101`, scenarioId: "gloves", size: "M" });
        add({ name: COPY["desk.block"].headingL.text, note: `${say(DASH.searchItem)} H-201`, scenarioId: "gloves", size: "L" });
      } else {
        home[example.spec.category + ":" + example.spec.size] = { scenarioId: example.id, size: "M" };
        add({ name: COPY["desk.scenarios"][example.headingKey].text, note: `${say(DASH.searchItem)} ${example.itemNumber}`, scenarioId: example.id, size: "M" });
      }
    }
    for (const letter of LETTERS) {
      const catalog = desk.catalogs?.[letter];
      for (const item of catalog?.items || []) {
        const place = home[item.spec.category + ":" + item.spec.size];
        if (place) add({ name: item.name, note: `${COPY["desk.common"]["supplier" + letter.toUpperCase()].text} ${item.itemId}`, itemId: item.itemId, ...place });
      }
    }
    for (const site of desk.internalSites()) {
      add({ name: COPY["desk.internal"][site.nameKey].text, note: `${say(DASH.searchSite)}, ${cases(site.cases)}`, to: "#screen-internal" });
    }
    return entries;
  }

  static renderSearch() {
    const found = searchEntries(Dashboard.index, document.querySelector("#search-input").value);
    document.querySelector("#search-results").innerHTML = found.length
      ? found.map((row) => `<li><button type="button" data-found="${Dashboard.index.indexOf(row)}"><b>${esc(row.name)}</b><span>${esc(row.note)}</span></button></li>`).join("")
      : `<li class="alerts-none">${say(DASH.searchNone)}</li>`;
  }

  /** Switch the whole desk to another sample item. */
  static showItem(scenarioId, size) {
    const desk = Dashboard.desk;
    if (scenarioId === desk.scenarioId && size === desk.size) return;
    document.querySelector("#scenario-picker").value = scenarioId;
    desk.applyExample(scenarioId);
    if (size === "L") document.querySelector("#size-l").click();
  }

  static openFound(row) {
    document.querySelector("#search-dialog").close();
    if (row.scenarioId) Dashboard.showItem(row.scenarioId, row.size);
    if (row.itemId) Dashboard.openItem(row.itemId);
    else jump(row.to || "#overview");
  }

  static openItem(itemId) {
    const card = document.querySelector(`[data-supplier-card="${CSS.escape(itemId)}"]`);
    if (card) Dashboard.desk.openSupplierCard(card);
  }

  // ---------- Page wiring ----------

  static bind(desk) {
    const root = document.querySelector("#dashboard");
    if (!root || root.dataset.bound === "1") return;
    root.dataset.bound = "1";
    Dashboard.desk = desk;
    document.body.addEventListener("click", (event) => {
      if (event.target.closest("[data-ask]")) {
        document.querySelector("#ask-suppliers-button").click();
        return;
      }
      const go = event.target.closest("[data-jump]");
      if (go) {
        document.querySelector("#alerts-panel").hidePopover?.();
        jump(go.dataset.jump);
        return;
      }
      const watch = event.target.closest("[data-watch]");
      if (watch) {
        Dashboard.showItem(watch.dataset.watch, watch.dataset.size);
        document.querySelector(`[data-watch="${watch.dataset.watch}"]`)?.focus();
        return;
      }
      const open = event.target.closest("[data-open-item]");
      if (open) Dashboard.openItem(open.dataset.openItem);
    });
    root.querySelector("#dash-ask").addEventListener("click", () => document.querySelector("#ask-suppliers-button").click());
    root.querySelector("#dash-walk").addEventListener("click", () => desk.startWalkthrough());
    root.querySelector("#dash-chat").addEventListener("click", () => {
      desk.askAssistant(say(COPY["desk.whyDetail"].askSupplierQuestion, { supplier: COPY["desk.common"].supplierA.text, item: desk.productName }));
    });
    root.querySelector("#day-range").addEventListener("input", (event) => Dashboard.setDay(Number(event.target.value)));
    root.querySelector("#day-later").addEventListener("click", () => Dashboard.setDay(Dashboard.day + 1));
    root.querySelector("#day-earlier").addEventListener("click", () => Dashboard.setDay(Dashboard.day - 1));
    root.querySelector("#day-today").addEventListener("click", () => Dashboard.setDay(0));
    const dialog = document.querySelector("#search-dialog");
    document.querySelector("#search-button").addEventListener("click", () => {
      Dashboard.index = Dashboard.searchIndex(desk);
      document.querySelector("#search-input").value = "";
      Dashboard.renderSearch();
      dialog.showModal();
    });
    dialog.querySelector("[data-search-close]").addEventListener("click", () => dialog.close());
    document.querySelector("#search-input").addEventListener("input", () => Dashboard.renderSearch());
    document.querySelector("#search-form").addEventListener("submit", (event) => {
      event.preventDefault();
      document.querySelector("#search-results [data-found]")?.click();
    });
    document.querySelector("#search-results").addEventListener("click", (event) => {
      const button = event.target.closest("[data-found]");
      if (button) Dashboard.openFound(Dashboard.index[Number(button.dataset.found)]);
    });
    Dashboard.bindNav();
  }

  // Mark the nav pill of the part of the page being read.
  static bindNav() {
    const links = [...document.querySelectorAll(".nav-pills a")];
    const places = links.map((link) => document.querySelector(link.hash));
    let waiting = false;
    const update = () => {
      waiting = false;
      let current = 0;
      places.forEach((place, index) => {
        if (place && place.getBoundingClientRect().top <= innerHeight * 0.35) current = index;
      });
      links.forEach((link, index) => {
        if (index === current) link.setAttribute("aria-current", "true");
        else link.removeAttribute("aria-current");
      });
    };
    addEventListener("scroll", () => {
      if (waiting) return;
      waiting = true;
      requestAnimationFrame(update);
    }, { passive: true });
    update();
  }
}
