import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";

test("internal sites, transfer confirmation, and critical dialog use sample data", async (t) => {
  const chrome = "/usr/local/bin/google-chrome";
  if (!existsSync(chrome)) {
    t.skip("Chrome is not installed");
    return;
  }
  const { chromium } = await import("/tmp/pw/node_modules/playwright-core/index.mjs");
  const browser = await chromium.launch({ executablePath: chrome });
  try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 980 } });
  const requests = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.goto("http://127.0.0.1:8081/", { waitUntil: "networkidle" });

  const internal = page.locator("#screen-internal");
  await internal.getByText("Internal sites that may have it on hand (overstock)").waitFor();
  assert.match(await internal.innerText(), /Sample data/);
  assert.equal(await internal.locator("[data-internal-site]").count() >= 3, true);
  const resultsBox = await page.locator("#screen-results").boundingBox();
  const internalBox = await internal.boundingBox();
  assert.ok(internalBox.y < resultsBox.y);

  const before = requests.length;
  await internal.getByRole("button", { name: "Request transfer" }).first().click();
  const confirm = page.locator("#transfer-dialog");
  assert.equal(await confirm.evaluate((node) => node.open), true);
  assert.match(await confirm.innerText(), /This is a sample. Nothing was sent./);
  await confirm.getByRole("button", { name: "Close" }).click();
  await internal.getByText("Transfer requested (sample)").waitFor();
  const after = requests.slice(before).filter((url) => !url.startsWith("http://127.0.0.1:8081/"));
  assert.deepEqual(after, []);

  await page.locator("#screen-block [data-why]").first().click();
  const dialog = page.locator("#why-dialog");
  const text = await dialog.innerText();
  assert.match(text, /Product/);
  assert.match(text, /Blue nitrile exam glove, size M/);
  assert.match(text, /H-101/);
  assert.match(text, /Box of 100, 10 boxes per case/);
  assert.match(text, /1,000 gloves per day \(10 boxes\)/);
  assert.match(text, /A-101/);
  assert.match(text, /C-101/);
  assert.equal(text.includes("No plan reaches the target"), false);
  assert.match(text, /Hold A-101 x 5 cases at Supplier A and C-101 x 3 cases at Supplier C/);
  assert.match(text, /Listed alternate \(passed\)/);
  assert.match(text, /Suppliers that list it/);
  assert.match(text, /B-101/);
  assert.match(text, /contains latex/);
  assert.equal(text.includes("approved substitute"), false);
  await page.keyboard.press("Escape");
  assert.equal(await dialog.evaluate((node) => node.open), false);

  await page.locator("#ask-suppliers-button").dispatchEvent("click");
  for (const name of ["Supplier A", "Supplier B", "Supplier C"]) {
    await page.locator("#consent-dialog").getByText("Contact " + name).waitFor({ timeout: 20000 });
    await page.locator("#consent-dialog").getByRole("button", { name: "Allow" }).click();
    await page.waitForTimeout(700);
  }
  await page.locator("#consent-dialog").getByRole("button", { name: "Continue" }).click();
  await page.locator("#plan-headline").waitFor();
  assert.equal(
    await page.locator("#plan-headline").innerText(),
    "Hold A-101 x 5 cases at Supplier A and C-101 x 3 cases at Supplier C. This covers through day 15. Total cost $1,030.00.",
  );
  const planText = await page.locator("#screen-plan").innerText();
  assert.match(planText, /Recommendation/);
  assert.match(planText, /The supplier plan below covers the rest/);
  assert.equal(await page.locator("#recommendation").count(), 1);

  await page.locator("#scenario-picker").selectOption("masks");
  await page.locator("#ask-suppliers-button").dispatchEvent("click");
  for (const name of ["Supplier A", "Supplier B", "Supplier C"]) {
    await page.locator("#consent-dialog").getByText("Contact " + name).waitFor({ timeout: 20000 });
    await page.locator("#consent-dialog").getByRole("button", { name: "Allow" }).click();
    await page.waitForTimeout(700);
  }
  await page.locator("#consent-dialog").getByRole("button", { name: "Continue" }).click();
  await page.getByText("The in-house transfer covers through the target day. No supplier order is needed.").waitFor();
  assert.match(await page.locator("#plan-headline").innerText(), /^Hold /);
  } finally {
    await browser.close();
  }
});
