import assert from "node:assert/strict";
import { chromium, devices, webkit } from "playwright";
import { expect } from "playwright/test";

const base = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3018";
const query = new URLSearchParams({ q: "mars high coverage foundation" });
const searchPath = `/search?${query}`;
const response = await fetch(new URL(`/api/search?${query}`, base));
assert.equal(response.status, 200);
const { products } = await response.json();
const sample = products.find(p => p.type === "GENERAL" && p.stockQuantity >= 2 && p.stockQuantity <= 5);
assert.ok(sample, "The local catalog needs a matching product with 2–5 units for the stock-limit check");

for (const mobile of [false, true]) {
  const browser = mobile ? await webkit.launch() : await chromium.launch({ channel: "chrome" });
  try {
    const context = await browser.newContext(mobile ? devices["iPhone 13"] : { viewport: { width: 1440, height: 950 } });
    const page = await context.newPage();
    const press = button => mobile ? button.tap() : button.click();
    const rows = page.locator("main article:visible");
    const persisted = () => page.evaluate(() => JSON.parse(localStorage.getItem("healthplus_cart") || "[]"));

    for (const path of [searchPath, "/"]) {
      const sessionReady = page.waitForResponse(response => new URL(response.url()).pathname === "/api/auth/session");
      await page.goto(new URL(path, base).href, { waitUntil: "load" });
      await sessionReady;
      await page.waitForFunction(() => localStorage.getItem("healthplus_cart_version") !== null);
      const rejectCookies = page.getByRole("button", { name: "প্রত্যাখ্যান করুন", exact: true });
      if (await rejectCookies.isVisible()) await press(rejectCookies);
      const addName = /কার্টে যোগ করুন|অ্যাড/;
      const inStock = rows.filter({ has: page.getByRole("button", { name: addName }) });
      await inStock.first().waitFor();
      const names = path === searchPath ? [sample.name] : await inStock.locator("h3").allTextContents();
      let checked = false;
      for (const name of names) {
        const card = rows.filter({ has: page.getByRole("heading", { name: name.trim(), exact: true }) }).first();
        const add = card.getByRole("button", { name: addName });
        const plus = card.getByRole("button", { name: "Add one more", exact: true });
        const minus = card.getByRole("button", { name: "Remove one", exact: true });
        const quantity = plus.locator("..").locator("span");
        await press(add);
        await expect(quantity).toHaveText("1", { timeout: 15000 });
        if (await plus.isDisabled()) {
          await press(minus);
          await expect(add).toBeVisible();
          continue;
        }
        const limit = path === searchPath ? sample.stockQuantity : 2;
        for (let n = 2; n <= limit; n++) {
          await press(plus);
          await expect(quantity).toHaveText(String(n));
          await expect.poll(async () => (await persisted())[0]?.quantity).toBe(n);
        }
        if (path === searchPath) {
          await expect(plus).toBeDisabled();
          await page.reload({ waitUntil: "domcontentloaded" });
          await expect(quantity).toHaveText(String(limit), { timeout: 30000 });
          await expect(plus).toBeDisabled();
        }
        const [line] = await persisted();
        await page.goto(new URL("/cart", base).href, { waitUntil: "domcontentloaded" });
        const cartQuantity = page.getByRole("button", { name: "Increase quantity", exact: true }).locator("..").locator("span");
        await expect(cartQuantity).toHaveText(String(limit), { timeout: 30000 });
        const total = page.locator("span.text-xl.font-bold.text-gray-900:visible").last();
        await expect(total).toHaveText(`৳ ${(line.price * limit).toFixed(0)}`);
        await page.goBack({ waitUntil: "domcontentloaded" });
        await expect(quantity).toHaveText(String(limit), { timeout: 30000 });
        for (let n = limit - 1; n > 0; n--) {
          await press(minus);
          await expect(quantity).toHaveText(String(n));
          await expect(plus).toBeEnabled();
        }
        await press(minus);
        await expect(add).toBeVisible();
        await expect.poll(persisted).toHaveLength(0);
        console.log(mobile ? "iPhone WebKit" : "Chrome", path, line.name, "quantity", limit, "total", line.price * limit, "PASS");
        checked = true;
        break;
      }
      assert.ok(checked, "Expected a visible card with at least two units");
    }
  } finally {
    await browser.close();
  }
}
