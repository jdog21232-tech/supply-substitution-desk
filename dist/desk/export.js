;(globalThis.deskBuilds ??= new Map()).set("export.js", "b68ae5242c58");
// The schedule as a CSV file, made in the browser. Nothing is sent anywhere.
// AGENT CHOICE: CSV, marked as sample data, with the selected day in it.

import { COPY, SAMPLE_LINE } from "./shared/copy.mjs?v=b68ae5242c58";
import { coveredDays } from "./item-view.js?v=b68ae5242c58";
import { copyText, fill, siteName, supplierName } from "./view-util.js?v=b68ae5242c58";

const words = () => COPY["desk.layout"];

// A leading =, +, - or @ would be read as a formula by a spreadsheet.
function cell(value) {
  const text = String(value);
  const plain = /^[=+\-@]/.test(text) ? "'" + text : text;
  return '"' + plain.replaceAll('"', '""') + '"';
}

const dollars = (cents) => (cents / 100).toFixed(2);

/** :return: The file text for one day picture. */
export function scheduleCsv(pic, { name, itemNumber }) {
  const day = pic.day ? fill(copyText(words().afterDay), { day: pic.day }) : copyText(words().today);
  const rows = [
    [SAMPLE_LINE],
    [copyText(words().csvItem), name, itemNumber],
    [copyText(words().csvDay), day],
    // The file always holds the best plan, also when No action is on screen.
    [copyText(words().csvShows), copyText(words().csvBest)],
    [copyText(words().csvCoverage), fill(copyText(words().daysOf), { n: coveredDays(pic), target: pic.targetDay })],
    [],
    ["csvSupplier", "csvNumber", "csvCases", "csvEaches", "csvPrice", "csvTotal", "csvOrderDay", "csvArrivalDay"].map((key) => copyText(words()[key])),
    ...pic.lines.map((line) => [supplierName(line.supplierId), line.itemId, line.cases, line.eaches,
      dollars(line.priceCentsPerCase), dollars(line.totalCents), line.orderDay, line.arrivalDay]),
    ...(pic.move ? [[copyText(words().transferRow), siteName(pic.move), pic.move.cases, pic.move.eaches,
      dollars(0), dollars(0), pic.move.orderDay, pic.move.arrivalDay], [copyText(words().noPurchase)]] : []),
    ...(pic.lines.length || pic.move ? [] : [[copyText(pic.noHelp ? words().noPlanShort : words().noOrder)]]),
  ];
  return rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

export function downloadSchedule(pic, item) {
  const url = URL.createObjectURL(new Blob([scheduleCsv(pic, item)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `supply-schedule-sample-${item.itemNumber}-day-${pic.day}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  // Safari reads the file after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
