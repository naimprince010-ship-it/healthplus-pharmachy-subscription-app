import assert from 'node:assert/strict'
import { chromium, devices, webkit } from 'playwright'

const base = new URL(process.env.SHOPPING_PREVIEW_URL || 'http://127.0.0.1:3018')
assert(['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname))
const url = new URL('/products/local-demo-product', base).href

for (const engine of ['chrome', 'webkit']) {
  const browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch({channel: 'chrome'})
  try {
    const page = await browser.newPage({
      ...devices[engine === 'webkit' ? 'iPhone 13' : 'Pixel 5'],
      serviceWorkers: 'block',
    })
    // Keep native playback intact and observe the clip's actual playback position.
    await page.addInitScript(() => {
      window.cartTestAttempts = 0
      const play = HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play = function () {
        const result = play.call(this)
        if (new URL(this.src, location.href).pathname === '/sounds/cart-tap.wav') {
          window.cartTestAttempts++
          window.cartTestClip = this
        }
        return result
      }
    })
    const drawer = page.getByRole('dialog').filter({has: page.locator('#cart-drawer-title')})
    const toggle = drawer.getByRole('switch', {name: 'ট্যাপ সাউন্ড'})
    const close = drawer.getByRole('button', {name: 'কার্ট বন্ধ করুন'})
    const openCart = page.getByRole('button', {name: 'কার্ট খুলুন', exact: true})
    const restoredCount = openCart.locator('span')
    const add = page.locator('article').getByRole('button', {name: 'কার্টে যোগ করুন', exact: true})
    const attempts = () => page.evaluate(() => window.cartTestAttempts)

    await page.goto(url, {waitUntil: 'domcontentloaded', timeout: 120_000})
    await page.waitForFunction(() => localStorage.getItem('healthplus_cart_version') !== null)
    const consent = page.getByRole('button', {name: 'প্রত্যাখ্যান করুন', exact: true})
    if (await consent.isVisible()) await consent.click()

    await add.click()
    await toggle.waitFor()
    assert.equal(await toggle.isChecked(), false)
    assert.equal(await attempts(), 0)
    await toggle.check()
    await close.click()
    await add.click()
    await page.waitForFunction(() => window.cartTestAttempts === 1 && window.cartTestClip.currentTime > 0)
    await drawer.getByRole('button', {name: 'পরিমাণ বাড়ান'}).click()
    await drawer.getByRole('button', {name: 'পরিমাণ কমান'}).click()
    assert.equal(await attempts(), 1)

    await page.reload({waitUntil: 'domcontentloaded'})
    await restoredCount.waitFor()
    await add.click()
    await page.waitForFunction(() => window.cartTestAttempts === 1 && window.cartTestClip.currentTime > 0)
    assert.equal(await toggle.isChecked(), true)
    const plus = drawer.getByRole('button', {name: 'পরিমাণ বাড়ান'})
    const line = await page.evaluate(() => JSON.parse(localStorage.getItem('healthplus_cart'))[0])
    assert(line.stockQuantity >= line.quantity && line.stockQuantity <= 20)
    for (let i = line.quantity; i < line.stockQuantity; i++) await plus.click()
    assert.equal(await plus.isDisabled(), true)
    await close.click()
    assert.equal(await add.isDisabled(), true)
    assert.equal(await attempts(), 1)

    await openCart.click()
    await drawer.getByRole('button', {name: 'পরিমাণ কমান'}).click()
    await toggle.uncheck()
    await page.reload({waitUntil: 'domcontentloaded'})
    await restoredCount.waitFor()
    await add.click()
    await toggle.waitFor()
    assert.equal(await toggle.isChecked(), false)
    assert.equal(await attempts(), 0)
    await drawer.getByRole('button', {name: 'পরিমাণ কমান'}).click()
    await toggle.check()
    await close.click()
    await page.locator('article').getByRole('button', {name: 'এখনই কিনুন', exact: true}).click()
    await page.waitForURL(u => u.pathname === '/checkout' || u.pathname === '/auth/signin')
    assert.equal(await attempts(), 0)
    console.log(engine + ': add confirmation, preference persistence, stock limit and quiet controls passed')
  } finally {
    await browser.close()
  }
}
