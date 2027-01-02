;(globalThis.deskBuilds ??= new Map()).set("shared/briefs.mjs", "73c1146038ba");
// The short line, the flags and the next step of each group under the dashboard.
// Flags use two levels, the same as the bars: "critical" is red, "low" is yellow.

/**
 * :param input: { daysLeft, status, rows, unanswered, answered, hasPlan, shortDays, emptyDays, changes }.
 * :return: { item, plan, changes, assistant }, each { flags: [{ level, key, n, to }], next, to }.
 */
export function groupBriefs({ daysLeft, status, rows, unanswered = 0, answered, hasPlan, shortDays = 0, emptyDays = 0, changes }) {
  const flag = (level, key, n, to) => ({ level, key, n, to });
  const blocked = rows.filter((row) => row.blocked).length;
  const late = rows.filter((row) => !row.blocked && (row.late ?? row.arrivalDays > daysLeft)).length;
  const open = changes.filter((row) => !row.next);
  const cleanup = changes.filter((row) => row.next && row.places > 0).length;
  return {
    item: {
      flags: [
        status !== "ok" && flag(status, "stock", daysLeft, "#screen-shortage"),
        blocked > 0 && flag("low", "blocked", blocked, "#supplier-list"),
        late > 0 && flag("low", "late", late, "#supplier-list"),
      ].filter(Boolean),
      next: answered ? "seePlan" : "ask",
      to: answered ? "#screen-plan" : "",
    },
    plan: {
      flags: [
        emptyDays > 0 && flag("critical", "empty", emptyDays, "#screen-plan"),
        hasPlan && shortDays > 0 && !emptyDays && flag("critical", "short", shortDays, "#screen-plan"),
        !answered && flag("low", "held", 1, "#screen-plan"),
        unanswered > 0 && flag("low", "unanswered", unanswered, "#screen-results"),
      ].filter(Boolean),
      next: answered ? "reviewPlan" : "ask",
      to: answered ? "#screen-plan" : "",
    },
    changes: {
      flags: [
        open.length > 0 && flag("critical", "noReplacement", open.length, "#screen-changes"),
        cleanup > 0 && flag("low", "cleanup", cleanup, "#screen-changes"),
      ].filter(Boolean),
      next: open.length ? "choose" : cleanup ? "update" : "none",
      to: open.length ? '#screen-changes tr[data-level="critical"]' : cleanup ? "#screen-changes tr[data-level]" : "",
      item: open[0]?.oldItem || "",
    },
    assistant: { flags: [], next: "settings", to: "#agent-app .ns-settings" },
  };
}
