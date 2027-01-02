;(globalThis.deskBuilds ??= new Map()).set("dashboard.js", "73c1146038ba");
// The dashboard: the first screen of the desk. It shows the current item's
// real figures and starts the desk's existing flows. It owns no data. Each
// number comes from the scenario, the plan, the sample catalogs or the
// arithmetic in shared/dashboard.mjs.

import { isOnContract } from "./shared/contracts.mjs?v=73c1146038ba";
import { fitDashboard, reveal } from "./sections.js?v=73c1146038ba";
import { COPY, countEntry } from "./shared/copy.mjs?v=73c1146038ba";
import { groupBriefs } from "./shared/briefs.mjs?v=73c1146038ba";
import { BAR_THRESHOLDS, barStatus } from "./shared/bars.mjs?v=73c1146038ba";
import { casesForEaches, gaugeSegments, peakStock, searchEntries, specCounts, watchGroups } from "./shared/dashboard.mjs?v=73c1146038ba";
import { supplierRows } from "./shared/supply-detail.mjs?v=73c1146038ba";
import { casesToEaches, formatDollarsFromCents } from "./shared/units.mjs?v=73c1146038ba";
import { SCENE, project, sceneSvg } from "./scene.js?v=73c1146038ba";
import { arrivalWords, pickText } from "./view-util.js?v=73c1146038ba";

const DASH = COPY["desk.dash"];
const GAUGE_SEGMENTS = 27;
// Rows the sample list shows. Unused rows stay blank, so its height holds.
const WATCH_ROWS = 4;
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

export function icon(name) {
  return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
}

function chip(status, text) {
  return `<span class="state state-${status}">${esc(text)}</span>`;
}

// "Day 5" or "Days 5 to 11" for each run of days with no stock.
export function dayRuns(runs) {
  return runs.map(([first, last]) => say(first === last ? DASH.trendDay : DASH.trendDayRange, { first, last })).join(", ");
}

function outcomeWords(path) {
  return [
    path.outDays ? sayCount(DASH.trendOut, DASH.trendOutOne, path.outDays, { days: dayRuns(path.out) }) : say(DASH.trendOutNone),
    say(DASH.trendLasts, { day: path.reachDay }),
  ];
}

// A line over a 200 by 80 box. The end points sit inside the box so the
// stroke and the marked point are never cut.
function sparkline(series, { mark, aria, day = 0 }) {
  const top = Math.max(...series.map((row) => row.eaches), 1);
  const last = series.length - 1 || 1;
  const points = series.map((row) => [6 + (row.day / last) * 188, 70 - (row.eaches / top) * 56].map((v) => Math.round(v * 10) / 10));
  const line = points.map((point) => point.join(" ")).join("L");
  const [mx, my] = points[mark];
  return `<svg class="spark" viewBox="0 0 200 80" role="img" aria-label="${esc(aria)}">
    <path class="spark-fill" d="M${points[0][0]} 70L${line}L${points[last][0]} 70Z"/>
    <path class="spark-base" d="M6 70H194"/>
    <path class="spark-line" d="M${line}"/>
    ${day > 0 ? `<path class="spark-day" d="M${points[day][0]} 8V70"/>` : ""}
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
  static frame = 0;
  // "best" is the best plan, "none" is no action.
  static choice = "best";
  static table = false;
  static alertKey = "";
  static itemKey = "";

  /**
   * Collect what does not depend on the day for the current item.
   *
   * :param desk: DeskScreens.
   * :return: The scenario, listed items and counts the cards draw.
   */
  static figures(desk) {
    const { scenario, request, store } = desk.session;
    const rows = desk.listedRows();
    return {
      scenario,
      store,
      rows,
      eachesPerCase: casesToEaches(1, request.eachesPerBox, request.boxesPerCase),
      unit: desk.unitWord(),
      spec: specCounts(rows),
      changes: desk.changes(),
    };
  }

  /**
   * The figures for the selected day, all from the desk's one day picture.
   * Nothing here is written back to the scenario.
   */
  static view() {
    const { day, desk } = Dashboard;
    const pic = desk.picture(day);
    const words = { ok: COPY["desk.bars"].statusOk.text, low: COPY["desk.bars"].statusLow.text, critical: COPY["desk.bars"].statusCritical.text };
    const none = Dashboard.choice === "none";
    return {
      ...pic.view,
      pic,
      noAction: none,
      // What the selected choice does: its line, and what it orders.
      path: none ? pic.view.none : pic.view.plan,
      deliveries: none ? [] : pic.deliveries,
      lines: none ? [] : pic.lines,
      move: none ? null : pic.move,
      critical: none && pic.status === "critical",
      site: pic.transfer,
      words,
      statusText: words[pic.status],
      watch: watchGroups(desk.watchItems(day), 2, WATCH_ROWS),
    };
  }

  /** Keep the selected day with the item: another item or target starts today. */
  static syncDay(desk) {
    const target = desk.session.scenario.targetDay;
    const key = desk.productNumber + ":" + target;
    if (key !== Dashboard.itemKey) {
      Dashboard.itemKey = key;
      Dashboard.day = 0;
    }
    Dashboard.day = Math.min(Dashboard.day, target);
  }

  static render(desk) {
    const root = document.querySelector("#dashboard");
    if (!root) return;
    Dashboard.desk = desk;
    Dashboard.syncDay(desk);
    const data = Dashboard.figures(desk);
    Dashboard.data = data;
    document.querySelector("#item-name").textContent = Dashboard.itemName(desk);
    document.querySelector("#item-number").textContent = desk.productNumber || "";
    root.querySelector("#dash-source").textContent = say(desk.picture(0).source === "answers" && !desk.picture(0).noAnswers ? DASH.fromAnswers : DASH.fromSaved);
    root.querySelector("#day-assume").textContent = say(DASH.assume);
    // The caller has just drawn the sections for this day.
    Dashboard.followed = Dashboard.day;
    Dashboard.draw();
    // Another item or new answers change the heights, so size the page again.
    fitDashboard();
  }

  /** Draw everything that follows the day on the bar, all from one view. */
  static draw() {
    cancelAnimationFrame(Dashboard.frame);
    Dashboard.frame = 0;
    const view = Dashboard.view();
    Dashboard.shown = view;
    document.querySelector("#dash-stats").innerHTML = Dashboard.statCards(Dashboard.data, view);
    document.querySelector("#dash-requests").innerHTML = Dashboard.requestCards(Dashboard.data, view);
    document.querySelector("#dash-small").innerHTML = Dashboard.smallCards(Dashboard.data, view);
    document.querySelector("#dash-gauge").innerHTML = Dashboard.gaugeCard(Dashboard.data, view);
    Dashboard.renderTrend();
    Dashboard.renderRoom();
    Dashboard.renderAlerts();
    Dashboard.renderBriefs();
    Dashboard.renderAlert();
    Dashboard.sizeLabels();
    if (Dashboard.followed !== Dashboard.day) {
      Dashboard.followed = Dashboard.day;
      Dashboard.desk.followDay();
    }
  }

  /** Go back to today at once, for the actions that happen today. */
  static goToday() {
    if (!Dashboard.data || Dashboard.day === 0) return;
    Dashboard.day = 0;
    Dashboard.draw();
  }

  /** The summary line, flags and next step on each group under the dashboard. */
  static renderBriefs() {
    const { rows, scenario, store, spec, changes } = Dashboard.data;
    const view = Dashboard.shown;
    const { pic, day } = view;
    const fromAnswers = pic.source === "answers" && !pic.noAnswers;
    const target = scenario.targetDay;
    const copy = COPY["desk.briefs"];
    const briefs = groupBriefs({
      daysLeft: view.daysLeft,
      status: view.status,
      rows: rows.map((row) => ({ ...row, late: pic.suppliers.some((each) => each.itemId === row.itemId && each.late) })),
      unanswered: LETTERS.filter((id) => ["unreachable", "bad"].includes(store.supplierState(id).status)).length,
      answered: fromAnswers,
      hasPlan: pic.lines.length > 0 || Boolean(pic.move) || Boolean(pic.message) || pic.noHelp,
      shortDays: pic.shortDays,
      emptyDays: day > 0 ? pic.emptyDays : 0,
      changes,
    });
    const cost = formatDollarsFromCents(pic.totalCents);
    const reach = Math.min(pic.reachDay, target);
    let planLine;
    if (pic.move) {
      planLine = say(copy.planMove, { day, reach, target });
    } else if (day > 0 && pic.noAnswers) {
      planLine = say(copy.planDayNoAnswer);
    } else if (day === 0) {
      planLine = pic.lines.length
        ? say(fromAnswers ? copy.plan : copy.planSaved, { day: reach, target, cost })
        : say(pic.shortDays > 0 ? copy.planNone : copy.planNotNeeded, { target });
    } else if (!pic.lines.length) {
      planLine = say(pic.noHelp ? copy.planDayNone : copy.planDayNotNeeded, { day });
    } else {
      planLine = pic.emptyDays
        ? sayCount(copy.planDayEmpty, copy.planDayEmptyOne, pic.emptyDays, { day, cost })
        : say(copy.planDay, { day, reach, target, cost });
    }
    const lines = {
      item: say(copy.item, { passed: spec.passed, listed: spec.listed }),
      plan: planLine,
      changes: say(copy.changes, { old: changes.length, contract: changes.filter((row) => row.onContract).length }),
      assistant: say(copy.assistant),
    };
    for (const [id, brief] of Object.entries(briefs)) {
      const group = document.querySelector("#group-" + id);
      if (!group) continue;
      const step = say(copy.steps[brief.next], { item: brief.item });
      const text = (flag) => sayCount(copy[flag.key], copy[flag.key + "One"] || copy[flag.key], flag.n);
      group.querySelector(".group-hint").textContent = lines[id];
      // Item changes do not depend on the day. The tiles that follow the day
      // name it when it is not today.
      const when = day > 0 ? say(DASH.groupDay, { day }) : say(DASH.groupToday);
      // Under No action these two still show the plan, and say so.
      const marked = view.noAction && (id === "item" || id === "plan");
      group.classList.toggle("is-plan-view", marked);
      group.querySelector(".group-today").textContent = id === "changes" ? say(DASH.groupToday)
        : marked ? say(DASH.groupBest)
          : id !== "assistant" && day > 0 ? when : "";
      if (id === "item" || id === "plan") {
        let note = group.querySelector(".plan-note");
        if (!note) {
          note = document.createElement("p");
          note.className = "plan-note";
          note.textContent = say(DASH.planNote);
          group.querySelector(".group-bar").before(note);
        }
        note.hidden = !marked;
      }
      group.querySelector(".group-flags").innerHTML = brief.flags
        .map((flag) => `<span class="flag" data-level="${flag.level}">${esc(text(flag))}</span>`).join("");
      group.querySelector("summary").classList.toggle("has-flags", brief.flags.length > 0);
      const act = brief.next === "none" ? "" : brief.to ? `data-jump="${esc(brief.to)}"` : "data-ask";
      group.querySelector(".group-bar").innerHTML = brief.flags
        .map((flag) => `<button type="button" class="flag" data-level="${flag.level}" data-jump="${flag.to}">${esc(text(flag))}</button>`).join("")
        + (act ? `<button type="button" class="group-go" ${act}>${esc(step)}</button>` : `<span class="quiet">${esc(step)}</span>`);
    }
  }

  /** What waiting to the selected day does, days without stock first. */
  static waitText(view) {
    const { pic, day } = view;
    if (view.noAction) return "";
    if (day === 0) return say(DASH.waitHint);
    const { emptyDays, totalCents } = pic.vsToday;
    const days = emptyDays > 0 ? sayCount(DASH.waitDays, DASH.waitDaysOne, emptyDays)
      : emptyDays < 0 ? sayCount(DASH.waitFewer, DASH.waitFewerOne, -emptyDays)
        : say(DASH.waitDaysNone);
    const amount = formatDollarsFromCents(Math.abs(totalCents));
    const money = pic.noHelp ? say(DASH.waitNoHelp)
      : pic.move ? say(DASH.waitMove)
        : totalCents < 0 ? say(DASH.waitLess, { amount })
          : totalCents > 0 ? say(DASH.waitMore, { amount })
            : say(pic.totalCents ? DASH.waitSame : DASH.waitNothing);
    return say(DASH.waitLine, { day, days, money });
  }

  static itemName(desk) {
    if (desk.scenarioId === "gloves") return (desk.size === "L" ? COPY["desk.block"].headingL : COPY["desk.block"].heading).text;
    const example = (desk.examples || []).find((row) => row.id === desk.scenarioId);
    return example ? COPY["desk.scenarios"][example.headingKey].text : "";
  }

  static statCards(data, view) {
    const { scenario, unit } = data;
    const target = scenario.targetDay;
    const { day, words } = view;
    const none = view.none.series.slice(0, target + 1);
    const plan = view.path.series.slice(0, target + 1);
    const start = count(scenario.onHandEaches);
    const end = none[target].eaches;
    const peak = peakStock(plan);
    const runOut = none.findIndex((row) => row.eaches === 0);
    const { aheadDays, shortDays, reachStatus, reachDay } = view.path;
    const { outFrom } = view.pic.noAction;
    const reason = view.noAction && outFrom ? say(DASH.reasonNoStock, { day: outFrom })
      : aheadDays > 0 ? sayCount(DASH.reasonAhead, DASH.reasonAheadOne, aheadDays)
      : reachStatus === "ok" ? say(DASH.reasonMet) : sayCount(DASH.reasonShort, DASH.reasonShortOne, shortDays);
    return `
      <article class="stat">
        <div class="tile-top">${icon("box")}${chip(view.status, view.statusText)}</div>
        <h2 class="tile-label">${say(DASH.onHand)}</h2>
        <p class="tile-number"><b>${count(view.eaches)}</b><span>${esc(unit)}</span></p>
        <p class="tile-why" aria-hidden="true">&nbsp;</p>
        <div class="well">${sparkline(none, {
          day,
          mark: day > 0 ? day : runOut < 0 ? target : runOut,
          aria: end === 0
            ? say(DASH.burnAria, { start, unit, day: runOut })
            : say(DASH.burnAriaLasts, { start, unit, end: count(end), day: target }),
        })}</div>
      </article>
      <article class="stat">
        <div class="tile-top">${icon("flag")}${chip(reachStatus, words[reachStatus])}</div>
        <h2 class="tile-label">${say(DASH.planReach)}</h2>
        <p class="tile-number"><b>${say(DASH.dayNumber, { day: reachDay })}</b><span>${say(DASH.ofDay, { day: target })}</span></p>
        <p class="tile-why">${esc(reason)}</p>
        <div class="well">${sparkline(plan, {
          day,
          mark: peak.day,
          aria: say(DASH.planAria, { start, unit, peakDay: peak.day, peak: count(peak.eaches), end: count(plan[target].eaches), day: target }),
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

  static requestCards(data, view) {
    const passed = data.rows.filter((row) => !row.blocked).sort((a, b) => a.arrivalDays - b.arrivalDays).slice(0, 2);
    if (!passed.length) return `<p class="request-none">${say(DASH.requestsNone)}</p>`;
    const { pick } = view.pic;
    const nothing = view.noAction ? DASH.cardNothing : pick === "transfer" ? DASH.cardTransfer
      : pick === "none" ? DASH.cardNoHelp : pick === "not-needed" ? DASH.cardNotNeeded : null;
    return passed.map((row) => {
      const line = view.lines.find((item) => item.itemId === row.itemId);
      const letter = row.supplierId.toUpperCase();
      return `<article class="request">
        <div class="request-top">
          <div><p class="request-day">${nothing ? say(DASH.cardNoOrder) : say(DASH.dayNumber, { day: view.day + row.arrivalDays })}</p><p class="request-sub">${say(nothing || (line ? DASH.arrives : DASH.cardIfOrdered))}</p></div>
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

  /** The one line under the plan cost. It always says what day it is about. */
  static costLine(view) {
    const { pic, day } = view;
    if (view.noAction) {
      const { outFrom, reachDay } = pic.noAction;
      return outFrom ? say(DASH.noStockFrom, { day: outFrom }) : say(DASH.lastsThroughDay, { day: reachDay });
    }
    const { cost } = pic;
    if (pic.move) return say(day ? DASH.costTransfer : DASH.costTransferToday, { day });
    if (pic.pick === "not-needed") return say(DASH.costNotNeeded, { day });
    if (pic.pick === "none") return say(pic.noAnswers ? DASH.costNoAnswer : DASH.costNone, { day });
    const amount = formatDollarsFromCents(Math.abs(cost.deltaCents));
    const delta = cost.direction === "more" ? say(DASH.deltaMore, { amount })
      : cost.direction === "less" ? say(DASH.deltaLess, { amount }) : say(DASH.deltaSame);
    return say(day ? DASH.costOrder : DASH.costOrderToday, { day, delta });
  }

  static smallCards(data, view) {
    const { spec } = data;
    const cents = view.noAction ? view.pic.noAction.totalCents : view.pic.totalCents;
    return `
      <article class="small">
        <div class="tile-top">${icon("coin")}<button type="button" class="round" data-jump="#screen-plan" aria-label="${say(DASH.openPlan)}">${icon("open")}</button></div>
        <h2 class="tile-label">${say(DASH.planCost)}</h2>
        <p class="small-line"><b>${formatDollarsFromCents(cents)}</b><span>${esc(Dashboard.costLine(view))}</span></p>
      </article>
      <article class="small">
        <div class="tile-top">${icon("check")}<button type="button" class="round" data-jump="#supplier-list" aria-label="${say(DASH.openSuppliers)}">${icon("open")}</button></div>
        <h2 class="tile-label">${say(DASH.specCheck)}</h2>
        <p class="small-line"><b>${say(DASH.specPassed, spec)}</b></p>
      </article>`;
  }

  static gaugeCard(data, view) {
    const { scenario } = data;
    const target = scenario.targetDay;
    const { day, goalDays, coveredDays, percent } = view;
    const words = { critical: say(DASH.gaugeCritical), low: say(DASH.gaugeLow), ok: say(DASH.gaugeOk) };
    const blanks = Math.max(0, WATCH_ROWS - view.watch.reduce((sum, group) => sum + group.items.length, 0));
    const watch = view.watch.map((group, index) => `<div class="watch-group">
        <p class="key key-${group.status}"${view.status === group.status ? ' aria-current="true"' : ""}>${say(DASH.watchGroup, { status: words[group.status], n: group.total })}</p>
        ${group.items.map((item) => `<button type="button" class="watch-item" data-watch="${esc(item.id)}" data-size="${esc(item.size)}"${item.current ? ' aria-current="true"' : ""} aria-label="${esc(say(DASH.watchAria, { name: item.name, status: words[group.status], value: sayCount(COPY["desk.bars"].daysLeftValue, COPY["desk.bars"].daysLeftValueOne, item.daysLeft) }))}"><span>${esc(item.name)}</span><b>${say(DASH.watchDays, { n: item.daysLeft })}</b></button>`).join("")}${index === view.watch.length - 1 ? `<div class="watch-item watch-blank" aria-hidden="true"></div>`.repeat(blanks) : ""}
      </div>`).join("");
    const covered = day === 0 ? say(DASH.gaugeDays, { n: coveredDays, day: target })
      : day < target ? say(DASH.gaugeDaysAfter, { n: coveredDays, left: goalDays, day: target })
        : say(DASH.gaugeDaysTarget, { n: view.daysLeft, day: target });
    // Today's Low or Critical keeps the desk's own dialog. Every other day, and
    // an OK today, explains the figures of the day shown.
    const status = day === 0 ? Dashboard.desk.daysLeftStatus(0) : null;
    const why = status && status.why ? status.why : Dashboard.dayWhy(data, view);
    return `
      <div class="gauge-main">
        <div class="gauge-head"><h2 class="tile-title">${say(DASH.gaugeHeading)}</h2>${why}</div>
        <div role="img" aria-label="${esc(say(day === 0 ? DASH.gaugeAria : DASH.gaugeAriaAfter, { percent, status: view.statusText }))}">
          ${gauge(gaugeSegments(view.eaches / scenario.dailyUseEaches, goalDays, GAUGE_SEGMENTS), percent, view.status)}
        </div>
        <p class="gauge-days">${covered}</p>
      </div>
      <section class="watch" aria-label="${say(DASH.watchHeading)}"><h2 class="tile-title">${say(DASH.watchHeading)}</h2>${watch}</section>`;
  }

  static dayWhy(data, view) {
    const { scenario, unit } = data;
    const { day, targetDay: target, goalDays, daysLeft, percent, statusText, status } = view;
    const values = { after: day, n: count(view.eaches), unit, left: daysLeft, goal: goalDays, day: target };
    const now = say(day === 0 ? DASH.whyNowToday : day < target ? DASH.whyNowAfter : DASH.whyNowPast, values);
    const rule = say(DASH.whyRule, { percent, status: statusText });
    const order = view.noAction ? say(DASH.whyNothing, { reach: view.path.reachDay })
      : view.deliveries.length ? say(view.move ? DASH.whyTransfer : DASH.whyOrder, { after: day, reach: view.plan.reachDay }) : "";
    const attributes = {
      "data-why": "1",
      "data-own": "1",
      "data-title": say(DASH.whyDayTitle),
      "data-value": now,
      "data-rule": rule,
      "data-next": order,
      "data-status": status,
      "aria-label": say(DASH.whyDayAria, { status: statusText }),
    };
    return `<button type="button" class="bar-why" ${Object.entries(attributes).map(([name, value]) => `${name}="${esc(value)}"`).join(" ")}>${say(DASH.whyButton)}</button>`;
  }

  // Keep the words inside the drawings at 11 px or more as shown, whatever
  // the drawing and the page are scaled to.
  static sizeLabels() {
    const zoom = parseFloat(document.querySelector("#dashboard").style.zoom) || 1;
    for (const [selector, property, base] of [["#dash-gauge .gauge", "--cut", 11], ["#room-art svg", "--floor-text", 17]]) {
      const art = document.querySelector(selector);
      if (!art) continue;
      // Browsers differ on whether a measured box includes the page zoom, so
      // the parent's two widths say which this one is.
      const holder = art.parentElement;
      const factor = holder.offsetWidth > 0 ? holder.getBoundingClientRect().width / holder.offsetWidth : 1;
      const box = art.getBoundingClientRect();
      const view = art.viewBox.baseVal;
      const scale = (Math.min(box.width / view.width, box.height / view.height) / (factor || 1)) * zoom;
      if (scale > 0) art.style.setProperty(property, Math.max(base, Math.ceil((11.1 / scale) * 10) / 10) + "px");
    }
  }

  // ---------- Trend card ----------

  static renderTrend() {
    const { data, table, shown: view } = Dashboard;
    const root = document.querySelector("#dash-trend");
    const { path, day, targetDay: target, move } = view;
    const { series } = path;
    const order = view.deliveries;
    const top = view.pic.top[view.noAction ? "none" : "plan"];
    const onHandDay = Math.floor(data.scenario.onHandEaches / data.scenario.dailyUseEaches);
    const arrivals = [...new Set(order.map((row) => day + row.arrivalDays))].sort((a, b) => a - b);
    // The most useful marks first: when the order goes in, when it arrives,
    // the target, and where stock ends. A mark too close to a kept one is left
    // out. Its value is still in the words, the readout and the table.
    // At the left end the order and a close arrival share one mark, so the
    // words never run off the card or into each other.
    const joined = order.length > 0 && day < 2 && arrivals[0] - day < 5;
    const wanted = joined ? [[day, DASH[move ? "markTransfer" : "markOrder"], arrivals[0]]]
      : order.length ? [[day, DASH[move ? "markTransfer" : "markOrder"]], [arrivals[0], DASH.markArrives]] : [];
    wanted.push([target, DASH.markTarget]);
    if (path.reachDay < target) wanted.push([path.reachDay, DASH.markOut]);
    else wanted.push([onHandDay, DASH.markOnHand]);
    const marks = [];
    for (const [markDay, entry, also] of wanted) {
      // The order and its arrival may sit close: their words are pushed apart.
      // Any other mark needs room of its own.
      const room = entry === DASH.markArrives ? 1 : entry === DASH.markTarget ? 3 : entry === DASH.markOut || entry === DASH.markOnHand ? Math.max(5, Math.ceil(series.length * 0.22)) : 0;
      // A shared mark carries longer words, so the next one keeps further off.
      const clear = (mark) => Math.abs((mark.also ?? mark.day) - markDay) >= room + (mark.also === undefined ? 0 : 2) && Math.abs(mark.day - markDay) >= room;
      if (markDay >= 0 && markDay <= view.lastDay && marks.every(clear)) marks.push({ day: markDay, entry, also });
    }
    marks.sort((a, b) => a.day - b.day);
    marks.forEach((mark, index) => {
      const before = marks[index - 1];
      const after = marks[index + 1];
      mark.side = mark.day < 2 ? "start"
        : after?.entry === DASH.markArrives && after.day - mark.day < 5 ? "left"
          : before && mark.day - (before.also ?? before.day) < 5 ? "right" : "mid";
    });
    const at = (row) => ((row + 0.5) / series.length) * 100;
    // Bars up to the selected day are solid. Later bars are outlined and
    // striped: they are what happens if the order is placed on that day.
    const ordered = order.length > 0;
    const next = !ordered ? say(DASH.legendNone)
      : day === 0 ? say(move ? DASH.legendTransferToday : DASH.legendOrderToday)
        : say(move ? DASH.legendTransfer : DASH.legendOrder, { day });
    const legend = [["past", say(DASH.legendBefore)], ["next", next], ["here", say(DASH.legendHere)]]
      .concat(series.some((row) => row.received.length) ? [["in", say(COPY["desk.layout"].keyIn)]] : [])
      .concat(series.some((row) => row.eaches === 0) ? [["out", say(COPY["desk.layout"].keyOut)]] : [])
      .map(([kind, text]) => `<span class="key-bar"><i class="key-${kind}" aria-hidden="true"></i>${text}</span>`).join("");
    const bar = (row) => {
      const names = ["bar", row.day > day ? "bar-next" : "bar-past"];
      if (row.day === day) names.push("is-here");
      if (row.received.length) names.push("bar-in");
      if (row.eaches === 0) names.push("is-empty");
      return `<span class="${names.join(" ")}" data-day="${row.day}"><i style="height:${Math.round((row.eaches / top) * 1000) / 10}%"></i></span>`;
    };
    const unitTitle = data.unit.charAt(0).toUpperCase() + data.unit.slice(1);
    const rowName = (row) => {
      if (ordered && arrivals.includes(row.day)) return say(DASH.arriveRow, { day: row.day });
      if (ordered && row.day === day) return say(move ? DASH.transferRow : DASH.orderRow, { day });
      return row.day;
    };
    const body = table
      ? `<div class="trend-table" tabindex="0" role="region" aria-label="${say(DASH.trendHeading)}"><table><thead><tr><th scope="col">${say(DASH.colDay)}</th><th scope="col">${say(DASH.colStock)}</th></tr></thead><tbody>${series.map((row) => `<tr${row.day === day ? ' class="is-order"' : ""}><td>${rowName(row)}</td><td>${count(row.eaches)}</td></tr>`).join("")}</tbody></table></div>`
      : `<div class="bars" id="trend-bars" tabindex="0" role="group" aria-label="${esc(say(DASH.trendSub, { unit: unitTitle }))}">
          <div class="trend-legend">${legend}</div>
          <div class="bars-plot">${series.map(bar).join("")}</div>
          <div class="bars-days" aria-hidden="true" data-days="${series.length}" data-marks="${marks.map((mark) => mark.day).join(" ")}"></div>
          ${marks.map(({ day: markDay, entry, side, also }) => `<span class="mark mark-${entry === DASH.markTarget ? "target" : entry === DASH.markOut || entry === DASH.markOnHand ? "out" : "order"} side-${side}" style="left:${at(markDay)}%"><i></i><b>${also === undefined ? say(DASH.dayNumber, { day: markDay }) : say(DASH.arrivesTwo, { first: markDay, last: also })}</b><small>${say(entry)}${also === undefined ? "" : ", " + say(DASH.markArrives)}</small></span>`).join("")}
          <output class="bars-tip" hidden></output>
        </div>`;
    const added = path.gapDays === 0 && path.daysAdded > 0 ? `<span>${sayCount(DASH.trendAdded, DASH.trendAddedOne, path.daysAdded)}</span>` : "";
    const [out, lasts] = outcomeWords(path);
    root.innerHTML = `
      <div class="trend-head">
        <div><h2 class="tile-title">${say(DASH.trendHeading)}</h2><p class="tile-sub">${esc(say(DASH.trendSub, { unit: unitTitle }))}</p></div>
        <span class="trend-mode">${say(view.noAction ? DASH.trendNone : DASH.choiceBest)}</span>
      </div>
      <div class="trend-figure"><p class="trend-number"><b>${path.reachDay}</b>${added}</p>
        <p class="trend-outcome"><span>${esc(out)}</span><span>${esc(lasts)}</span></p>
        <button type="button" class="text-button" id="trend-table-toggle" aria-pressed="${table}">${say(table ? DASH.trendChart : DASH.trendTable)}</button></div>
      ${body}`;
    const list = root.querySelector(".trend-table");
    // The table opens at the selected day.
    const picked = list?.querySelector(".is-order");
    if (picked) list.scrollTop = Math.max(0, picked.offsetTop - 2 * picked.offsetHeight);
    root.querySelector("#trend-table-toggle").addEventListener("click", () => {
      Dashboard.table = !Dashboard.table;
      Dashboard.renderTrend();
      root.querySelector("#trend-table-toggle").focus();
    });
    const chart = root.querySelector("#trend-bars");
    Dashboard.axisWatch?.disconnect();
    if (chart) {
      Dashboard.axisWatch = new ResizeObserver(() => Dashboard.dayNumbers(chart));
      Dashboard.axisWatch.observe(chart);
      Dashboard.dayNumbers(chart);
    }
    Dashboard.bindBars(chart, series);
  }

  // Day numbers under the bars, as many as there is room for. Days with a
  // marker carry their number in the marker.
  static dayNumbers(chart) {
    // A legend on two lines takes its room from the bars, so the card keeps its
    // height and the words stay clear of the marker on the selected day.
    const legend = chart.querySelector(".trend-legend");
    chart.style.removeProperty("--keys");
    const room = parseFloat(getComputedStyle(chart).paddingTop);
    const need = legend.offsetTop + legend.offsetHeight + 9;
    if (need > room) chart.style.setProperty("--keys", Math.ceil(need - room) + "px");
    const axis = chart.querySelector(".bars-days");
    const days = Number(axis.dataset.days);
    const slot = axis.clientWidth / days;
    if (!(slot > 0)) return;
    const digit = parseFloat(getComputedStyle(axis).fontSize) * 1.45;
    const step = [1, 2, 5, 10].find((size) => size * slot >= digit) || 10;
    const marked = axis.dataset.marks.split(" ").filter(Boolean).map(Number);
    const apart = Math.ceil(digit / slot);
    const last = days - 1;
    const shown = [];
    for (let day = 0; day <= last; day += step) {
      if (marked.every((mark) => Math.abs(mark - day) >= Math.max(1, Math.ceil(apart / 2))) && (day === last || last - day >= apart)) shown.push(day);
    }
    if (!marked.includes(last) && !shown.includes(last)) shown.push(last);
    axis.innerHTML = shown.map((day) => `<span style="left:${((day + 0.5) / days) * 100}%">${day}</span>`).join("");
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
      const box = chart.querySelector(".bars-plot").getBoundingClientRect();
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
    const { data, shown: view } = Dashboard;
    const stock = view.eaches;
    const handCases = casesForEaches(stock, data.eachesPerCase);
    const passed = data.rows.filter((row) => !row.blocked).sort((a, b) => a.arrivalDays - b.arrivalDays).slice(0, 2);
    const blocked = data.rows.filter((row) => row.blocked);
    // Nothing is ordered before the selected day, so nothing has come in yet.
    const pallets = passed.map((row) => ({ itemId: row.itemId, cases: row.casesAvailable }));
    const transferCases = view.site ? view.site.cases : 0;
    const title = say(DASH.roomTitle, {
      hand: cases(handCases),
      move: view.site ? (view.move ? say(DASH.pinPlanned, { cases: cases(transferCases) }) : cases(transferCases)) : say(DASH.roomNone),
      pass: pallets.map((row) => {
        const line = view.lines.find((item) => item.itemId === row.itemId);
        return say(line ? COPY["desk.layout"].pinPlanned : COPY["desk.layout"].pinAvailable, { item: row.itemId, n: line ? line.cases : row.cases });
      }).join("; ") || say(DASH.roomNone),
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
    if (view.site) pin(project(0, 3.9, 4.85, 0.75), "left", say(DASH.pinTransfer, { cases: view.move ? say(DASH.pinPlanned, { cases: transferCases }) : cases(transferCases) }), 'data-jump="#screen-internal"');
    const spots = [[project(1, 5.6, 2.6, 0.95), "right"], [project(1, 3.2, 4.85, 0.6), "left"]];
    pallets.forEach((row, index) => {
      const line = view.lines.find((item) => item.itemId === row.itemId);
      const text = say(line ? COPY["desk.layout"].pinPlanned : COPY["desk.layout"].pinAvailable, { item: row.itemId, n: line ? line.cases : row.cases });
      pin(spots[index][0], spots[index][1], text, `data-open-item="${esc(row.itemId)}"`);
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
    const { data, shown: view } = Dashboard;
    const { day, pic } = view;
    const target = data.scenario.targetDay;
    const input = document.querySelector("#day-range");
    input.max = String(target);
    input.value = String(day);
    const words = day === 0 ? say(DASH.dialToday) : say(DASH.dialDay, { day });
    const entry = !view.deliveries.length ? DASH.dialStock
      : view.move ? (day ? DASH.dialTransfer : DASH.dialTransferToday) : day ? DASH.dialOrder : DASH.dialOrderToday;
    const stockText = say(entry, { n: count(stock), unit: data.unit, day, arrives: arrivalWords(pic) });
    const picked = !view.noAction ? pickText(pic)
      : pic.noAction.outFrom ? say(DASH.pickNoStock, { day: pic.noAction.outFrom }) : say(DASH.pickLasts, { day: pic.noAction.reachDay });
    const waiting = Dashboard.waitText(view);
    input.setAttribute("aria-valuetext", [words + ". " + stockText.replace(/\.$/, "") + ".", picked, ...outcomeWords(view.path), ...(day > 0 && waiting ? [waiting] : [])].join(" "));
    document.querySelector("#day-wait").textContent = waiting;
    document.querySelector("#day-pick").textContent = picked;
    document.querySelector("#day-label").textContent = words;
    document.querySelector("#day-stock").textContent = stockText;
    for (const button of document.querySelectorAll("[data-choice]")) {
      button.setAttribute("aria-pressed", String(button.dataset.choice === Dashboard.choice));
    }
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

  // The bar can move many times in one frame. The page is drawn once.
  static setDay(day) {
    Dashboard.day = Math.min(Dashboard.data.scenario.targetDay, Math.max(0, day));
    if (!Dashboard.frame) Dashboard.frame = requestAnimationFrame(Dashboard.draw);
  }

  // ---------- Alerts and search ----------

  /**
   * No action on a Critical day: the affected cards turn red and the button
   * asks now. The pulse runs again for each new day or choice (CSS ends it
   * after five seconds). The announcement is made once, when the state starts.
   */
  static renderAlert() {
    const view = Dashboard.shown;
    const { critical, pic, day } = view;
    const key = critical ? Dashboard.itemKey + ":" + day : "";
    const cards = document.querySelectorAll("#supply, #dash-small, #dash-trend");
    if (key !== Dashboard.alertKey) {
      for (const card of cards) {
        card.classList.remove("is-alert");
        // Reading a size restarts the animation.
        void card.offsetWidth;
      }
      const live = document.querySelector("#alert-live");
      if (!key) live.textContent = "";
      else if (!Dashboard.alertKey) live.textContent = say(pic.noAction.outFrom ? DASH.alertAnnounce : DASH.alertAnnounceLasts, { day: pic.noAction.outFrom });
      Dashboard.alertKey = key;
    }
    for (const card of cards) card.classList.toggle("is-alert", critical);
    document.querySelector("#room-pins .pin")?.classList.toggle("is-alert", critical);
    const button = document.querySelector("#dash-ask");
    button.classList.toggle("is-urgent", critical);
    button.querySelector(".cta-words").textContent = say(critical ? DASH.askNow : DASH.askSuppliers);
  }

  static setChoice(choice) {
    if (choice === Dashboard.choice) return;
    Dashboard.choice = choice;
    Dashboard.draw();
  }

  static alerts() {
    const { scenario, spec } = Dashboard.data;
    const view = Dashboard.shown;
    const { day, pic } = view;
    const bars = COPY["desk.bars"];
    const list = [];
    if (view.status !== "ok") {
      const value = sayCount(bars.daysLeftValue, bars.daysLeftValueOne, view.daysLeft);
      list.push({ title: say(DASH.alertDays, { status: view.statusText, value }), body: say(bars.valueVsTarget, { value, day: scenario.targetDay }).replace(value + ". ", ""), to: "#screen-shortage" });
    }
    const target = scenario.targetDay;
    const early = target - day - view.daysLeft;
    if (day < target && early > 0) {
      list.push(view.outAfter === null ? {
        title: sayCount(DASH.alertRestock, DASH.alertRestockOne, early),
        body: say(DASH.alertRestockBody, { left: day + view.daysLeft, day: target }),
        to: "#screen-shortage",
      } : {
        title: say(DASH.alertOut, { day: target }),
        body: say(DASH.alertOutBody, { left: view.outAfter }),
        to: "#screen-shortage",
      });
    }
    if (view.noAction) {
      const { outFrom } = pic.noAction;
      if (view.critical) list.unshift({ title: say(DASH.alertNow), body: outFrom ? say(DASH.noStockFrom, { day: outFrom }) : "", to: "#screen-plan" });
    } else if (day === 0 && pic.message) {
      list.push({
        title: sayCount(DASH.alertShort, DASH.alertShortOne, pic.shortDays),
        body: say(DASH.alertShortBody, { reach: pic.reachDay, day: target }),
        to: "#screen-plan",
      });
    } else if (day > 0 && pic.noHelp && !pic.noAnswers) {
      list.push({ title: say(DASH.alertNoHelp, { day }), body: say(DASH.alertNoHelpBody), to: "#screen-plan" });
    } else if (day > 0 && view.deliveries.length && view.plan.outDays > 0) {
      list.push({
        title: sayCount(DASH.alertOrderShort, DASH.alertOrderShortOne, view.plan.outDays, { day }),
        body: dayRuns(view.plan.out) + ".",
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
    root.addEventListener("desk-fit", () => Dashboard.sizeLabels());
    addEventListener("resize", () => requestAnimationFrame(Dashboard.sizeLabels));
    const fold = document.querySelector("#assume-toggle");
    fold.textContent = say(DASH.assumeShow);
    fold.addEventListener("click", () => {
      const open = fold.getAttribute("aria-expanded") !== "true";
      fold.setAttribute("aria-expanded", String(open));
    });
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
    for (const button of root.querySelectorAll("[data-choice]")) {
      button.addEventListener("click", () => Dashboard.setChoice(button.dataset.choice));
    }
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
