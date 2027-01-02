;(globalThis.deskBuilds ??= new Map()).set("timeline.js", "dc5c08babf25");
// The one drawing of a day axis with a row for each source. The Plan timeline
// and the Item and suppliers roadmap both use it. It draws what it is given and
// works out no numbers of its own.

import { COPY } from "./shared/copy.mjs?v=dc5c08babf25";
import { copyText, count, counted, escapeHtml, fill, supplierName } from "./view-util.js?v=dc5c08babf25";

const words = () => COPY["desk.layout"];

// Position on an axis of lastDay days, as percent.
const at = (days, lastDay) => Math.round((days / lastDay) * 10000) / 100;

function block(piece, lastDay) {
  const label = piece.text ? `<span>${escapeHtml(piece.text)}</span>` : "";
  const size = (piece.text || "").length > 11 ? " tl-long" : "";
  return `<span class="tl-block tl-${piece.tone}${size}" style="left:${at(piece.start - 1, lastDay)}%;width:${at(piece.end - piece.start + 1, lastDay)}%" title="${escapeHtml(piece.title || piece.text || "")}">${label}</span>`;
}

function dayWords(start, end) {
  return fill(copyText(start === end ? words().oneDay : words().dayRange), { start, end });
}

/**
 * :param lastDay: Last day on the axis.
 * :param target: Target day, drawn as a dashed line.
 * :param selected: The day on the bar. 0 is today.
 * :param rows: [{ name, note, tone, pieces: [{ start, end, tone, text, title }], mark: { day, text }, attrs }].
 * :return: HTML. The picture is hidden from screen readers when spoken is
 *   given, which then says the same in words.
 */
export function timelineHtml({ lastDay, target, selected, rows, spoken }) {
  const step = lastDay <= 16 ? 1 : lastDay <= 32 ? 2 : 5;
  const ticks = [];
  for (let day = 1; day <= lastDay; day += 1) {
    if (day % step === 0 || (step === 1)) ticks.push(`<span class="${(day / step) % 2 ? "tl-odd" : ""}" style="left:${at(day - 0.5, lastDay)}%">${day}</span>`);
  }
  const lines = `<i class="tl-target" style="left:${at(target, lastDay)}%"></i><i class="tl-now" style="left:${at(selected, lastDay)}%"></i>`;
  const body = rows.map((row) => `<div class="tl-row${row.tone ? " tl-row-" + row.tone : ""}"${row.attrs ? " " + row.attrs : ""}>
      <p class="tl-label"><b>${escapeHtml(row.name)}</b>${row.note ? `<span>${escapeHtml(row.note)}</span>` : ""}</p>
      <div class="tl-track">${row.pieces.map((piece) => block(piece, lastDay)).join("")}${row.mark ? `<i class="tl-arrive" style="left:${at(row.mark.day, lastDay)}%" title="${escapeHtml(row.mark.text)}"></i>` : ""}${lines}</div>
    </div>`).join("");
  const now = selected > 0 ? fill(copyText(words().afterDay), { day: selected }) : copyText(words().today);
  return `<div class="tl" aria-hidden="true">
      <div class="tl-row tl-head"><p class="tl-label"><span class="tl-key"><i class="tl-key-now"></i>${escapeHtml(now)}</span><span class="tl-key"><i class="tl-key-target"></i>${escapeHtml(fill(copyText(words().targetDay), { day: target }))}</span></p>
        <div class="tl-axis">${ticks.join("")}</div></div>
      ${body}
    </div>${spoken ? `<p class="sr-only">${spoken}</p>` : ""}`;
}

/**
 * The rows both drawings share, from the day picture: stock on hand, one row
 * for each order in the plan, the made-up restock when it is on the axis, and
 * the days with no stock.
 *
 * :param pic: The day picture.
 * :param scenario: Today's scenario.
 */
export function supplyRows(pic, scenario) {
  const { lastDay, plan } = pic.view;
  const pieces = (kind, label) => pic.planSpans
    .filter((span) => span.kind === kind && (label === undefined || span.label === label))
    .map((span) => ({ start: span.start, end: span.end, tone: kind, text: dayWords(span.start, span.end) }));
  const rows = [{
    name: copyText(words().onHandRow),
    note: count(scenario.onHandEaches) + " " + copyText(words().todayShort),
    pieces: pieces("onhand"),
  }];
  for (const line of pic.lines) {
    const arrives = fill(copyText(words().arrivesDay), { day: line.arrivalDay });
    rows.push({
      name: supplierName(line.supplierId),
      note: fill(copyText(words().lineNote), { item: line.itemId, n: line.cases }),
      pieces: pieces("supplier", line.itemId),
      mark: line.arrivalDay <= lastDay ? { day: line.arrivalDay, text: arrives } : null,
      attrs: `data-plan-line="${escapeHtml(line.supplierId)}" data-cases="${line.cases}"`,
    });
  }
  if (scenario.restockEaches > 0 && scenario.restockDay < lastDay) {
    rows.push({
      name: copyText(words().restockRow),
      note: fill(copyText(words().restockNote), { day: scenario.restockDay }),
      tone: "faint",
      pieces: pieces("restock"),
      mark: { day: scenario.restockDay, text: fill(copyText(words().arrivesDay), { day: scenario.restockDay }) },
    });
  }
  if (plan.out.length) {
    rows.push({
      name: copyText(words().emptyRow),
      note: counted(words().dayCount, words().dayCountOne, pic.emptyDays),
      tone: "empty",
      pieces: plan.out.map(([start, end]) => ({ start, end, tone: "gap", text: copyText(words().noStock), title: dayWords(start, end) })),
    });
  }
  return rows;
}

/** The runs of days that have stock, for the coverage bar. */
export function coveredRuns(out, lastDay) {
  const runs = [];
  let start = 1;
  for (const [first, last] of [...out, [lastDay + 1, lastDay]]) {
    if (first > start) runs.push([start, first - 1]);
    start = last + 1;
  }
  return runs;
}
