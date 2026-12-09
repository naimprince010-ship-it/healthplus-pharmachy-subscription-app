import assert from "node:assert/strict";
import { chromium, devices, webkit } from "playwright";

// Run against the local storefront with its seeded, in-stock demo product.
const base = new URL(process.env.SHOPPING_PREVIEW_URL || "http://127.0.0.1:3018");
assert(["localhost", "127.0.0.1", "[::1]"].includes(base.hostname));
const productPath = "/products/local-demo-product?utm_source=facebook&utm_medium=organic_social&utm_campaign=product_rotation";
const browser = process.env.SHOPPING_BROWSER === "webkit"
  ? await webkit.launch()
  : await chromium.launch({ channel: "chrome" });
try {
  const device = devices["iPhone 13"];
  const context = await browser.newContext({
    ...device, baseURL: base.origin, locale: "bn-BD", serviceWorkers: "block",
    userAgent: device.userAgent + " [FBAN/FBIOS;FBAV/500.0.0]",
  });
  let signedIn = false;
  let phone;
  let code;
  await context.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== base.origin) return route.abort();
    if (url.pathname === "/api/auth/session") {
      const session = signedIn ? { user: { id: "local-shopper", name: "Local shopper", role: "USER" }, expires: new Date(Date.now() + 86400000).toISOString() } : null;
      return route.fulfill({ json: session });
    }
    if (url.pathname === "/api/auth/otp/send") {
      phone = request.postDataJSON().phone;
      return route.fulfill({ json: { sessionId: "local-test" } });
    }
    if (url.pathname === "/api/auth/callback/credentials") {
      const body = new URLSearchParams(request.postData());
      code = body.get("otp");
      signedIn = body.get("sessionId") === "local-test" && code === "123456";
      return route.fulfill({ json: { url: new URL(signedIn ? "/checkout" : "/auth/signin?error=CredentialsSignin", base).href } });
    }
    if (!["GET", "HEAD"].includes(request.method())) return route.abort();
    return route.continue();
  });

  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const bar = page.locator("[data-product-purchase-bar]");
  await page.goto(productPath);
  await bar.waitFor();
  const add = bar.getByRole("button", { name: "কার্টে যোগ", exact: true });
  await add.click({ trial: true });
  assert.equal(await page.evaluate(() => window.scrollY), 0, "Buy controls must be reachable on arrival");
  const banner = page.locator("[data-cookie-banner]");
  if (await banner.isVisible()) {
    const rect = await banner.boundingBox();
    const actions = await bar.boundingBox();
    assert(rect.y + rect.height <= actions.y + 1, "Consent controls must clear purchase actions");
    await banner.getByRole("button", { name: "প্রত্যাখ্যান করুন" }).click();
  }
  await add.click();
  const drawer = page.getByRole("dialog").filter({ has: page.locator("#cart-drawer-title") });
  await drawer.getByRole("link", { name: "পুরো কার্ট দেখুন" }).click();
  await page.waitForURL("**/cart");
  const cartCheckout = page.locator('a[href="/auth/signin?callbackUrl=/checkout"]:visible').last();
  await cartCheckout.click();
  await page.getByRole("heading", { name: "অর্ডার করতে লগইন করুন" }).waitFor();

  await page.goto(productPath);
  await bar.getByRole("button", { name: /এখনই কিনুন/ }).click();
  await page.waitForURL(url => url.pathname === "/auth/signin" && url.searchParams.get("callbackUrl") === "/checkout");
  await page.getByLabel("মোবাইল নম্বর").fill("০১৭১২-৩৪৫৬৭৮");
  await page.getByRole("button", { name: "কোড পাঠান" }).click();
  await page.getByLabel("এসএমএসের ৬ সংখ্যার কোড").fill("১২৩৪৫৬");
  await page.getByRole("button", { name: "যাচাই করে চেকআউটে যান" }).click();
  await page.waitForURL("**/checkout");
  const heading = page.locator("h1:visible").first();
  await heading.waitFor();
  assert.equal(phone, "+8801712345678");
  assert.equal(code, "123456");
  await page.reload();
  await heading.waitFor();
  assert.equal(new URL(page.url()).pathname, "/checkout");
  const lines = await page.evaluate(() => JSON.parse(localStorage.getItem("healthplus_cart")));
  assert.equal(lines.length, 1);
  assert.equal(lines[0].quantity, 2);
  assert.deepEqual(errors, []);
  console.log("Passed: Facebook landing, purchase bar, consent, cart, Buy Now, Bengali OTP, checkout and cart restoration.");
} finally {
  await browser.close();
}
