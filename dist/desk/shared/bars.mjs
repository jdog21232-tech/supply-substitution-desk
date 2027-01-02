;(globalThis.deskBuilds ??= new Map()).set("shared/bars.mjs", "a69bef946a27");
// Bar status for coverage, days left, and supplier stock.
// Thresholds live here so every bar uses the same cuts.
//
// Days left: Critical at or under 3 days.
// Coverage or stock ratio: Critical under 40% of the target, Low under 70%, OK otherwise.
// Stock uses the largest cases-available count on that supplier page as the target,
// because the catalog has no separate stock target.

export const BAR_THRESHOLDS = Object.freeze({
  daysCritical: 3,
  coverageCritical: 0.4,
  coverageLow: 0.7,
});

export function barStatus(value, target, { daysLeft = false } = {}) {
  const amount = Number(value);
  const goal = Number(target);
  if (daysLeft && amount <= BAR_THRESHOLDS.daysCritical) return "critical";
  if (!(goal > 0) || !(amount > 0)) return "critical";
  const ratio = amount / goal;
  if (ratio < BAR_THRESHOLDS.coverageCritical) return "critical";
  if (ratio < BAR_THRESHOLDS.coverageLow) return "low";
  return "ok";
}

export function statusWord(status, words) {
  if (status === "critical") return words.critical;
  if (status === "low") return words.low;
  return words.ok;
}

export function barRule(value, target, { daysLeft = false } = {}) {
  const amount = Number(value);
  const goal = Number(target);
  if (daysLeft && amount <= BAR_THRESHOLDS.daysCritical) return "daysCritical";
  if (!(goal > 0) || !(amount > 0)) return "coverageCritical";
  const ratio = amount / goal;
  if (ratio < BAR_THRESHOLDS.coverageCritical) return "coverageCritical";
  if (ratio < BAR_THRESHOLDS.coverageLow) return "coverageLow";
  return "ok";
}

// Escape a value for HTML text or a double-quoted attribute.
// Labels and values can come from catalog data, so nothing is written raw.
function escapeAttr(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * The Why button for a Low or Critical status. OK gives no button.
 *
 * :param status: ok, low or critical.
 * :param whyLabel: Accessible name.
 * :param detail: Text the Why dialog shows.
 * :return: Button HTML, or an empty string.
 */
export function whyButton(status, whyLabel, detail) {
  if (status !== "low" && status !== "critical") return "";
  return `<button type="button" class="bar-why" data-why="1" aria-label="${escapeAttr(whyLabel)}" data-bar="${escapeAttr(detail.bar)}" data-value="${escapeAttr(detail.value)}" data-target="${escapeAttr(detail.target)}" data-rule="${escapeAttr(detail.rule)}" data-status="${status}" data-status-word="${escapeAttr(detail.statusWord || "")}" data-status-line="${escapeAttr(detail.statusLine || "")}">Why?</button>`;
}

export function meterMarkup({ label, valueText, status, statusText, ariaLabel, start = 0, end, target, whyLabel = "", detail = {} }) {
  const goal = Number(target) > 0 ? Number(target) : 1;
  const left = Math.max(0, (Number(start) / goal) * 100);
  const width = Math.max(2, ((Number(end) - Number(start)) / goal) * 100);
  return `<div class="timeline-row">
    <span>${escapeAttr(label)}</span>
    <div class="timeline-track" role="img" aria-label="${escapeAttr(ariaLabel)}">
      <div class="timeline-bar bar-${status}" style="left:${left}%;width:${Math.min(100 - left, width)}%"></div>
    </div>
    <span class="bar-meta">
      <span class="bar-value">${escapeAttr(valueText)}</span>
      <span class="bar-status bar-status-${status}">${escapeAttr(statusText)}</span>
      ${whyButton(status, whyLabel, detail)}
    </span>
  </div>`;
}

export function stockMeterMarkup({ valueText, status, statusText, ariaLabel, ratio, whyLabel = "", detail = {} }) {
  const width = Math.max(2, Math.min(100, Number(ratio) * 100));
  return `<div class="stock-meter">
    <div class="timeline-track" role="img" aria-label="${escapeAttr(ariaLabel)}">
      <div class="timeline-bar bar-${status}" style="left:0;width:${width}%"></div>
    </div>
    <span class="bar-meta">
      <span class="bar-value">${escapeAttr(valueText)}</span>
      <span class="bar-status bar-status-${status}">${escapeAttr(statusText)}</span>
      ${whyButton(status, whyLabel, detail)}
    </span>
  </div>`;
}
