import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import test from "node:test";
import { whyLines } from "../shared/why-dialog.mjs";

test("why dialog lines are the computed value, rule, bar, and next step", () => {
  assert.deepEqual(
    whyLines({
      valueText: "4 days left. Target: covered through day 15.",
      ruleText: "Covering less than 40% of the target is Critical.",
      barText: "This bar: Days left.",
      nextText: "Suggested next step: Hold A-101 x 5 cases at Supplier A and C-101 x 3 cases at Supplier C. This covers through day 15. Total cost $1,030.00.",
    }),
    [
      "4 days left. Target: covered through day 15.",
      "Covering less than 40% of the target is Critical.",
      "This bar: Days left.",
      "Suggested next step: Hold A-101 x 5 cases at Supplier A and C-101 x 3 cases at Supplier C. This covers through day 15. Total cost $1,030.00.",
    ],
  );
});

test("closed Why dialog stays hidden on the desk and the three supplier sites", async (t) => {
  const chrome = "/usr/local/bin/google-chrome";
  if (!existsSync(chrome)) {
    t.skip("Chrome is not installed");
    return;
  }
  const { chromium } = await import("/tmp/pw/node_modules/playwright-core/index.mjs");
  const browser = await chromium.launch({ executablePath: chrome });
  try {
    const pages = [
      "http://127.0.0.1:8081/",
      "http://localhost:8082/",
      "http://localhost:8083/",
      "http://localhost:8084/",
    ];
    for (const url of pages) {
      const page = await browser.newPage();
      await page.goto(url, { waitUntil: "networkidle" });
      const dialog = page.locator("#why-dialog");
      assert.equal(await dialog.evaluate((node) => node.open), false, url);
      assert.equal(await dialog.isVisible(), false, url);
      await page.close();
    }
  } finally {
    await browser.close();
  }
});

test("why dialog opens, closes with Escape and Close, and returns focus", async (t) => {
  const chrome = "/usr/local/bin/google-chrome";
  if (!existsSync(chrome)) {
    t.skip("Chrome is not installed");
    return;
  }
  const { chromium } = await import("/tmp/pw/node_modules/playwright-core/index.mjs");
  const browser = await chromium.launch({ executablePath: chrome });
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:8081/", { waitUntil: "networkidle" });
  const why = page.locator("#screen-block [data-why]").first();
  await why.click();
  const dialog = page.locator("#why-dialog");
  assert.equal(await dialog.evaluate((node) => node.open), true);
  assert.match(await dialog.innerText(), /Days left: 4 of 15 target days/);
  assert.match(await dialog.innerText(), /Critical: covering less than 40% of the target/);
  assert.match(await dialog.innerText(), /Suggested next step:/);
  assert.equal(await dialog.evaluate((node) => node.contains(document.activeElement)), true);
  await page.keyboard.press("Escape");
  assert.equal(await dialog.evaluate((node) => node.open), false);
  assert.equal(await why.evaluate((node) => node === document.activeElement), true);
  await why.click();
  await dialog.locator("[data-why-close]").click();
  assert.equal(await dialog.evaluate((node) => node.open), false);
  assert.equal(await why.evaluate((node) => node === document.activeElement), true);
  await browser.close();
});
