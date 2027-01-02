// The Assistant section in a real browser, with no AI key: the welcome part,
// the suggestions, the folded controls and what gives way to the messages.

import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { findChrome, launchBrowser } from "./support/browser.mjs";
import { startSites } from "./support/sites.mjs";

const skip = findChrome() ? false : "Chrome is not installed";
let sites = null;
let browser = null;

before(async () => {
  if (skip) return;
  sites = await startSites();
  browser = await launchBrowser();
  if (!browser) {
    sites.stop();
    sites = null;
  }
});

after(async () => {
  if (browser) await browser.close();
  if (sites) sites.stop();
});

async function openAssistant() {
  const page = await browser.newPage(sites.desk);
  await page.waitFor("document.querySelector('#agent-app.is-ready')");
  await page.evaluate("document.querySelector('#group-assistant').open = true");
  return page;
}

const shown = (selector) => `document.querySelector(${JSON.stringify(selector)}).checkVisibility()`;

test("with no key the welcome part shows, suggestions only fill the box, and nothing leaves the page", { skip }, async (t) => {
  if (!browser) return t.skip("Chrome is installed but did not start");
  const page = await openAssistant();
  try {
    assert.equal(await page.evaluate("document.querySelector('.ns-llmbadge').textContent"), "Key needed");
    assert.equal(await page.evaluate("document.querySelector('#chat-agents-label').textContent"), "Agents set up on this page: 4");
    assert.deepEqual(await page.evaluate("[...document.querySelectorAll('.ns-aname')].map((name) => name.textContent)"), ["Hospital Supply Desk", "Supplier A", "Supplier B", "Supplier C"]);
    assert.equal(await page.evaluate(shown("#ns-msgs")), false);
    await page.evaluate("window.__sent = []; const real = window.fetch; window.fetch = (...args) => { window.__sent.push(String(args[0])); return real(...args); }; true");
    await page.evaluate("document.querySelector('.chat-prompt').click()");
    assert.match(await page.evaluate("document.querySelector('#ns-input').value"), /size M\.$/);
    await page.evaluate("document.querySelector('#ns-send').click()");
    await page.waitFor("document.querySelector('.ns-settings').open");
    assert.equal(await page.evaluate("document.querySelector('#agent-app').classList.contains('is-chatting')"), false);
    assert.deepEqual(await page.evaluate("window.__sent"), []);
    // The suggestions follow the picked item.
    await page.evaluate("document.querySelector('[data-watch=masks]').click()");
    await page.waitFor("!document.querySelector('.chat-prompt').textContent.includes('glove')");
  } finally {
    await page.close();
  }
});

test("the welcome part gives way to messages, and new chat and developer view stay reachable", { skip }, async (t) => {
  if (!browser) return t.skip("Chrome is installed but did not start");
  const page = await openAssistant();
  try {
    assert.equal(await page.evaluate(shown("#ns-newchat")), false);
    await page.evaluate("document.querySelector('#ns-msgs').insertAdjacentHTML('beforeend', '<div class=\"ns-msg user\">Stub message</div>')");
    await page.waitFor("document.querySelector('#agent-app.is-chatting')");
    assert.equal(await page.evaluate(shown("#chat-welcome-heading")), false);
    assert.equal(await page.evaluate(shown("#ns-msgs")), true);
    await page.evaluate("document.querySelector('#chat-more').open = true");
    assert.equal(await page.evaluate(shown("#ns-devtoggle")), true);
    await page.evaluate("document.querySelector('#ns-newchat').click()");
    await page.waitFor("!document.querySelector('#agent-app.is-chatting')");
    assert.equal(await page.evaluate(shown("#chat-welcome-heading")), true);
    await page.evaluate("document.querySelector('#chat-gear').click()");
    assert.deepEqual(await page.evaluate("[document.querySelector('.ns-settings').open, document.activeElement.id]"), [true, "ns-key"]);
    await page.evaluate("document.querySelectorAll('.ns-anode')[1].focus()");
    await page.press("Enter");
    await page.waitFor("!document.querySelector('#ns-modal').hidden");
    await page.press("Escape");
    await page.waitFor("document.querySelector('#ns-modal').hidden");
  } finally {
    await page.close();
  }
});
