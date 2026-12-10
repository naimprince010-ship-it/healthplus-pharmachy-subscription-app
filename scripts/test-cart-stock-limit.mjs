import assert from "node:assert/strict";
import { chromium, devices, webkit } from "playwright";

const base = "http://127.0.0.1:3018";
const productPath = "/products/mars-high-coverage-foundation-spf50-pa-25ml-06-honey-tan-8904386116794";

for (const engine of ["chrome", "webkit"]) {
  const browser = engine === "webkit"
    ? await webkit.launch()
    : await chromium.launch({ channel: "chrome" });
  const device = engine === "webkit" ? devices["iPhone 13"] : devices["Pixel 5"];
  const context = await browser.newContext({
    ...device,
    viewport: { width: 390, height: engine === "webkit" ? 844 : 844 },
  });
  const page = await context.newPage();

  try {
    await page.goto(base + productPath, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => localStorage.getItem("healthplus_cart_version") !== null);
    const cookie = page.getByRole("button", { name: "প্রত্যাখ্যান করুন", exact: true });
    if (await cookie.isVisible().catch(() => false)) await cookie.click();

    await page.locator("article").getByRole("button", {
      name: "কার্টে যোগ করুন",
      exact: true,
    }).click();

    const drawer = page.locator('[role="dialog"][aria-modal="true"]').filter({ has: page.locator("#cart-drawer-title") });
    const plus = drawer.getByRole("button", { name: "পরিমাণ বাড়ান" });
    await plus.click();
    await plus.click();
    assert.equal(await drawer.getByText("৩", { exact: true }).count() > 0, true);
    assert.equal(await plus.isDisabled(), true);
    await page.screenshot({
      path: `artifacts/cart-stock-limit-${engine}-390.png`,
      fullPage: false,
    });

    await drawer.getByRole("button", { name: "পরিমাণ কমান" }).click();
    assert.equal(await plus.isEnabled(), true);
    await plus.click();
    await page.reload({ waitUntil: "domcontentloaded" });

    const restored = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("healthplus_cart") || "[]")
    );
    assert.equal(restored.length, 1);
    assert.equal(restored[0].quantity, 3);
    assert.equal(restored[0].price * restored[0].quantity, 2250);

    await page.goto(base + "/cart", { waitUntil: "domcontentloaded" });
    const cartPlus = page.getByRole("button", { name: "Increase quantity", exact: true }).last();
    assert.equal(await cartPlus.isDisabled(), true);
    await cartPlus.evaluate((button) => button.click()).catch(() => {});
    await page.screenshot({
      path: `artifacts/cart-page-stock-limit-${engine}-390.png`,
      fullPage: false,
    });

    console.log(`Passed ${engine}: stock 3, fourth blocked, decrease enables plus, refresh restores 3 x ৳750 = ৳2250`);
  } finally {
    await browser.close();
  }
}
