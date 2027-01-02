;(globalThis.deskBuilds ??= new Map()).set("item-view.js", "73c1146038ba");
// The Item and suppliers section: three tiles, the supply and coverage roadmap,
// one row for each order, and the supplier allocation. Every figure comes from
// the day picture.

import { COPY } from "./shared/copy.mjs?v=73c1146038ba";
import { coveredRuns, supplyRows, timelineHtml } from "./timeline.js?v=73c1146038ba";
import { caseWords, contractChip, copyText, count, counted, daysLeftValue, escapeHtml, fill, moneyFromCents, siteName, supplierName } from "./view-util.js?v=73c1146038ba";
import { noHelpLine } from "./plan-view.js?v=73c1146038ba";

const words = () => COPY["desk.layout"];

/** Days from day 1 to the target day that have stock. */
export function coveredDays(pic) {
  const empty = pic.view.plan.out.reduce((sum, [first, last]) => sum + Math.max(0, Math.min(last, pic.targetDay) - first + 1), 0);
  return pic.targetDay - empty;
}

function roadmap(pic, scenario) {
  const { lastDay, plan } = pic.view;
  const covered = coveredRuns(plan.out, lastDay);
  const coverage = {
    name: copyText(words().coverageRow),
    note: plan.out.length ? counted(words().emptyCount, words().emptyCountOne, pic.emptyDays) : "",
    tone: "cover",
    pieces: [
      ...covered.map(([start, end]) => ({ start, end, tone: "covered", text: copyText(words().covered) })),
      ...plan.out.map(([start, end]) => ({ start, end, tone: "gap", text: copyText(words().noStock) })),
    ],
  };
  // The coverage bar marks the empty days itself.
  const rows = supplyRows(pic, scenario).filter((row) => row.tone !== "empty");
  const spoken = escapeHtml([
    ...pic.lines.map((line) => counted(words().spokenLine, words().spokenLineOne, line.cases, { supplier: supplierName(line.supplierId), day: line.arrivalDay })),
    ...(pic.move ? [counted(words().spokenLine, words().spokenLineOne, pic.move.cases, { supplier: siteName(pic.move), day: pic.move.arrivalDay })] : []),
    counted(words().dayCount, words().dayCountOne, coveredDays(pic)) + " " + fill(copyText(words().ofTarget), { target: pic.targetDay }),
  ].join(". "));
  return timelineHtml({ lastDay, target: pic.targetDay, selected: pic.day, rows: [...rows, coverage], spoken });
}

function orders(pic, scenario, unit) {
  const { move } = pic;
  if (move) {
    return `<ol class="order-list"><li class="order" data-move="${escapeHtml(move.siteId)}">
    <div><p><b>${copyText(words().transferRow)}</b> ${escapeHtml(siteName(move))}</p>
      <p>${caseWords(move.cases)}, <span>${copyText(words().noPurchase).toLowerCase()}</span></p>
      <p class="quiet">${fill(copyText(move.orderDay ? words().orderOn : words().orderToday), { day: move.orderDay })}, ${fill(copyText(words().arrivesDayLow), { day: move.arrivalDay })}</p></div>
    <button type="button" class="ghost" data-jump="#screen-internal">${copyText(words().seeSite)}</button>
  </li></ol>`;
  }
  if (!pic.lines.length) {
    const text = pic.noAnswers ? copyText(words().noAnswer)
      : pic.noHelp ? noHelpLine(pic, scenario, unit) : copyText(words().noOrderNeeded);
    return `<p class="order-none">${escapeHtml(text)}</p>`;
  }
  return `<ol class="order-list">${pic.lines.map((line) => `<li class="order" data-order="${escapeHtml(line.itemId)}">
    <div><p><b>${supplierName(line.supplierId)}</b> ${escapeHtml(line.itemId)}</p>
      <p>${counted(COPY["desk.v5"].caseCount, COPY["desk.v5"].caseCountOne, line.cases)}, <span class="price-cell">${moneyFromCents(line.totalCents)}</span></p>
      <p class="quiet">${fill(copyText(line.orderDay ? words().orderOn : words().orderToday), { day: line.orderDay })}, ${fill(copyText(words().arrivesDayLow), { day: line.arrivalDay })}</p></div>
    <button type="button" class="ghost" data-open-item="${escapeHtml(line.itemId)}" aria-label="${escapeHtml(fill(copyText(words().cardAria), { item: line.itemId }))}">${copyText(words().card)}</button>
  </li>`).join("")}</ol>`;
}

/**
 * :param view: { pic, scenario, heading, facts, usage, days, meter, suppliers,
 *   cost, unit, saved }. days is the days-left status with its Why button.
 */
export function itemHtml(view) {
  const { pic, scenario, days } = view;
  const covered = coveredDays(pic);
  return `
    <h2 id="block-heading">${view.heading}</h2>
    ${view.facts}
    <div class="kpis">
      <div class="kpi days-card" data-level="${days.status}">
        <p class="kpi-label">${copyText(words().runway)}</p>
        <div class="kpi-value"${days.status === "critical" ? ' data-tone="bad"' : ""}>${daysLeftValue(Math.floor(days.value))}</div>
        <div class="kpi-status"><b>${days.statusText}</b> ${days.why}</div>
        <p class="kpi-note">${view.usage}</p>
      </div>
      <div class="kpi">
        <p class="kpi-label">${copyText(COPY["desk.dash"].planCost)}</p>
        <p class="kpi-value price-cell">${pic.lines.length || pic.move ? moneyFromCents(view.cost.totalCents) : copyText(pic.noHelp || pic.noAnswers ? words().noPlanShort : words().noOrder)}</p>
        <p class="kpi-note">${caseWords(pic.cases)}${pic.move ? ", " + copyText(words().noPurchase).toLowerCase() : ""}</p>
      </div>
      <div class="kpi">
        <p class="kpi-label">${copyText(words().coverageRow)}</p>
        <p class="kpi-value"${covered < pic.targetDay ? ' data-tone="bad"' : ""}>${fill(copyText(words().daysOf), { n: covered, target: pic.targetDay })}</p>
        <p class="kpi-note">${fill(copyText(words().lastsThrough), { day: pic.reachDay })}</p>
      </div>
    </div>
    <div class="road-split">
      <div><h3 class="sub-head">${copyText(words().roadmapHeading)}</h3>${roadmap(pic, scenario)}</div>
      <div class="order-side"><h3 class="sub-head">${copyText(words().ordersHeading)}</h3>${orders(pic, scenario, view.unit)}
        <div class="actions">
          <button type="button" id="export-schedule" class="ghost">${copyText(words().exportButton)}</button>
          <button type="button" id="walkthrough-button" class="ghost">${copyText(COPY["desk.block"].walkthroughButton)}</button>
          <button type="button" id="ask-suppliers-button" hidden>${copyText(COPY["desk.block"].askSuppliersButton)}</button>
        </div></div>
    </div>
    <h3 id="supplier-list" class="sub-head">${copyText(words().allocation)} <span class="quiet" id="saved-example"${view.saved ? "" : " hidden"}>${copyText(COPY["desk.block"].savedExample)}</span></h3>
    <div class="supplier-card-grid">${view.suppliers}</div>`;
}
