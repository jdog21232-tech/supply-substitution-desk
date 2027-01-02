// Page tests in a real browser. They serve the four assembled sites on free
// ports (never the local demo ports 8081 to 8084), open the desk and a
// supplier page in headless Chrome, and use the pages the way a visitor does.
//
// The tests skip when Chrome is not installed. No AI key is used: the
// assistant's consent step is started the same way the site runtime starts
// it, by calling the engine's consent hook, and the quotes go through the
// real browser-to-browser bridge to the sample supplier sites.

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test, { after, before } from "node:test";
import { findChrome, launchBrowser } from "./support/browser.mjs";
import { startSites } from "./support/sites.mjs";
import { BUILD } from "./support/dist.mjs";

const skip = findChrome() ? false : "Chrome is not installed";

const GLOVE_REQUEST =
  "Exam glove: nitrile, no latex, non-sterile, single use, size M, powder-free, medical exam grade. Specs only, no quantity.";
const DEFAULT_SUMMARY =
  "Hold A-101 x 5 cases at Supplier A and C-101 x 3 cases at Supplier C. This covers through day 15. Total cost $1,030.00.";
const NO_PLAN =
  "No plan reaches the target. Items that passed the spec check cannot cover the gap.";

const SERVE = fileURLToPath(new URL("../vendor/agentify-website/scripts/serve_site.mjs", import.meta.url));
let sites = null;
let browser = null;

before(async () => {
  if (skip) return;
  sites = await startSites();
  browser = await launchBrowser();
  if (!browser) {
    // Chrome is there but did not start, for example in a locked-down
    // container. Each test then reports itself as skipped with this reason.
    sites.stop();
    sites = null;
  }
});

const NOT_STARTED = "Chrome is installed but did not start";

after(async () => {
  if (browser) await browser.close();
  if (sites) sites.stop();
});

const openAll = "document.querySelectorAll('details.group').forEach((group) => { group.removeAttribute('name'); group.open = true; })";
// Most tests read the sections, so they open all of them first.
async function openDesk({ folded = false } = {}) {
  const page = await browser.newPage(sites.desk);
  await page.waitFor(
    "document.querySelector('#plan-headline') && document.querySelector('[data-supplier-card]')"
      + " && window.__nsweb && window.__nsweb.engine && typeof window.__nsweb.engine.onConsent === 'function'",
  );
  if (!folded) await page.evaluate(openAll);
  return page;
}

const dialogOpen = "document.querySelector('#consent-dialog').open";
const dialogText = "document.querySelector('#consent-dialog').innerText";
const planText = "document.querySelector('#screen-plan').innerText";
const headline = "document.querySelector('#plan-headline').textContent";
const barText = "document.querySelector('#screen-plan .tl + .sr-only').textContent";
const planRows = "[...document.querySelectorAll('#screen-plan [data-plan-line]')].map((row) => row.dataset.planLine + ' ' + row.dataset.cases)";

// Start the assistant's consent step for one supplier, as the runtime does.
async function startAssistantConsent(page, supplierIndex, requestText) {
  const origin = sites.suppliers[supplierIndex].replace(/\/$/, "");
  await page.evaluate(
    "window.__consentAnswer = null;"
      + "window.__nsweb.engine.onConsent(" + JSON.stringify({ peerOrigin: origin, peerLabel: origin, requestText }) + ")"
      + ".then((answer) => { window.__consentAnswer = answer; }); true",
  );
  await page.waitFor(dialogOpen + " && document.querySelector('#consent-dialog .ns-consent-actions button')");
}

async function waitForCard(page, letter) {
  await page.waitFor(
    "(() => { const title = document.querySelector('#consent-dialog .ns-consent-title');"
      + " return title && title.textContent.includes('Supplier " + letter + "')"
      + " && document.querySelector('#consent-dialog .ns-consent-actions button'); })()",
  );
}

// Click through the three no-key consent cards with the given answers.
async function askSuppliers(page, answers) {
  await page.evaluate("document.querySelector('#ask-suppliers-button').click()");
  for (const [index, letter] of ["A", "B", "C"].entries()) {
    await waitForCard(page, letter);
    assert.equal(await page.evaluate(dialogOpen), true);
    const answer = answers[index];
    if (answer === "escape") await page.press("Escape");
    else await page.evaluate("document.querySelector('#consent-dialog button[data-d=" + answer + "]').click()");
  }
  await page.waitFor("document.querySelector('#consent-dialog [data-consent-done]')");
}

async function pickScenario(page, id) {
  await page.evaluate(
    "(() => { const picker = document.querySelector('#scenario-picker'); picker.value = " + JSON.stringify(id) + ";"
      + " picker.dispatchEvent(new Event('change', { bubbles: true })); })()",
  );
  await page.waitFor("document.querySelector('#scenario-picker').value === " + JSON.stringify(id));
}

test("bug 1: in assistant mode the consent dialog closes after Allow and after Skip", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await openDesk();
  try {
    await startAssistantConsent(page, 0, GLOVE_REQUEST);
    assert.match(await page.evaluate(dialogText), /Supplier A/);
    assert.equal(await page.evaluate("document.querySelector('#consent-dialog').matches(':modal')"), true);
    await page.evaluate("document.querySelector('#consent-dialog button[data-d=allow]').click()");
    await page.waitFor("window.__consentAnswer !== null");
    assert.equal(await page.evaluate("window.__consentAnswer"), "allow");
    // The modal is closed, so the page and the chat behind it work again.
    assert.equal(await page.evaluate(dialogOpen), false);
    assert.equal(await page.evaluate("document.querySelector('#consent-dialog').matches(':modal')"), false);

    await startAssistantConsent(page, 1, GLOVE_REQUEST);
    assert.match(await page.evaluate(dialogText), /Supplier B/);
    await page.evaluate("document.querySelector('#consent-dialog button[data-d=decline]').click()");
    await page.waitFor("window.__consentAnswer !== null");
    assert.equal(await page.evaluate("window.__consentAnswer"), "decline");
    assert.equal(await page.evaluate(dialogOpen), false);

    // Two requests back to back: the first card's late close event must not
    // answer the second card.
    await startAssistantConsent(page, 0, GLOVE_REQUEST);
    await page.evaluate(
      "window.__second = null;"
        + "document.querySelector('#consent-dialog button[data-d=decline]').click();"
        + "window.__nsweb.engine.onConsent(" + JSON.stringify({ peerOrigin: sites.suppliers[1].replace(/\/$/, ""), requestText: GLOVE_REQUEST }) + ")"
        + ".then((answer) => { window.__second = answer; }); true",
    );
    await waitForCard(page, "B");
    await page.evaluate("new Promise((resolve) => setTimeout(resolve, 150))");
    assert.equal(await page.evaluate("window.__second"), null);
    assert.equal(await page.evaluate(dialogOpen), true);
    await page.evaluate("document.querySelector('#consent-dialog button[data-d=allow]').click()");
    await page.waitFor("window.__second !== null");
    assert.equal(await page.evaluate("window.__second"), "allow");
    assert.equal(await page.evaluate(dialogOpen), false);

    // A request that does not match the approved words is held back. Its
    // single button also closes the dialog.
    await startAssistantConsent(page, 2, GLOVE_REQUEST + " Send 40 cases.");
    assert.equal(await page.evaluate("document.querySelectorAll('#consent-dialog .ns-consent-actions button').length"), 1);
    await page.evaluate("document.querySelector('#consent-dialog .ns-consent-actions button').click()");
    await page.waitFor("window.__consentAnswer !== null");
    assert.equal(await page.evaluate("window.__consentAnswer"), "decline");
    assert.equal(await page.evaluate(dialogOpen), false);
  } finally {
    await page.close();
  }
});

test("bug 2: Escape on an assistant consent card counts as Skip and closes the dialog", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await openDesk();
  try {
    await startAssistantConsent(page, 0, GLOVE_REQUEST);
    await page.press("Escape");
    await page.waitFor("window.__consentAnswer !== null");
    assert.equal(await page.evaluate("window.__consentAnswer"), "decline");
    assert.equal(await page.evaluate(dialogOpen), false);
  } finally {
    await page.close();
  }
});

test("bug 2: Escape in the no-key flow skips that supplier and the flow finishes", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await openDesk();
  try {
    await askSuppliers(page, ["escape", "allow", "allow"]);
    const summary = await page.evaluate(dialogText);
    assert.match(summary, /Allowed: B, C/);
    assert.match(summary, /Skipped: A/);
    await page.evaluate("document.querySelector('#consent-dialog [data-consent-done]').click()");
    assert.equal(await page.evaluate(dialogOpen), false);
    // Results and plan were drawn again. Without Supplier A only C-101
    // passes: 3 cases x 2,000 = 6,000 gloves = 6 days, 4 + 6 = day 10, and
    // 3 x $190.00 = $570.00. That is 5 days short of day 15, and the page
    // says so.
    assert.equal(await page.evaluate(headline), "Hold C-101 x 3 cases at Supplier C. This covers through day 10. Total cost $570.00.");
    await page.evaluate(openAll);
    assert.ok((await page.evaluate(planText)).includes("Short of the target by 5 days"));
    assert.equal(await page.evaluate(barText), "On hand, days 1 to 4 \u00b7 C-101, days 5 to 10 \u00b7 Not covered, days 11 to 15");
    assert.deepEqual(await page.evaluate(planRows), ["c 3"]);

    // Escape on every card: nothing is sent and the summary still appears.
    await askSuppliers(page, ["escape", "escape", "escape"]);
    const none = await page.evaluate(dialogText);
    assert.match(none, /Allowed: Not asked/);
    assert.match(none, /Skipped: A, B, C/);
    // The summary is on screen, in the open dialog.
    assert.equal(await page.evaluate(dialogOpen), true);
    // No supplier answered, so the transfer is the only way left that saves a day.
    assert.equal(await page.evaluate(headline), "Transfer on Day 0: 2 cases from Sample Central Warehouse. Lasts through day 6. No purchase cost. 9 days without stock in all: Days 7 to 15.");
    await page.evaluate("document.querySelector('#consent-dialog [data-consent-done]').click()");
    assert.equal(await page.evaluate(dialogOpen), false);
  } finally {
    await page.close();
  }
});

test("bug 14: each consent card shows the supplier's own step", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await openDesk();
  try {
    // Assistant mode, Supplier C first: it is supplier 3 of 3, not 1 of 3.
    await startAssistantConsent(page, 2, GLOVE_REQUEST);
    assert.match(await page.evaluate(dialogText), /Supplier 3 of 3/);
    await page.press("Escape");
    await page.waitFor("!" + dialogOpen);
    await startAssistantConsent(page, 1, GLOVE_REQUEST);
    assert.match(await page.evaluate(dialogText), /Supplier 2 of 3/);
    await page.press("Escape");
    await page.waitFor("!" + dialogOpen);
    // A no-key run does not change what the assistant cards show afterwards.
    await askSuppliers(page, ["decline", "decline", "decline"]);
    await page.evaluate("document.querySelector('#consent-dialog [data-consent-done]').click()");
    await startAssistantConsent(page, 0, GLOVE_REQUEST);
    assert.match(await page.evaluate(dialogText), /Supplier 1 of 3/);
    await page.press("Escape");
    await page.waitFor("!" + dialogOpen);
    // In the no-key flow the cards count 1, 2, 3.
    await page.evaluate("document.querySelector('#ask-suppliers-button').click()");
    for (const [index, letter] of ["A", "B", "C"].entries()) {
      await waitForCard(page, letter);
      assert.match(await page.evaluate(dialogText), new RegExp("Supplier " + (index + 1) + " of 3"));
      await page.evaluate("document.querySelector('#consent-dialog button[data-d=decline]').click()");
    }
    await page.waitFor("document.querySelector('#consent-dialog [data-consent-done]')");
  } finally {
    await page.close();
  }
});

test("bugs 7, 10, 13, 15: Allow three times gives the exact plan for all five scenarios over the real bridge", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await openDesk();
  try {
    // Before any supplier answers there are no hold buttons.
    assert.equal(await page.evaluate("document.querySelector('#hold-actions')"), null);
    assert.equal(await page.evaluate("document.querySelector('#hold-a-button, #hold-c-button')"), null);
    // Expected values are worked out by hand in tests/math-exact.test.mjs.
    const expected = [
      {
        id: "gloves",
        headline: DEFAULT_SUMMARY,
        cost: "Costs $358.00 more than the usual price",
        bar: "On hand, days 1 to 4 \u00b7 A-101, days 5 to 9 \u00b7 C-101, days 10 to 15",
        rows: ["a 5", "c 3"],
      },
      {
        id: "iv",
        headline: "Hold A-301 x 2 cases at Supplier A. This covers through day 15. Total cost $240.00.",
        cost: "Costs $20.00 more than the usual price",
        bar: "On hand, days 1 to 14 \u00b7 A-301, days 15 to 15",
        rows: ["a 2"],
      },
      {
        id: "saline",
        headline: NO_PLAN,
        cost: null,
        bar: "On hand, days 1 to 2 \u00b7 Not covered, days 3 to 23",
        rows: [],
      },
      {
        id: "masks",
        // The transfer does as well as A-501 x 4 at no purchase cost.
        headline: "Transfer on Day 0: 4 cases from Sample North Campus storeroom. Lasts through day 16. No purchase cost.",
        cost: null,
        bar: "On hand, days 1 to 8 \u00b7 Transfer, days 9 to 15",
        rows: [],
      },
      {
        id: "wound",
        headline: "Hold A-601 x 6 cases at Supplier A and C-601 x 4 cases at Supplier C. This covers through day 13. Total cost $820.00.",
        cost: "Costs $70.00 more than the usual price",
        bar: "On hand, days 1 to 3 \u00b7 A-601, days 4 to 9 \u00b7 C-601, days 10 to 13",
        rows: ["a 6", "c 4"],
      },
    ];
    for (const scenario of expected) {
      await pickScenario(page, scenario.id);
      await askSuppliers(page, ["allow", "allow", "allow"]);
      const summary = await page.evaluate(dialogText);
      assert.match(summary, /Allowed: A, B, C/, scenario.id);
      await page.evaluate("document.querySelector('#consent-dialog [data-consent-done]').click()");
      assert.equal(await page.evaluate(dialogOpen), false, scenario.id);
      // All three suppliers answered through the bridge. A refused schema or
      // refused arguments would leave a supplier without an answer.
      assert.equal(
        await page.evaluate("['a', 'b', 'c'].every((id) => Boolean(window.__deskStore ? window.__deskStore.raw.get(id) : true))"),
        true,
      );
      assert.equal(await page.evaluate(headline), scenario.headline, scenario.id);
      assert.equal(
        await page.evaluate("document.querySelector('#plan-cost-line') ? document.querySelector('#plan-cost-line').textContent : null"),
        scenario.cost,
        scenario.id,
      );
      assert.equal(await page.evaluate(barText), scenario.bar, scenario.id);
      // One timeline row for each order, and nothing that looks like a hold.
      assert.deepEqual(await page.evaluate(planRows), scenario.rows, scenario.id);
      assert.equal(await page.evaluate("document.querySelector('#screen-plan [id^=hold-]')"), null, scenario.id);
      const text = await page.evaluate(planText);
      assert.equal(text.includes("$0.00 more"), false, scenario.id);
      assert.equal(text.includes("1 cases"), false, scenario.id);
    }
  } finally {
    await page.close();
  }
});

test("bug 3: Reset keeps the chosen scenario whole", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await openDesk();
  try {
    await pickScenario(page, "saline");
    const before = await page.evaluate(
      "JSON.stringify({ heading: document.querySelector('#block-heading').textContent,"
        + " block: document.querySelector('#screen-block').innerText,"
        + " onHand: document.querySelector('#on-hand').value, daily: document.querySelector('#daily-use').value,"
        + " restock: document.querySelector('#restock-day').value, plan: document.querySelector('#plan-headline').textContent })",
    );
    assert.match(before, /A-401/);
    // Saline sample numbers: 2,000 on hand, 1,000 a day, restock day 20.
    assert.deepEqual(
      await page.evaluate("['#on-hand', '#daily-use', '#restock-day', '#safety-margin'].map((id) => document.querySelector(id).value)"),
      ["2000", "1000", "20", "3"],
    );
    // Start the walkthrough, which shows the Reset button. Change a number,
    // then Reset: the saline sample comes back, not gloves.
    await page.evaluate("document.querySelector('#walkthrough-button').click()");
    assert.equal(await page.evaluate("document.querySelector('#walkthrough-bar').hidden"), false);
    await page.evaluate(
      "(() => { const input = document.querySelector('#on-hand'); input.value = '9000';"
        + " input.dispatchEvent(new Event('change', { bubbles: true })); })()",
    );
    await page.evaluate("document.querySelector('#walkthrough-reset').click()");
    const afterReset = await page.evaluate(
      "JSON.stringify({ heading: document.querySelector('#block-heading').textContent,"
        + " block: document.querySelector('#screen-block').innerText,"
        + " onHand: document.querySelector('#on-hand').value, daily: document.querySelector('#daily-use').value,"
        + " restock: document.querySelector('#restock-day').value, plan: document.querySelector('#plan-headline').textContent })",
    );
    assert.equal(afterReset, before);
    assert.equal(await page.evaluate("document.querySelector('#scenario-picker').value"), "saline");
    assert.equal(await page.evaluate("document.querySelector('#screen-block').innerText.includes('A-101')"), false);
    // Gloves size L also survives Reset.
    await pickScenario(page, "gloves");
    await page.evaluate("document.querySelector('#size-l').click()");
    const headingL = await page.evaluate("document.querySelector('#block-heading').textContent");
    await page.evaluate("document.querySelector('#walkthrough-reset').click()");
    assert.equal(await page.evaluate("document.querySelector('#block-heading').textContent"), headingL);
    // Size L sample numbers: 2,000 on hand, 500 a day, restock day 10.
    assert.deepEqual(
      await page.evaluate("['#on-hand', '#daily-use', '#restock-day'].map((id) => document.querySelector(id).value)"),
      ["2000", "500", "10"],
    );
  } finally {
    await page.close();
  }
});

test("bug 4: Enter or Space on a button inside a supplier card does not open the card", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await openDesk();
  try {
    assert.equal(await page.evaluate("document.querySelectorAll('[data-supplier-card][role=button]').length"), 0);
    assert.equal(
      await page.evaluate("document.querySelector('[data-supplier-card]').getAttribute('aria-label')"),
      "View supplier detail: Sample Supplier A A-101",
    );
    const supplierOpen = "document.querySelector('#supplier-dialog').open";
    // Focus the Ask button inside the first card and press Enter, then Space.
    await page.evaluate("document.querySelector('[data-supplier-card] button[data-ask-supplier]').focus()");
    await page.press("Enter");
    assert.equal(await page.evaluate(supplierOpen), false);
    // The button did its own job: it put a question in the chat box.
    assert.notEqual(await page.evaluate("(document.querySelector('#ns-input') || {}).value || ''"), "");
    // Asking opened the assistant section and closed this one.
    await page.evaluate(openAll);
    await page.evaluate("document.querySelector('[data-supplier-card] button[data-ask-supplier]').focus()");
    await page.press("Space");
    assert.equal(await page.evaluate(supplierOpen), false);
    await page.evaluate(openAll);
    // On the card itself, Enter opens the detail. Space does too.
    await page.evaluate("document.querySelector('[data-supplier-card]').focus()");
    await page.press("Enter");
    assert.equal(await page.evaluate(supplierOpen), true);
    await page.evaluate("document.querySelector('#supplier-dialog').close()");
    await page.evaluate("document.querySelector('[data-supplier-card]').focus()");
    await page.press("Space");
    assert.equal(await page.evaluate(supplierOpen), true);
  } finally {
    await page.close();
  }
});

test("bug 5: editing the shortage numbers updates every screen that shows them", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await openDesk();
  try {
    assert.match(await page.evaluate("document.querySelector('#screen-block').innerText"), /4 days left\nCritical/);
    await page.evaluate(
      "(() => { const input = document.querySelector('#on-hand'); input.value = '12000';"
        + " input.dispatchEvent(new Event('change', { bubbles: true })); })()",
    );
    // 12,000 / 1,000 = 12 days. 12 / 15 = 0.80, so the status is OK.
    const block = await page.evaluate("document.querySelector('#screen-block').innerText");
    assert.match(block, /12 days left\nOK/);
    assert.equal(block.includes("4 days left\nCritical"), false);
    // The order rows are the 12,000 plan: A-101 x 3, on contract, $276.00.
    assert.match(await page.evaluate("document.querySelector('#screen-block [data-order=A-101]').textContent"), /Supplier A A-101\s*3 cases, \$276\.00/);
    assert.match(await page.evaluate("document.querySelector('#screen-shortage').innerText"), /12 days left/);
    // The in-house screen no longer marks a transfer source that is not needed
    // the old way: it is drawn from the same numbers as the plan screen.
    const internal = await page.evaluate("document.querySelector('#screen-internal').innerText");
    const planStep = await page.evaluate("document.querySelector('#plan-pick').textContent");
    assert.ok(planStep.length > 0);
    assert.equal(internal.includes("covers through day 6"), false);
    // Before quotes the timeline shows the best plan alone. The transfer is
    // not picked here, so it is not counted.
    assert.equal(await page.evaluate(barText), "On hand, days 1 to 12 \u00b7 A-101, days 13 to 15");
  } finally {
    await page.close();
  }
});

test("bug 11: the supplier page shows the spec table with status words and Why buttons", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await browser.newPage(sites.suppliers[0]);
  try {
    await page.waitFor("document.querySelector('.table-wrap table tbody tr')");
    assert.deepEqual(
      await page.evaluate("[...document.querySelectorAll('.table-wrap thead th')].map((th) => th.textContent + '|' + th.scope)"),
      [
        "Item|col", "Size|col", "Material|col", "Latex|col", "Sterility|col", "Single use|col", "Grade|col", "Powder|col",
        "Color|col", "Eaches per box|col", "Boxes per case|col", "Cases available|col", "Price per case|col",
        "Cost per each|col", "Arrives|col",
      ],
    );
    // Supplier A lists 7 sample items, one row and one card each.
    assert.equal(await page.evaluate("document.querySelectorAll('.table-wrap tbody tr').length"), 7);
    assert.equal(await page.evaluate("document.querySelectorAll('.supplier-card-grid .item-card').length"), 7);
    const first = await page.evaluate("[...document.querySelector('.table-wrap tbody tr').cells].map((cell) => cell.innerText.trim())");
    assert.deepEqual(first.slice(0, 11), ["A-101", "M", "nitrile", "not made with latex", "non-sterile", "yes", "medical exam grade", "powder-free", "blue", "100", "10"]);
    // 5 of the page's largest count 12: 5 / 12 = 0.4167, under 0.70: Low.
    assert.match(first[11], /5 cases left\s+Low\s+Why\?/);
    assert.deepEqual(first.slice(12), ["$92.00", "$0.0920", "day 2"]);
    assert.equal(await page.evaluate("document.querySelector('.table-wrap [role=img]').getAttribute('aria-label')"), "5 cases left. Low");
    // The Why button opens the Why dialog.
    await page.evaluate("document.querySelector('.table-wrap button[data-why]').click()");
    assert.equal(await page.evaluate("document.querySelector('#why-dialog').open"), true);
    // The wide table scrolls inside its own box, not the page.
    assert.equal(await page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), true);
  } finally {
    await page.close();
  }
});

// ---------- Dashboard ----------

const dash = (selector) => "document.querySelector('" + selector + "').innerText.replace(/\\s+/g, ' ').trim()";

test("dashboard: the first screen shows the exact glove figures and follows the day dial", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await openDesk();
  try {
    // 4,000 on hand, 1,000 a day, target 15. The plan reaches day 15.
    assert.equal(await page.evaluate(dash("#dash-stats")), "Critical On hand 4,000 gloves OK Plan reach Day 15 of 15 target met");
    // $1,030.00 - 8 x $84.00 = $358.00 over. 2 of 4 listed items passed.
    assert.equal(await page.evaluate(dash("#dash-small")), "Plan cost $1,030.00 Order today: $358.00 over usual Fits spec 2 of 4");
    // 4 / 15 = 27%, and 7 of 27 segments.
    assert.equal(await page.evaluate("document.querySelector('.gauge-number').textContent"), "27%");
    assert.equal(await page.evaluate("document.querySelectorAll('.gauge-on').length"), 7);
    // One or two sample items for each status. Days left: gloves 4, saline 2,
    // wound 3 (critical, two shown), masks 8 of 15 (low), IV kits 14 of 15 (OK).
    const watch = "[...document.querySelectorAll('.watch-group')].map((group) => group.innerText.replace(/\\s+/g, ' ').trim())";
    assert.deepEqual(await page.evaluate(watch), ["Critical 3 Exam gloves, size M 4d Saline flush syringes 2d", "Low 1 Surgical masks 8d", "OK 1 IV start kits 14d"]);
    const pins = "[...document.querySelectorAll('#room-pins .pin')].map((pin) => pin.textContent)";
    assert.deepEqual(await page.evaluate(pins), ["On hand, 4 cases", "Transfer, 2 cases", "A-101, 5 planned", "C-101, 3 planned", "2 blocked"]);
    assert.equal(await page.evaluate("document.querySelectorAll('#room-art .sc-hand-t').length"), 4);
    assert.equal(await page.evaluate(dash("#day-stock")), "4,000 gloves in stock. Order today, arrives Days 2 and 3.");
    assert.equal(await page.evaluate(dash("#day-pick")), "Best plan: supplier order. The transfer alone runs out on Day 7.");
    // Two days on, before that day's order: 2,000 gloves, nothing received.
    for (let day = 0; day < 2; day += 1) await page.evaluate("document.querySelector('#day-later').click()");
    await page.waitFor("document.querySelector('#day-label').textContent === 'After day 2'");
    assert.equal(await page.evaluate(dash("#day-stock")), "2,000 gloves in stock. Order Day 2, arrives Days 4 and 5.");
    assert.equal(await page.evaluate("document.querySelectorAll('#room-art .sc-hand-t').length"), 2);
    assert.deepEqual(await page.evaluate(pins), ["On hand, 2 cases", "Transfer, 2 cases", "A-101, 4 planned", "C-101, 3 planned", "2 blocked"]);
    await page.evaluate("document.querySelector('#day-today').click()");
    await page.waitFor("document.querySelector('#day-label').textContent === 'Today'");
    assert.equal(await page.evaluate(dash("#day-label")), "Today");
    // The trend card, with the best plan and then with no action.
    const trend = "[document.querySelector('.trend-number').innerText.replace(/\\s+/g, ' '), [...document.querySelectorAll('.mark')].map((mark) => mark.innerText.replace(/\\s+/g, ' ')).join(', ')]";
    const choose = (choice) => page.evaluate("document.querySelector('[data-choice=" + choice + "]').click()");
    assert.deepEqual(await page.evaluate(trend), ["15 +11 days", "Days 0 and 2 order, arrives, Day 15 target"]);
    await choose("none");
    assert.deepEqual(await page.evaluate(trend), ["4", "Day 4 runs out, Day 15 target"]);
    // Nothing is ordered: the cost, the cards and the room say so.
    assert.equal(await page.evaluate(dash("#dash-small")), "Plan cost $0.00 No stock from Day 5 Fits spec 2 of 4");
    assert.deepEqual(await page.evaluate("[...document.querySelectorAll('.request-day')].map((node) => node.textContent)"), ["No order", "No order"]);
    assert.deepEqual(await page.evaluate(pins), ["On hand, 4 cases", "Transfer, 2 cases", "A-101, 5 available", "C-101, 3 available", "2 blocked"]);
    await choose("best");
    await page.evaluate("document.querySelector('#trend-table-toggle').click()");
    assert.deepEqual(
      await page.evaluate("[...document.querySelectorAll('.trend-table tbody tr')].map((row) => row.cells[1].textContent)"),
      // Nothing arrives that was not ordered, and the axis runs to day 18.
      ["4,000", "3,000", "2,000", "6,000", "11,000", "10,000", "9,000", "8,000", "7,000", "6,000", "5,000", "4,000", "3,000",
        "2,000", "1,000", "0", "0", "0", "0"],
    );
  } finally {
    await page.close();
  }
});

test("dashboard: the day bar drives every tile that follows the day, and saves nothing", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await openDesk({ folded: true });
  const read = () => page.evaluate(`(() => {
    const text = (selector) => [...document.querySelectorAll(selector)].map((node) => node.textContent.replace(/\\s+/g, ' ').trim());
    return {
      onHand: text('#dash-stats .stat:nth-child(1) .state, #dash-stats .stat:nth-child(1) .tile-number'),
      reach: text('#dash-stats .stat:nth-child(2) .state, #dash-stats .stat:nth-child(2) .tile-number'),
      gauge: text('.gauge-number, .gauge-days'),
      trend: text('.trend-number b, .trend-outcome span'),
      bars: [...document.querySelectorAll('.bars-plot .bar')].map((bar) => bar.className + ' ' + bar.querySelector('i').style.height),
      list: text('.watch .key, .watch-item'),
      arrivals: text('.request-day'),
      alerts: text('#alerts-list b'),
      room: text('#room-pins .pin'),
      cost: text('#dash-small .small-line'),
      wait: text('#day-wait'),
      below: text('#sections .group-hint, #sections .group-flags, #screen-plan, #screen-results, #screen-block, #shortage-line'),
    };
  })()`);
  const saved = () => page.evaluate("import('./screens.js?v=" + BUILD + "').then(({ DeskScreens }) => JSON.stringify([DeskScreens.session.scenario, DeskScreens.session.request]))");
  const slide = async (day) => {
    await page.evaluate(`(() => { const bar = document.querySelector('#day-range'); bar.focus(); bar.value = '${day}'; bar.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await page.waitFor(`document.querySelector('#day-label').textContent === '${day ? "After day " + day : "Today"}'`);
  };
  try {
    const scenario = await saved();
    const today = await read();
    await slide(8);
    const eighth = await read();
    for (const tile of ["onHand", "reach", "gauge", "trend", "bars", "list", "arrivals", "alerts", "room", "cost", "wait", "below"]) {
      assert.notDeepEqual(eighth[tile], today[tile], tile);
    }
    assert.deepEqual(eighth.onHand, ["Critical", "0gloves"]);
    // The day 8 plan: 4 cases of A-101, usable after day 11, last through day 15.
    assert.deepEqual(eighth.reach, ["Critical", "Day 15of 15"]);
    assert.deepEqual(eighth.gauge, ["0%", "0 of 7 days to Day 15"]);
    assert.deepEqual(eighth.trend, ["15", "7 days with no stock: Days 5 to 11.", "Lasts through Day 15."]);
    assert.deepEqual(eighth.arrivals, ["Day 10", "Day 11"]);
    // $368.00 is $662.00 less than the $1,030.00 of ordering today.
    assert.deepEqual(eighth.cost, ["$368.00Order Day 8: $32.00 over usual", "2 of 4"]);
    assert.deepEqual(eighth.wait, ["Waiting to Day 8: 7 more days without stock, $662.00 less to buy for fewer days."]);
    assert.deepEqual(eighth.alerts.slice(0, 3), ["Critical: 0 days left", "Out of stock before the Day 15 target", "Order on Day 8 leaves 7 days with no stock"]);
    assert.equal(eighth.room[0], "On hand, 0 cases");
    assert.equal(await page.evaluate("document.activeElement.id"), "day-range");
    assert.match(await page.evaluate("document.activeElement.getAttribute('aria-valuetext')"), /^After day 8\. 0 gloves in stock\. Order Day 8, arrives Day 10\. Best plan: supplier order\..*7 days with no stock/);
    await slide(0);
    assert.deepEqual(await read(), today);
    assert.equal(await saved(), scenario);
  } finally {
    await page.close();
  }
});

test("sections follow the day, keep the reader's place, and real actions happen today", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await openDesk();
  const slide = async (day) => {
    await page.evaluate(`(() => { const bar = document.querySelector('#day-range'); bar.value = '${day}'; bar.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await page.waitFor(`document.querySelector('#day-label').textContent === '${day ? "After day " + day : "Today"}'`);
  };
  const sections = "['#screen-block', '#screen-shortage', '#screen-internal', '#screen-plan', '#screen-results'].map((id) => document.querySelector(id).textContent.replace(/\\s+/g, ' ').trim())";
  try {
    const today = await page.evaluate(sections);
    // A typed number that is not yet saved, and an open fold, both stay.
    await page.evaluate("document.querySelector('#on-hand').value = '3500'; document.querySelector('#screen-plan').closest('details').open = true; true");
    await slide(8);
    assert.equal(await page.evaluate("document.querySelector('#on-hand').value"), "3500");
    assert.equal(await page.evaluate("document.querySelector('#group-plan').open"), true);
    assert.equal(await page.evaluate(headline), "Sample plan, order on Day 8: day 15, $368.00. 7 days without stock in all: Days 5 to 11.");
    assert.match(await page.evaluate(planText), /\$368\.00/);
    assert.match(await page.evaluate("document.querySelector('#shortage-line').textContent"), /^After day 8: 0 days left\./);
    assert.match(await page.evaluate("document.querySelector('#screen-internal').textContent"), /Back to today/);
    // The first press only goes back to today.
    await page.evaluate("document.querySelector('[data-transfer]').click()");
    assert.equal(await page.evaluate("document.querySelector('#day-label').textContent"), "Today");
    assert.equal(await page.evaluate("document.querySelector('#transfer-dialog').open"), false);
    assert.deepEqual(await page.evaluate(sections), today);
    await slide(8);
    await page.evaluate("document.querySelector('#dash-ask').click()");
    await page.waitFor(dialogOpen);
    assert.equal(await page.evaluate("document.querySelector('#day-label').textContent"), "Today");
  } finally {
    await page.close();
  }
});

test("dashboard: the button asks suppliers, and alerts, search and item detail work", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await openDesk();
  try {
    assert.deepEqual(
      await page.evaluate("[...document.querySelectorAll('#alerts-list b')].map((row) => row.textContent)"),
      // Target day 15 - 4 days on hand = 11 days.
      ["Critical: 4 days left", "Stock runs out 11 days before the target", "2 items blocked by the spec check", "5 discontinued items still in use"],
    );
    // The card's button opens that item's supplier detail.
    await page.evaluate("document.querySelector('#dash-requests [data-open-item=\"C-101\"]').click()");
    assert.equal(await page.evaluate("document.querySelector('#supplier-dialog').open"), true);
    assert.match(await page.evaluate("document.querySelector('#supplier-dialog').innerText"), /C-101[\s\S]*3 cases available[\s\S]*\$190\.00\/case/);
    await page.evaluate("document.querySelector('[data-supplier-close]').click()");
    // Skip A, allow B and C through the dashboard button.
    await page.evaluate("document.querySelector('#dash-ask').click()");
    for (const [letter, answer] of [["A", "decline"], ["B", "allow"], ["C", "allow"]]) {
      await waitForCard(page, letter);
      await page.evaluate("document.querySelector('#consent-dialog button[data-d=" + answer + "]').click()");
    }
    await page.waitFor("document.querySelector('#consent-dialog [data-consent-done]')");
    await page.evaluate("document.querySelector('#consent-dialog [data-consent-done]').click()");
    // C-101 alone: 4 + 6 = day 10, 5 short, 3 x $190.00 = $570.00, which is
    // $318.00 over 3 x $84.00 = $252.00.
    assert.match(await page.evaluate(dash("#dash-stats")), /Low Plan reach Day 10 of 15 5 days short$/);
    assert.match(await page.evaluate(dash("#dash-small")), /\$570\.00 Order today: \$318\.00 over usual/);
    const states = await page.evaluate("[...document.querySelectorAll('.request-state')].map((row) => row.textContent)");
    assert.equal(states[0], "Skipped");
    assert.match(states[1], /^Quoted \d+:\d\d [AP]M CT$/);
    assert.match(await page.evaluate("document.querySelector('#alerts-list').textContent"), /The plan is 5 days short of the target/);
    // Search finds another scenario's item, switches to it and opens it.
    await page.evaluate("document.querySelector('#search-button').click()");
    await page.evaluate("(() => { const input = document.querySelector('#search-input'); input.value = 'mask A-501'; input.dispatchEvent(new Event('input')); })()");
    assert.equal(await page.evaluate("document.querySelectorAll('#search-results [data-found]').length"), 1);
    await page.evaluate("document.querySelector('#search-results [data-found]').click()");
    assert.equal(await page.evaluate("document.querySelector('#scenario-picker').value"), "masks");
    assert.equal(await page.evaluate("document.querySelector('#supplier-dialog').open"), true);
    assert.match(await page.evaluate(dash("#dash-stats")), /^Low On hand 4,000 masks OK Plan reach Day 16 of 15 target met$/);
  } finally {
    await page.close();
  }
});

test("four groups hold all ten sections, and each opens from a real click anywhere on its tile", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await openDesk({ folded: true });
  const send = (method, params) => page.connection.send(method, params, page.sessionId);
  try {
    await send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 940, deviceScaleFactor: 1, mobile: false });
    const open = "[...document.querySelectorAll('details.group[open]')].map((group) => group.id)";
    const ids = ["group-item", "group-plan", "group-changes", "group-assistant"];
    assert.deepEqual(await page.evaluate("[...document.querySelectorAll('#sections > details.group')].map((group) => group.id)"), ids);
    assert.equal(await page.evaluate("document.querySelectorAll('details.group .screen').length"), 10);
    assert.deepEqual(await page.evaluate(open), []);
    assert.ok(await page.evaluate("document.querySelector('#sections').offsetHeight") < 90);
    // Share of the tile's width and height to click: title, top edge, bottom right.
    for (const [across, down] of [[0.1, 0.3], [0.5, 0.05], [0.95, 0.95]]) {
      for (const id of ids) {
        // Opening a group scrolls it into view. Aim only once the page is still.
        const spot = await page.evaluate(`(async () => { document.querySelectorAll("details.group").forEach((g) => { g.open = false; });
          const g = document.querySelector("#${id}"); let last = null, still = 0, r;
          for (let i = 0; i < 100 && still < 4; i += 1) {
            g.scrollIntoView({ block: "center", behavior: "instant" }); await new Promise((done) => setTimeout(done, 20));
            r = g.getBoundingClientRect(); still = r.y === last ? still + 1 : 0; last = r.y;
          }
          const x = r.x + r.width * ${across}, y = r.y + r.height * ${down};
          return { x, y, hit: document.elementFromPoint(x, y)?.closest("summary")?.parentElement.id }; })()`);
        assert.equal(spot.hit, id);
        delete spot.hit;
        for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...spot, button: "left", clickCount: 1 });
        await page.waitFor(`document.querySelector("#${id}").open && document.querySelector("#${id} .screen").getBoundingClientRect().height > 50`);
        assert.deepEqual(await page.evaluate(open), [id]);
      }
    }
    // Links open the group they point into and close the other one.
    await page.evaluate("document.querySelector('.nav-pills a[href=\"#screen-plan\"]').click()");
    await page.waitFor("document.querySelector('#group-plan').open && !document.querySelector('#group-assistant').open");
    // The keyboard closes it again.
    await page.evaluate("document.querySelector('#group-plan > summary').focus()");
    await page.press("Enter");
    assert.deepEqual(await page.evaluate(open), []);
  } finally {
    await page.close();
  }
});

test("every visible latex and critical is painted red, on both kinds of page", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  for (const url of [sites.desk, sites.suppliers[1]]) {
    const page = url === sites.desk ? await openDesk() : await browser.newPage(url);
    try {
      await page.waitFor("window.CSS.highlights.get('red-word') && window.CSS.highlights.get('red-word').size > 3");
      await page.evaluate("new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))");
      const [painted, wanted] = await page.evaluate(`(() => {
        const painted = CSS.highlights.get("red-word").size + CSS.highlights.get("red-word-on-dark").size;
        const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let wanted = 0;
        while (walk.nextNode()) {
          if (walk.currentNode.parentElement.closest("script, style, select, .state-critical")) continue;
          wanted += (walk.currentNode.data.match(/\\b(latex|critical)\\b/gi) || []).length;
        }
        return [painted, wanted];
      })()`);
      assert.equal(painted, wanted);
      assert.ok(wanted > 3);
    } finally {
      await page.close();
    }
  }
});

test("the whole dashboard fits in a full-size window", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await openDesk({ folded: true });
  try {
    for (const [width, height] of [[1920, 940], [1920, 860], [1728, 900], [1440, 800], [1440, 770]]) {
      await page.connection.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }, page.sessionId);
      // The dashboard, the four closed tiles and the page end: nothing to scroll.
      await page.waitFor(`innerHeight === ${height} && document.documentElement.scrollHeight <= innerHeight`);
      assert.equal(await page.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
    }
  } finally {
    await page.close();
  }
});

test("supplier pages list contract items first and filter the cards", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await browser.newPage(sites.suppliers[2]);
  try {
    await page.waitFor("document.querySelector('.store-filter')");
    const shown = "[...document.querySelectorAll('.item-card:not([hidden]) .item-code')].map((code) => code.textContent)";
    // C-601 is the one contract item at Supplier C.
    assert.equal((await page.evaluate(shown))[0], "C-601");
    await page.evaluate("document.querySelector('[data-filter=contract]').click()");
    assert.deepEqual(await page.evaluate(shown), ["C-601"]);
    assert.equal(await page.evaluate("document.querySelector('.store-filter [role=status]').textContent"), "1 item shown");
  } finally {
    await page.close();
  }
});

test("each group says what needs attention and its next step works", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await openDesk({ folded: true });
  try {
    const levels = (id) => page.evaluate(`[...document.querySelectorAll('#group-${id} summary .flag')].map((flag) => flag.dataset.level + ': ' + flag.textContent)`);
    assert.deepEqual(await levels("item"), ["critical: 4 days left", "low: 2 blocked"]);
    assert.deepEqual(await levels("plan"), ["low: Plan on hold"]);
    assert.deepEqual(await levels("changes"), ["critical: 1 not replaced", "low: 4 to update"]);
    // Every section title has its short underline, on the tiles and inside.
    assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('.group-title, .group-body > .screen > h2:not(.sr-only), .gauge-head h2, .watch > h2, .trend-head h2')]
      .filter((title) => { const line = getComputedStyle(title, '::after'); return !(parseFloat(line.width) >= 30) || !(parseFloat(line.height) >= 1.5) || line.backgroundColor === 'rgba(0, 0, 0, 0)'; }).map((title) => title.textContent)`), []);
    // A sample item in the status list switches the whole desk to it.
    await page.evaluate("document.querySelector('[data-watch=masks]').click()");
    assert.equal(await page.evaluate("document.querySelector('#item-number').textContent"), "H-501");
    await page.evaluate("document.querySelector('[data-watch=gloves]').click()");
    await page.evaluate("document.querySelector('#group-assistant').open = true; document.querySelector('#group-assistant .group-go').click()");
    await page.waitFor("document.querySelector('#agent-app .ns-settings')?.open");
    await page.evaluate("document.querySelector('#group-item').open = true; document.querySelector('#group-item .group-go').click()");
    await page.waitFor("document.querySelector('#consent-dialog')?.open");
  } finally {
    await page.close();
  }
});

test("phone: stock bar first, whole item codes, numbers in line, nothing cut off", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const phone = (page) => page.connection.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: false }, page.sessionId);
  const supplier = await browser.newPage(sites.suppliers[0]);
  try {
    await phone(supplier);
    await supplier.waitFor("innerWidth === 390 && document.querySelector('.table-wrap tbody tr') && document.querySelector('#agent-app .ns-settings')");
    assert.equal(await supplier.evaluate("document.querySelector('#agent-app .ns-settings').open"), false);
    assert.deepEqual(await supplier.evaluate(`[...document.querySelectorAll('.table-wrap > table > tbody > tr')].filter((row) => {
      const box = row.getBoundingClientRect(), bar = row.querySelector('.timeline-bar').getBoundingClientRect();
      const specs = [...row.children].filter((td, i) => i !== 0 && i !== 11 && td.textContent);
      return bar.left < 0 || bar.right > innerWidth || specs.some((td) => td.getBoundingClientRect().top < bar.bottom || td.scrollWidth > td.clientWidth + 1)
        || row.children[0].getBoundingClientRect().height > 30 || box.right > innerWidth;
    }).map((row) => row.children[0].textContent)`), []);
    assert.equal(await supplier.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
  } finally {
    await supplier.close();
  }
  const desk = await openDesk({ folded: true });
  try {
    await phone(desk);
    await desk.evaluate("document.querySelector('#group-changes').open = true");
    await desk.waitFor("innerWidth === 390 && document.querySelector('.change-table tbody tr')");
    assert.equal(await desk.evaluate(`[...document.querySelectorAll('.change-table tbody tr')].every((row) => {
      const bottoms = [3, 4, 5].map((i) => { const range = document.createRange(); range.selectNodeContents(row.children[i]); return Math.round(range.getBoundingClientRect().bottom); });
      return new Set(bottoms).size === 1;
    })`), true);
    await desk.evaluate("document.querySelector('#group-assistant').open = true");
    await desk.waitFor("document.querySelector('#agent-app .ns-aname')");
    assert.equal(await desk.evaluate("[...document.querySelectorAll('#agent-app .ns-aname')].every((name) => name.scrollWidth <= name.clientWidth + 1)"), true);
  } finally {
    await desk.close();
  }
});

test("before anyone is asked, the Plan section shows the same sample plan as its tile, and which way was picked", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await openDesk({ folded: true });
  try {
    const both = "[document.querySelector('#group-plan .group-hint').textContent, document.querySelector('#plan-headline').textContent]";
    assert.deepEqual(await page.evaluate(both), Array(2).fill("Sample plan: day 15, $1,030.00."));
    assert.equal(await page.evaluate("document.querySelector('#plan-pick').textContent"), "Best plan: supplier order. The transfer alone runs out on Day 7.");
    assert.match(await page.evaluate("document.querySelector('#recommendation').textContent"), /Sample plan: day 15, \$1,030\.00[^]*A-101 x 5 cases, C-101 x 3 cases/);
    await askSuppliers(page, ["escape", "escape", "escape"]);
    assert.equal(await page.evaluate(headline), "Transfer on Day 0: 2 cases from Sample Central Warehouse. Lasts through day 6. No purchase cost. 9 days without stock in all: Days 7 to 15.");
    assert.match(await page.evaluate("document.querySelector('#plan-pick').textContent"), /^Best plan: /);
  } finally {
    await page.close();
  }
});

test("no table scrolls sideways and no price splits, before and after answers", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const problems = `(() => {
    const found = [...document.querySelectorAll(".table-wrap")].filter((wrap) => wrap.scrollWidth > wrap.clientWidth + 1).map((wrap) => "table in " + wrap.parentElement.id);
    if (document.documentElement.scrollWidth > innerWidth) found.push("page");
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node = walk.currentNode;
      if (node.parentElement.closest("script, style, option")) continue;
      for (const price of node.data.matchAll(/\\$[\\d,]+\\.\\d+/g)) {
        const range = document.createRange(); range.setStart(node, price.index); range.setEnd(node, price.index + price[0].length);
        if (new Set([...range.getClientRects()].filter((box) => box.width > 1).map((box) => Math.round(box.top))).size > 1) found.push(price[0]);
      }
    }
    return found; })()`;
  const sizes = async (page) => {
    for (const width of [1920, 1440, 1245, 1100, 900, 390, 360]) {
      await page.connection.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false }, page.sessionId);
      await page.waitFor(`innerWidth === ${width}`);
      await page.evaluate("new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))");
      assert.deepEqual([width, await page.evaluate(problems)], [width, []]);
    }
  };
  const supplier = await browser.newPage(sites.suppliers[0]);
  try {
    await supplier.waitFor("document.querySelectorAll('.table-wrap tbody tr').length > 3");
    await sizes(supplier);
  } finally {
    await supplier.close();
  }
  const desk = await openDesk();
  try {
    await sizes(desk);
    await askSuppliers(desk, ["allow", "allow", "allow"]);
    await desk.evaluate("document.querySelector('#consent-dialog [data-consent-done]').click()");
    await desk.evaluate(openAll);
    await sizes(desk);
  } finally {
    await desk.close();
  }
});

// ---------- The day bar, used the way a visitor uses it ----------

const ITEMS = ["gloves", "iv", "saline", "masks", "wound"];
const settle = (page) => page.evaluate("new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))");
const setViewport = (page, width, height) => page.connection.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }, page.sessionId);

async function toDay(page, day) {
  await page.evaluate(`(() => { const bar = document.querySelector('#day-range'); bar.value = '${day}'; bar.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await settle(page);
}

const shownDay = (page) => page.evaluate(`(() => {
  const text = (selector) => [...document.querySelectorAll(selector)].map((node) => node.textContent.replace(/\\s+/g, ' ').trim()).join(' | ');
  return {
    onHand: text('#dash-stats .stat:nth-child(1) .tile-number b'),
    storeroom: text('#room-pins .pin:first-child') + ' ' + document.querySelectorAll('#room-art .sc-hand-t').length,
    gauge: text('.gauge-number, .gauge-days'),
    arrivals: text('.request-day'),
    items: text('.watch .key, .watch-item'),
    caption: text('#day-label, #day-stock'),
    bars: [...document.querySelectorAll('.bars-plot .bar')].map((bar) => bar.className + ' ' + bar.querySelector('i').style.height).join(','),
    lowest: Math.min(...[...document.querySelectorAll('.bars-plot .bar i')].map((bar) => bar.getBoundingClientRect().height)),
    tallest: Math.max(...[...document.querySelectorAll('.bars-plot .bar i')].map((bar) => bar.getBoundingClientRect().height)),
    selected: text('.bar.is-here') + document.querySelector('.bar.is-here').dataset.day,
  };
})()`);

// Drag the day bar's knob with the mouse from where it is to a day.
async function drag(page, day) {
  const box = await page.evaluate("(() => { const bar = document.querySelector('#day-range'); bar.scrollIntoView({ block: 'center' }); const r = bar.getBoundingClientRect(); return { left: r.left, width: r.width, y: r.top + r.height / 2, max: Number(bar.max), value: Number(bar.value) }; })()");
  const x = (value) => box.left + 8 + (value / box.max) * (box.width - 16);
  const mouse = (type, at) => page.connection.send("Input.dispatchMouseEvent", { type, x: at, y: box.y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 }, page.sessionId);
  await mouse("mousePressed", x(box.value));
  for (let step = 1; step <= 6; step += 1) await mouse("mouseMoved", x(box.value + ((day - box.value) * step) / 6));
  await mouse("mouseReleased", x(day));
  await settle(page);
}

async function keys(page, day) {
  const press = async (key, code) => {
    for (const type of ["rawKeyDown", "keyUp"]) await page.connection.send("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode: code }, page.sessionId);
  };
  await page.evaluate("document.querySelector('#day-range').focus()");
  await press("Home", 36);
  for (let step = 0; step < day; step += 1) await press("ArrowRight", 39);
  await settle(page);
}

for (const [name, move] of [["mouse drag", drag], ["keyboard", keys]]) {
  test(`IV start kits: ${name} to Day 6 and Day 11 changes every figure and the bars`, { skip }, async (t) => {
    if (!browser) return t.skip(NOT_STARTED);
    const page = await openDesk({ folded: true });
    try {
      await setViewport(page, 1440, 900);
      await pickScenario(page, "iv");
      await settle(page);
      const today = await shownDay(page);
      assert.equal(today.onHand, "14,000");
      const seen = [today];
      for (const [day, stock] of [[6, "8,000"], [11, "3,000"]]) {
        await move(page, day);
        const now = await shownDay(page);
        assert.equal(now.onHand, stock);
        assert.equal(now.selected, String(day));
        for (const part of ["onHand", "storeroom", "gauge", "arrivals", "items", "caption", "bars"]) {
          assert.notEqual(now[part], seen.at(-1)[part], `${part} on day ${day}`);
        }
        assert.ok(now.lowest >= 3 && now.tallest >= 40, `bar heights ${now.lowest} to ${now.tallest}`);
        seen.push(now);
      }
      await move(page, 0);
      assert.deepEqual(await shownDay(page), today);
    } finally {
      await page.close();
    }
  });
}

test("every item on every day: the badge, its reason, Why? and the fit", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await openDesk({ folded: true });
  try {
    for (const [width, height] of [[1920, 940], [1920, 860], [1728, 900], [1440, 900], [1440, 780], [1440, 755]]) {
      await setViewport(page, width, height);
      for (const id of ITEMS) {
        await pickScenario(page, id);
        // No resize after the pick: the page has to size itself for the item.
        await page.waitFor("document.documentElement.scrollHeight <= innerHeight", 5000);
        const target = await page.evaluate("Number(document.querySelector('#day-range').max)");
        for (let day = 0; day <= target; day += 1) {
          await toDay(page, day);
          const shown = await page.evaluate(`(() => {
            const tile = document.querySelector('#dash-stats .stat:nth-child(2)');
            const planned = !document.querySelector('#dash-small .small-line').textContent.includes('no order helps');
            const reach = Number(tile.querySelector('.tile-number b').textContent.replace(/\\D/g, ''));
            // The empty days are the ones the sentence under the chart title lists.
            const said = document.querySelector('.trend-outcome span').textContent.split(': ')[1] || '';
            const runs = [...said.matchAll(/(?:Days? )?(\\d+)(?: to (\\d+))?/g)].map((run) => [Number(run[1]), Number(run[2] || run[1])]);
            const empty = runs.flatMap(([first, last]) => Array.from({ length: last - first + 1 }, (_, i) => first + i));
            const ahead = empty.filter((d) => d > ${day} && (!planned || d <= reach)).length;
            return { ahead, reach, state: tile.querySelector('.state').textContent, why: tile.querySelector('.tile-why').textContent,
              button: document.querySelectorAll('.gauge-head button.bar-why:not(:disabled)').length,
              over: document.documentElement.scrollHeight - innerHeight };
          })()`);
          const where = `${width}x${height} ${id} day ${day}`;
          const state = shown.ahead > 0 ? "Critical" : shown.reach >= target ? "OK" : "Low";
          assert.equal(shown.state, state, where);
          const why = shown.ahead > 0 ? `${shown.ahead} empty day${shown.ahead === 1 ? "" : "s"} ahead`
            : state === "OK" ? "target met" : `${target - shown.reach} day${target - shown.reach === 1 ? "" : "s"} short`;
          assert.equal(shown.why, why, where);
          assert.equal(shown.button, 1, where);
          assert.equal(shown.over <= 0, true, where);
        }
        await toDay(page, 0);
      }
    }
    await pickScenario(page, "iv");
    await toDay(page, 11);
    await page.evaluate("document.querySelector('.gauge-head button.bar-why').click()");
    assert.match(await page.evaluate("document.querySelector('#why-dialog').innerText"), /After day 11: 3,000 kits on hand, 3 days of use\. 4 days remain to Day 15\./);
  } finally {
    await page.close();
  }
});

// ---------- One version of every file ----------

const staleShown = "(() => { const box = document.querySelector('#stale'); return Boolean(box && !box.hidden && box.getClientRects().length); })()";
const STALE = "This page is out of date. Reload it. Reload";

test("normal files: no out of date message, and each file loads under one address", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await openDesk({ folded: true });
  try {
    await page.waitFor("window.__nsweb.engine.actions");
    await pickScenario(page, "iv");
    assert.equal(await page.evaluate(staleShown), false);
    assert.equal(await page.evaluate("document.querySelector('#build-label').textContent"), "Version " + BUILD.slice(0, 6));
    const loaded = await page.evaluate("performance.getEntriesByType('resource').map((entry) => entry.name)");
    const files = loaded.map((name) => new URL(name)).filter((url) => url.origin === new URL(sites.desk).origin && /\.(m?js|css|json)$/.test(url.pathname));
    assert.ok(files.length > 30);
    assert.deepEqual(files.filter((url) => url.search !== "?v=" + BUILD).map((url) => url.href), []);
    assert.equal(new Set(files.map((url) => url.pathname)).size, new Set(files.map((url) => url.href)).size);
  } finally {
    await page.close();
  }
});

// Serve a changed copy of the desk, as a browser holding old files would see it.
async function changedDesk(changes) {
  const folder = await mkdtemp(path.join(os.tmpdir(), "desk-stale-"));
  await cp(fileURLToPath(new URL("../dist/desk/", import.meta.url)), folder, { recursive: true });
  for (const [file, change] of Object.entries(changes)) {
    const full = path.join(folder, file);
    const before = await readFile(full, "utf8");
    const after = change(before);
    assert.notEqual(after, before, file);
    await writeFile(full, after);
  }
  const server = spawn(process.execPath, [SERVE, folder, "--port", "0"], { stdio: ["ignore", "pipe", "ignore"] });
  const url = await new Promise((resolve) => {
    let text = "";
    server.stdout.on("data", (chunk) => {
      text += chunk;
      const found = text.match(/http:\/\/127\.0\.0\.1:\d+\/?/);
      if (found) resolve(found[0].replace(/\/?$/, "/"));
    });
  });
  return {
    url,
    stop: async () => {
      server.kill("SIGTERM");
      await rm(folder, { recursive: true, force: true });
    },
  };
}

const oldFile = (text) => text.replace(/^;\(globalThis\.deskBuilds.*\n/, "");
const otherVersion = (text) => text.replaceAll(BUILD, "000000000000");

for (const [name, changes] of [
  ["old dashboard.js and copy.mjs with the new page", { "dashboard.js": oldFile, "shared/copy.mjs": oldFile }],
  ["one script from another build", { "dashboard.js": otherVersion }],
  ["new files with an older page", { "index.html": (html) => html.replace(/<meta name="desk-build"[^>]*>/, "").replace(/<div class="stale"[\s\S]*<\/script>\s*<\/body>/, "</body>") }],
]) {
  test(`out of date: ${name} shows the message and a reload`, { skip }, async (t) => {
    if (!browser) return t.skip(NOT_STARTED);
    const site = await changedDesk(changes);
    let page = null;
    try {
      page = await browser.newPage(site.url);
      await page.waitFor(staleShown);
      assert.equal(await page.evaluate("document.querySelector('#stale').innerText.replace(/\\s+/g, ' ').trim()"), STALE);
      await page.evaluate("document.querySelector('#stale button').click()");
      await page.waitFor("location.search.startsWith('?fresh=')");
    } finally {
      await page?.close();
      await site.stop();
    }
  });
}

// ---------- The Plan and Item sections against the dashboard ----------

// What the dashboard and the two sections say about the plan, read as shown.
const agreement = `(() => {
  const text = (selector) => document.querySelector(selector)?.textContent.replace(/\\s+/g, ' ').trim() ?? '';
  const rows = (selector, id, n) => [...document.querySelectorAll(selector)].map((row) => row.dataset[id] + ' ' + (n ? row.dataset.cases : ''));
  return {
    cost: text('#dash-small .small-line b'),
    planCost: text('#screen-plan .price-cell strong'),
    itemCost: text('#screen-block .kpi:nth-child(2) .kpi-value'),
    reach: text('#dash-stats .stat:nth-child(2) .tile-number b').replace(/\\D/g, ''),
    cover: text('#cover-line'),
    covered: text('#screen-block .kpi:nth-child(3) .kpi-value'),
    lasts: text('#screen-block .kpi:nth-child(3) .kpi-note').replace(/\\D/g, ''),
    empty: (document.querySelector('.trend-outcome span')?.textContent.split(': ')[1] || ''),
    planRows: [...document.querySelectorAll('#screen-plan [data-plan-line]')].map((row) => row.dataset.cases),
    itemRows: [...document.querySelectorAll('#screen-block [data-order]')].map((row) => row.dataset.order),
    evalRows: [...document.querySelectorAll('#screen-results .eval')].filter((row) => row.querySelector('.is-picked')).map((row) => row.dataset.eval),
    pins: [...document.querySelectorAll('#room-pins .pin')].map((pin) => pin.textContent).filter((pin) => pin.endsWith('planned') && !pin.startsWith('Transfer')).map((pin) => pin.split(',')[0]),
    target: Number(document.querySelector('#day-range').max),
  };
})()`;

function checkAgreement(shown, where) {
  const money = shown.cost.startsWith("$");
  assert.equal(shown.planCost, money ? shown.cost : "$0.00", where);
  // With no order that helps, the tile shows $0.00 and the item card says so in words.
  if (/^No (plan|order)$/.test(shown.itemCost)) assert.equal(shown.cost, "$0.00", where);
  else assert.equal(shown.itemCost, money ? shown.cost : shown.itemCost.startsWith("$") ? "a price" : shown.itemCost, where);
  assert.ok(shown.cover.startsWith(`Coverage through Day ${shown.reach},`), where + ": " + shown.cover);
  assert.equal(shown.lasts, shown.reach, where);
  const runs = [...shown.empty.matchAll(/(\d+)(?: to (\d+))?/g)].map((run) => [Number(run[1]), Number(run[2] || run[1])]);
  if (runs.length) assert.ok(shown.cover.includes("No stock: " + shown.empty.replace(/\.$/, "")), where + ": " + shown.cover + " / " + shown.empty);
  else assert.equal(shown.cover.includes("No stock"), false, where);
  const within = runs.reduce((sum, [first, last]) => sum + Math.max(0, Math.min(last, shown.target) - first + 1), 0);
  assert.equal(shown.covered, `${shown.target - within} of ${shown.target} days`, where);
  assert.equal(shown.planRows.length, shown.itemRows.length, where);
  assert.deepEqual([...shown.evalRows].sort(), [...shown.itemRows].sort(), where);
  for (const pin of shown.pins) assert.ok(shown.itemRows.includes(pin), where + ": " + pin);
}

test("the Plan and Item sections agree with the dashboard on every item and day, before and after answers", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await openDesk({ folded: true });
  try {
    for (const answers of [null, ["allow", "allow", "allow"], ["allow", "escape", "escape"], ["escape", "escape", "escape"]]) {
      for (const id of ITEMS) {
        await pickScenario(page, id);
        if (answers) {
          await askSuppliers(page, answers);
          await page.evaluate("document.querySelector('#consent-dialog [data-consent-done]').click()");
        }
        const target = await page.evaluate("Number(document.querySelector('#day-range').max)");
        for (let day = 0; day <= target; day += answers ? 4 : 1) {
          await toDay(page, day);
          checkAgreement(await page.evaluate(agreement), `${answers} ${id} day ${day}`);
        }
        await toDay(page, 0);
      }
    }
  } finally {
    await page.close();
  }
});

test("a part number in the shortage form keeps the last good value and says why", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await openDesk();
  const type = (id, value) => page.evaluate(`(() => { const box = document.querySelector('#${id}'); box.value = '${value}'; box.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  const state = (id) => page.evaluate(`[document.querySelector('#${id}').value, document.querySelector('#${id}-error').hidden, document.querySelector('#${id}-error').textContent, document.querySelector('#shortage-line b').textContent]`);
  try {
    await type("on-hand", "2.5");
    assert.deepEqual(await state("on-hand"), ["2.5", false, "Use a whole number, such as 12.", "4 days left."]);
    await type("daily-use", "0");
    assert.deepEqual(await state("daily-use"), ["0", false, "Daily use must be more than 0", "4 days left."]);
    // A good value elsewhere is taken, and the bad boxes keep their message.
    await type("restock-day", "9");
    assert.equal(await page.evaluate("document.querySelector('#screen-shortage').textContent.includes('Target day 12.')"), true);
    assert.equal(await page.evaluate("document.querySelector('#on-hand-error').hidden"), false);
    await type("on-hand", "5000");
    await type("daily-use", "1000");
    assert.deepEqual(await state("on-hand"), ["5000", true, "Use a whole number, such as 12.", "5 days left."]);
  } finally {
    await page.close();
  }
});

test("Export schedule makes a sample CSV for the selected day in the browser", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await openDesk();
  try {
    // Keep the file the button would save instead of writing it to disk.
    await page.evaluate("HTMLAnchorElement.prototype.click = function () { window.__name = this.download; fetch(this.href).then((r) => r.text()).then((text) => { window.__csv = text; }); }; true");
    await toDay(page, 5);
    await page.evaluate("document.querySelector('#export-schedule').click()");
    await page.waitFor("window.__csv");
    assert.equal(await page.evaluate("window.__name"), "supply-schedule-sample-H-101-day-5.csv");
    const csv = await page.evaluate("window.__csv");
    assert.match(csv, /^"Sample data\. No patient data\./);
    assert.match(csv, /"Selected day","After day 5"/);
    assert.match(csv, /"Supplier A","A-101","5","5000","92\.00","460\.00","5","7"/);
  } finally {
    await page.close();
  }
});

test("No action on a critical day: red cards, a short pulse, one announcement, nothing moves", { skip }, async (t) => {
  if (!browser) return t.skip(NOT_STARTED);
  const page = await openDesk({ folded: true });
  const send = (method, params) => page.connection.send(method, params, page.sessionId);
  const boxes = "['#supply', '#dash-small', '#dash-trend', '#dash-ask', '.dial', '.room'].map((id) => { const r = document.querySelector(id).getBoundingClientRect(); return [id, Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)].join(' '); })";
  const state = `(() => ({
    red: [...document.querySelectorAll('.is-alert:not(.pin)')].map((card) => card.id),
    pulse: [...new Set([...document.querySelectorAll('.is-alert:not(.pin)')].map((card) => { const s = getComputedStyle(card); return [s.animationName, s.animationDuration, s.animationIterationCount].join(' '); }))],
    button: document.querySelector('#dash-ask .cta-words').textContent,
    said: document.querySelector('#alert-live').textContent,
    pressed: [...document.querySelectorAll('[data-choice]')].map((button) => button.dataset.choice + ' ' + button.getAttribute('aria-pressed')),
  }))()`;
  try {
    await setViewport(page, 1440, 900);
    await page.evaluate("new Promise((done) => setTimeout(done, 800))");
    const calm = await page.evaluate(state);
    assert.deepEqual([calm.red, calm.button, calm.said, calm.pressed], [[], "Ask suppliers", "", ["none false", "best true"]]);
    const before = await page.evaluate(boxes);
    // The keyboard works the switch.
    await page.evaluate("document.querySelector('[data-choice=none]').focus()");
    await page.press("Enter");
    const alarm = await page.evaluate(state);
    assert.deepEqual(alarm.pressed, ["none true", "best false"]);
    assert.deepEqual(alarm.red.sort(), ["dash-small", "dash-trend", "supply"]);
    // Once a second, five times, then solid.
    assert.deepEqual(alarm.pulse, ["alarm 1s 5"]);
    assert.equal(alarm.button, "Ask suppliers immediately");
    assert.equal(alarm.said, "Critical: nothing is ordered. No stock from Day 5. Ask suppliers immediately.");
    assert.deepEqual(await page.evaluate(boxes), before);
    // Reduced motion: solid red, no pulse.
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    const still = await page.evaluate(state);
    assert.deepEqual([still.red.length, still.pulse], [3, ["none 0s 1"]]);
    // The urgent button asks the suppliers, the same as before.
    await page.evaluate("document.querySelector('#dash-ask').click()");
    await page.waitFor(dialogOpen);
    await page.press("Escape");
    await page.evaluate("document.querySelector('[data-choice=best]').click()");
    assert.deepEqual((await page.evaluate(state)).red, []);
  } finally {
    await page.close();
  }
});
