;(globalThis.deskBuilds ??= new Map()).set("plan-view.js", "73c1146038ba");
// The Plan section: the supply timeline, what the plan costs, and one list that
// compares the suppliers. Every figure comes from the day picture.

import { COPY, countEntry } from "./shared/copy.mjs?v=73c1146038ba";
import { gateItem } from "./shared/gate.mjs?v=73c1146038ba";
import { casesToEaches, formatCostPerEach } from "./shared/units.mjs?v=73c1146038ba";
import { supplyRows, timelineHtml } from "./timeline.js?v=73c1146038ba";
import { caseWords, contractChip, copyText, count, counted, escapeHtml, fill, icon, moneyFromCents, pickText, siteName } from "./view-util.js?v=73c1146038ba";

const words = () => COPY["desk.layout"];

// The timeline in words, up to the target day.
function spoken(pic) {
  const v5 = COPY["desk.v5"];
  const text = (span) => {
    const values = { start: span.start, end: Math.min(span.end, pic.targetDay), item: span.label };
    if (span.kind === "onhand") return fill(copyText(v5.segmentOnHand), values);
    if (span.kind === "inhouse") return fill(copyText(v5.segmentTransfer), values);
    if (span.kind === "supplier") return fill(copyText(v5.segmentSupplier), values);
    return fill(copyText(v5.segmentGap), values);
  };
  return pic.planSpans.filter((span) => span.start <= pic.targetDay).map((span) => escapeHtml(text(span))).join(" \u00b7 ");
}

/** One sentence: how far stock and the order reach, and any days without stock. */
export function coverageLine(pic, runs) {
  const reach = pic.reachDay;
  const target = pic.targetDay;
  const values = { day: reach, target };
  const head = reach === target ? fill(copyText(words().coverMet), values)
    : reach > target ? counted(words().coverPast, words().coverPastOne, reach - target, values)
      : counted(words().coverShort, words().coverShortOne, target - reach, values);
  return runs ? head + " " + fill(copyText(words().noStockOn), { days: runs }) : head;
}

/** Why nothing helps, in plain words: what can be sent against what is used. */
export function noHelpLine(pic, scenario, unit) {
  if (!pic.noHelp || pic.noAnswers) return "";
  const { canSend } = pic;
  const daily = scenario.dailyUseEaches;
  if (!canSend.items) return copyText(words().whyNonePass);
  const values = { total: count(canSend.eaches), unit, use: count(daily), day: pic.day + canSend.arrivalDays };
  return fill(copyText(canSend.eaches < daily ? words().whyTooFew : words().whyTooLate), values);
}

function tile(label, value, note = "", tone = "") {
  return `<div class="kpi"${tone ? ` data-tone="${tone}"` : ""}><p class="kpi-label">${label}</p>${value}${note ? `<p class="kpi-note">${note}</p>` : ""}</div>`;
}

function tiles(pic, cost) {
  const planCopy = COPY["desk.plan"];
  const { move } = pic;
  let against = `<p class="kpi-value is-words">${copyText(words().nothing)}</p>`;
  if (move) against = `<p class="kpi-value is-words">${copyText(words().noPurchase)}</p>`;
  else if (cost.direction !== "none") {
    const amount = moneyFromCents(Math.abs(cost.deltaCents));
    const line = cost.direction === "same" ? copyText(planCopy.costsSame)
      : fill(copyText(cost.direction === "less" ? planCopy.costsLess : planCopy.costsMore), { amount });
    const signed = cost.direction === "less" ? fill(copyText(words().amountLess), { amount }) : "+" + amount;
    against = `<p class="kpi-value" aria-hidden="true"${cost.direction === "more" ? ' data-tone="bad"' : ""}>${cost.direction === "same" ? copyText(words().same) : signed}</p><p class="sr-only" id="plan-cost-line">${line}</p>`;
  }
  const split = pic.lines.map((line) => escapeHtml(fill(copyText(countEntry(planCopy.planCases, planCopy.planCasesOne, line.cases)), { item: line.itemId, cases: line.cases })))
    .map((text, i, all) => (all.length > 1 ? `<span>${text}</span>` : text)).join(", ")
    || (move ? escapeHtml(fill(copyText(words().transferNote), { site: siteName(move), cases: caseWords(move.cases) })) : "");
  return `<div class="kpis">
    ${tile(copyText(words().totalSpend), `<div class="kpi-value"><p class="price-cell"><strong>${moneyFromCents(cost.totalCents)}</strong></p></div>`, pic.lines.length ? "" : copyText(move ? words().noPurchase : words().noOrder))}
    ${tile(copyText(words().againstUsual), against)}
    ${tile(copyText(words().volume), `<p class="kpi-value">${caseWords(pic.cases)}</p>`, split)}
  </div>`;
}

/**
 * :param view: { pic, scenario, headline, sample, critical, unit, runs, cost,
 *   savedNote, message, asked }.
 */
export function planHtml(view) {
  const { pic, scenario } = view;
  const why = noHelpLine(pic, scenario, view.unit);
  const button = pic.day > 0
    ? `<button type="button" id="plan-main" data-plan-today>${copyText(words().backToToday)}</button>`
    : `<button type="button" id="plan-main" data-ask>${copyText(view.asked ? words().askAgain : COPY["desk.briefs"].steps.ask)}</button>`;
  return `
    <h2 id="plan-heading">${copyText(COPY["desk.plan"].heading)}</h2>
    <section class="recommendation" id="recommendation"${view.critical ? ' data-level="critical"' : ""}>
      <p class="plan-headline" id="plan-headline">${escapeHtml(view.headline)}</p>
      <p class="quiet">${view.sample ? `${copyText(COPY["desk.dash"].waitingPlan)} ` : ""}${copyText(COPY["desk.dash"].deliveryRule)}</p>
      ${timelineHtml({ lastDay: pic.view.lastDay, target: pic.targetDay, selected: pic.day, rows: supplyRows(pic, scenario), spoken: spoken(pic) })}
      <p class="cover-line" id="cover-line"${pic.view.plan.out.length ? ' data-level="critical"' : ""}>${escapeHtml(coverageLine(pic, view.runs))}</p>
      ${why ? `<p class="why-line">${escapeHtml(why)}</p>` : ""}
      ${tiles(pic, view.cost)}
      <div class="plan-foot">${button}
      <p class="option-line" id="plan-pick">${escapeHtml(pickText(pic))}</p></div>
    </section>
    ${view.message ? `<p>${escapeHtml(view.message)}</p>` : ""}
    ${view.savedNote ? `<p class="quiet">${copyText(COPY["desk.walkthrough"].savedLabel)}</p>` : ""}`;
}

const STATES = { "in-time": "inTime", late: "late", blocked: "blocked", "not-asked": "notAsked" };

// One supplier item in the list.
function entry({ row, item, rank, line, covers, day, request, results, quotedAt, fields }) {
  const gate = item ? gateItem(request, item) : null;
  const state = copyText(words()[line && row.late && covers ? "lateAlone" : STATES[row.state]]);
  const facts = [
    fill(copyText(results.arrivesDay), { day: day + row.arrivalDays }),
    counted(COPY["desk.v5"].caseCount, COPY["desk.v5"].caseCountOne, row.casesAvailable),
    item ? fill(copyText(words().eachPrice), { price: formatCostPerEach(item.priceCentsPerCase, casesToEaches(1, item.eachesPerBox, item.boxesPerCase)) }) : "",
    row.daysAdded == null || row.state === "blocked" ? "" : counted(words().daysAdded, words().daysAddedOne, row.daysAdded),
    quotedAt,
  ].filter(Boolean);
  const notes = gate && gate.result === "nonclinical_differences"
    ? gate.nonclinical.map((note) => `<span class="chip chip-diff">${escapeHtml(note.text || note)}</span>`).join("")
    : row.state === "blocked" ? `<span class="chip chip-blocked">${escapeHtml(row.reason.split(", ")[0])}</span>` : "";
  const level = row.state === "blocked" ? "stop" : row.late && !line ? "low" : line ? "picked" : "";
  return `<li class="eval" data-eval="${escapeHtml(row.itemId)}"${level ? ` data-level="${level}"` : ""}>
    <p class="eval-head">${rank ? `<span class="eval-rank">${rank}</span>` : ""}<span class="eval-name"><b>${escapeHtml(row.itemId)}</b> ${escapeHtml(row.supplierName)}</span>
      ${line ? `<span class="eval-state is-picked">${icon("check")}${counted(words().inPlan, words().inPlanOne, line.cases)}</span>` : ""}
      <span class="eval-state">${row.state === "blocked" ? icon("stop") : ""}${state}</span></p>
    <div class="eval-foot">${facts.map((fact) => `<span class="eval-fact">${escapeHtml(fact)}</span>`).join("")}${contractChip(row.itemId)}${notes}${item && row.state !== "blocked" ? `<details class="notice-fold"><summary>${copyText(COPY["desk.v5"].comparedFields)}</summary>${fields(item, gate)}</details>` : ""}</div>
  </li>`;
}

/**
 * :param view: { pic, ranked, items, request, asked, statusLines, quotedAt, fields }.
 *   ranked holds item ids in rank order.
 */
export function evaluationHtml(view) {
  const results = COPY["desk.results"];
  const { pic } = view;
  const order = (row) => {
    const place = view.ranked.indexOf(row.itemId);
    if (place >= 0) return place;
    return row.state === "blocked" ? 900 : 950;
  };
  const listed = pic.suppliers
    .filter((row) => row.state !== "not-asked")
    .sort((a, b) => order(a) - order(b))
    .map((row) => entry({
      row,
      item: view.items.find((item) => item.itemId === row.itemId),
      rank: view.ranked.indexOf(row.itemId) + 1,
      line: pic.lines.find((line) => line.itemId === row.itemId),
      covers: pic.emptyAhead === 0,
      day: pic.day,
      request: view.request,
      results,
      quotedAt: view.quotedAt(row.supplierId),
      fields: view.fields,
    })).join("");
  return `
    <h2 id="results-heading">${copyText(words().evaluation)}</h2>
    ${view.asked ? "" : `<p class="quiet">${copyText(COPY["desk.dash"].waitingResults)} ${copyText(words().fromSaved)}</p>`}
    ${pic.move ? `<p class="quiet">${copyText(words().moveNoOrder)}</p>` : ""}
    ${view.statusLines}
    ${listed ? `<ol class="eval-list">${listed}</ol>` : ""}`;
}
