import { afterEach, describe, expect, it, vi } from 'vitest'
import { captureFacebookPost, readFacebookPost, validPostSlot } from '@/lib/facebook-attribution'
import { META_PIXEL_READY, trackProductView, trackPurchase } from '@/lib/trackEvent'
import { GET } from '@/app/api/facebook-catalog/beauty-grocery/route'
import { recordFacebookPostFailure } from '@/lib/facebook-post-alerts'

const db = vi.hoisted(() => ({ findMany: vi.fn(), upsert: vi.fn() }))
vi.mock('@/lib/prisma', () => ({
  prisma: { product: { findMany: db.findMany }, setting: { upsert: db.upsert } },
}))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

function browser(consent = 'accepted') {
  const memory = new Map<string, string>()
  const storage = {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => memory.set(k, v),
    removeItem: (k: string) => memory.delete(k),
  }
  const client = Object.assign(new EventTarget(), {
    sessionStorage: storage,
    fbq: undefined as undefined | ReturnType<typeof vi.fn>,
  })
  vi.stubGlobal('window', client)
  vi.stubGlobal('sessionStorage', storage)
  vi.stubGlobal('document', { cookie: 'cookieConsent=' + consent })
  vi.stubGlobal(
    'location',
    new URL(
      'https://halalzi.com/products/soap?utm_source=facebook&utm_medium=organic_social&utm_campaign=product_rotation&utm_content=2025-01-01%3Aam'
    )
  )
  return client
}

describe('Facebook commerce', () => {
  it('records the post slot only with consent and clears it on withdrawal', () => {
    browser()
    captureFacebookPost()
    expect(readFacebookPost()).toBe('2025-01-01:am')
    document.cookie = 'cookieConsent=declined'
    captureFacebookPost()
    expect(readFacebookPost()).toBeUndefined()
    expect(validPostSlot('2025-02-31:am')).toBe(false)
    expect(validPostSlot('2999-01-01:am')).toBe(false)
    const midnightInDhaka = Date.parse('2025-01-01T18:00:00Z')
    expect(validPostSlot('2025-01-02:00', midnightInDhaka)).toBe(true)
    expect(validPostSlot('2025-01-02:01', midnightInDhaka)).toBe(false)
  })

  it('tracks the current product when the authorized pixel becomes ready and deduplicates purchases', () => {
    const client = browser()
    const item = { item_id: 'p1', item_name: 'Soap', price: 75, quantity: 1 }
    trackProductView(item, true)
    client.fbq = vi.fn()
    client.dispatchEvent(new Event(META_PIXEL_READY))
    client.dispatchEvent(new Event(META_PIXEL_READY))
    const purchase = { transaction_id: 'fixture1', value: 115, shipping: 40, items: [item] }
    trackPurchase(purchase)
    trackPurchase(purchase)
    expect(client.fbq).toHaveBeenCalledTimes(2)
    expect(client.fbq).toHaveBeenLastCalledWith(
      'track',
      'Purchase',
      expect.objectContaining({
        value: 115,
        currency: 'BDT',
        content_ids: ['p1'],
      }),
      { eventID: 'purchase_fixture1' }
    )
  })

  it('exports real photos, XML-safe fields, flash price and out-of-stock availability', async () => {
    db.findMany.mockResolvedValueOnce([
      {
        id: 'p1',
        name: 'Rose & Lily',
        slug: 'rose',
        brandName: 'X',
        imageUrl: 'https://example.org/img?a=1&b=2',
        sellingPrice: 90,
        mrp: 100,
        stockQuantity: 0,
        isFlashSale: true,
        flashSalePrice: 70,
      },
    ])
    const xml = await (await GET()).text()
    expect(db.findMany.mock.calls[0][0].where).toMatchObject({
      type: 'GENERAL',
      medicine: null,
      category: { isMedicineCategory: false, isActive: true },
    })
    expect(xml).toContain('Rose &amp; Lily')
    expect(xml).toContain('70.00 BDT')
    expect(xml).toContain('out of stock')
    expect(xml).toContain('a=1&amp;b=2')
  })

  it('records a single stable failure key per scheduled slot', async () => {
    await recordFacebookPostFailure(new Date('2026-12-09T14:00:00Z'), true)
    expect(db.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { key: 'facebook-post-alert:2026-12-09:pm' },
        update: { value: 'configuration' },
      })
    )
  })
})
