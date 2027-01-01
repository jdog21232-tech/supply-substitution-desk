import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";

const PLAN =
  "Hold A-101 x 5 cases at Supplier A and C-101 x 3 cases at Supplier C. This covers through day 15. Total cost $1,030.00.";

test("default glove Why dialog uses the computed plan on every screen", async (t) => {
  const chrome = "/usr/local/bin/google-chrome";
  if (!existsSync(chrome)) {
    t.skip("Chrome is not installed");
    return;
  }
  const { chromium } = await import("/tmp/pw/node_modules/playwright-core/index.mjs");
  const browser = await chromium.launch({ executablePath: chrome });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto("http://127.0.0.1:8081/", { waitUntil: "networkidle" });

    async function check(selector) {
      const button = page.locator(selector).first();
      await button.click();
      const text = await page.locator("#why-dialog").innerText();
      assert.equal(text.includes("No plan reaches the target"), false, selector);
      assert.match(text, new RegExp(PLAN.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      await page.keyboard.press("Escape");
    }

    await check("#screen-block [data-why]");
    await check("#screen-shortage [data-why]");

    await page.locator("#ask-suppliers-button").dispatchEvent("click");
    for (const name of ["Supplier A", "Supplier B", "Supplier C"]) {
      await page.locator("#consent-dialog").getByText("Contact " + name).waitFor({ timeout: 20000 });
      await page.locator("#consent-dialog").getByRole("button", { name: "Allow" }).click();
      await page.waitForTimeout(700);
    }
    await page.locator("#consent-dialog").getByRole("button", { name: "Continue" }).click();
    await page.locator("#plan-headline").waitFor();
    await check("#screen-shortage [data-why]");

    await page.locator("#screen-block [data-why]").first().click();
    const dialog = page.locator("#why-dialog");
    const box = await dialog.boundingBox();
    assert.ok(box.height <= 900 * 0.85 + 1);
    const header = dialog.locator(".supply-table thead");
    const firstRow = dialog.locator(".supply-table tbody tr").first();
    const headerBox = await header.boundingBox();
    const rowBox = await firstRow.boundingBox();
    assert.ok(headerBox && headerBox.y + headerBox.height <= box.y + box.height);
    assert.ok(rowBox && rowBox.y + rowBox.height <= box.y + box.height);
  } finally {
    await browser.close();
  }
});
