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
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  let inventoryRequests = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/cart/inventory") inventoryRequests += 1;
  });

  try {
    await page.goto(base + productPath, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => localStorage.getItem("healthplus_cart_version") !== null);
    const cookie = page.getByRole("button", { name: "প্রত্যাখ্যান করুন", exact: true });
    if (await cookie.isVisible().catch(() => false)) await cookie.click();

    const firstVariant = page.getByRole("button", { name: /06 Honey Tan/ });
    const bar = page.locator("[data-product-purchase-bar]");
    const inlineAdd = page.locator("article").getByRole("button", { name: "কার্টে যোগ করুন", exact: true });
    const headerCart = page.getByRole("button", { name: "কার্ট খুলুন", exact: true });
    const drawer = page.locator('[role="dialog"][aria-modal="true"]').filter({ has: page.locator("#cart-drawer-title") });
    const closeDrawer = drawer.getByRole("button", { name: "কার্ট বন্ধ করুন" });
    await headerCart.waitFor();
    assert.equal(await bar.count(), 0, "No mobile purchase bar on arrival");
    await firstVariant.click();
    await inlineAdd.click();
    await closeDrawer.click();
    await inlineAdd.evaluate(button => window.scrollBy(0, button.getBoundingClientRect().bottom + 110));
    assert.equal(await bar.count(), 0, "No mobile purchase bar after adding and scrolling");
    await headerCart.click();
    await drawer.getByText("১", { exact: true }).waitFor();
    assert.equal(await drawer.getByRole("button", { name: "পরিমাণ বাড়ান" }).count(), 1);
    await closeDrawer.click();

    const secondVariant = page.getByRole("button", { name: /04 Neutral Charm/ });
    await secondVariant.click();
    await inlineAdd.click();

    await closeDrawer.waitFor();
    let drawerText = await drawer.innerText();
    assert(drawerText.includes("06 Honey Tan"), "Honey Tan line must exist");
    assert(drawerText.includes("04 Neutral Charm"), "Neutral Charm line must exist");
    const plusButtons = drawer.getByRole("button", { name: "পরিমাণ বাড়ান" });
    const minusButtons = drawer.getByRole("button", { name: "পরিমাণ কমান" });
    assert.equal(await plusButtons.count(), 2, "Each variant must have its own quantity control");
    await plusButtons.nth(0).click();
    await plusButtons.nth(1).click();
    await minusButtons.nth(0).click();
    drawerText = await drawer.innerText();
    assert(drawerText.includes("04 Neutral Charm"), "Increasing Honey Tan must not remove Neutral Charm");
    await minusButtons.nth(1).click();
    drawerText = await drawer.innerText();
    assert(drawerText.includes("06 Honey Tan"), "Removing/decreasing Neutral Charm must not remove Honey Tan");

    await page.screenshot({
      path: `artifacts/cart-two-variants-${engine}-390.png`,
      fullPage: false,
    });

    await page.waitForTimeout(2500);
    const idleInventoryRequests = inventoryRequests;
    await page.waitForTimeout(2500);
    assert.equal(inventoryRequests, idleInventoryRequests, "Inventory API must not repeat while the drawer is idle");

    await drawer.getByRole("link", { name: "পুরো কার্ট দেখুন" }).evaluate((link) => link.click());
    await page.waitForURL("**/cart");
    await page.waitForTimeout(500);
    const cartText = await page.locator("body").innerText();
    assert(cartText.includes("06 Honey Tan"), "Honey Tan must remain on the cart page");
    assert(cartText.includes("04 Neutral Charm"), "Neutral Charm must remain on the cart page");

    await page.waitForTimeout(2500);
    const cartIdleCount = inventoryRequests;
    await page.waitForTimeout(2500);
    assert.equal(inventoryRequests, cartIdleCount, "Inventory API must not repeat while the cart page is idle");

    console.log(`Passed ${engine}: two variants isolated; inventory requests stayed stable (${inventoryRequests} total including on-open checks)`);
  } finally {
    await browser.close();
  }
}
