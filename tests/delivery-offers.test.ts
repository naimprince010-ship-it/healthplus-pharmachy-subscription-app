import { describe, expect, it, vi } from 'vitest'
import { getAllDistricts } from '@/lib/bd-locations'
import { districts } from '@/lib/districts'
import { slugify } from '@/lib/slugify'
import { deliveryLocation, deliveryEstimate } from '@/lib/delivery-location'
import { selectDeliveryOffers } from '@/lib/delivery-offers'
import { getCheckoutPricingQuote } from '@/lib/order-pricing-quote'

const lookup = vi.hoisted(() => vi.fn())
const membershipLookup = vi.hoisted(() => vi.fn<(query: unknown) => Promise<{ id: string } | null>>().mockResolvedValue(null))

vi.mock('@/lib/prisma', () => ({
  prisma: { product: { findMany: lookup }, userMembership: { findFirst: membershipLookup } },
}))

const cream = {
  id: 'cream',
  name: 'Nivea Soft Light Moisturising Cream 50ml',
  slug: 'soft',
  brandName: 'Nivea',
  imageUrl: '/cream.webp',
  type: 'GENERAL',
  category: { id: 'c', name: 'Body Care', slug: 'body-care' },
  stockQuantity: 5,
  popularityScore: 1,
  variants: [],
  sellingPrice: 500,
  mrp: 500,
  flashSalePrice: 440,
  isFlashSale: true,
  flashSaleEnd: new Date('2099-01-01'),
}
const expired = { ...cream, flashSaleEnd: new Date('2020-01-01') }

describe('Delivery storefront', () => {
  it('resolves all district links and all address-selector district spellings', () => {
    expect(districts).toHaveLength(64)
    for (const d of districts) {
      const location = deliveryLocation(d.slug)
      expect(location?.path).toBe('/delivery/' + d.slug)
      expect(location?.districtBn, d.slug).toMatch(/[\u0980-\u09ff]/)
    }
    for (const row of getAllDistricts()) {
      expect(deliveryLocation(slugify(row.name))?.districtName).toBe(row.name)
    }
    expect(deliveryLocation('unknown')).toBeNull()
  })
  it('keeps Mirpur in Kushtia and does not look up the Dhaka rate by name', () => {
    const loc = deliveryLocation('kushtia', { name: 'Mirpur', id: 'test', slug: 'mirpur' })!
    const zone = { name: 'Kushtia', deliveryFee: 150, deliveryCharge: 99, deliveryDays: '2-4 days' }
    expect(loc.path).toBe('/delivery/kushtia/mirpur')
    expect(deliveryEstimate(loc, [{ ...zone, name: 'Mirpur', deliveryFee: 70 }, zone])).toEqual({
      fee: 150,
      days: '২–৪ দিন',
      zone: 'Kushtia',
    })
    expect(deliveryEstimate(loc, [])).toBeNull()
    const local = deliveryLocation('shariatpur', {
      name: 'Shariatpur Sadar',
      id: '322',
      slug: 'shariatpur-sadar',
    })!
    expect(deliveryEstimate(local, [{ ...zone, name: 'Shariatpur Sadar', deliveryFee: 40 }])?.fee).toBe(40)
  })
  it('limits the list to one banner and six cards, avoiding duplicates, unavailable and unpriced products', () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ ...cream, id: String(i), name: 'Lotion ' + i }))
    expect(selectDeliveryOffers(rows, 12)).toHaveLength(7)
    expect(
      selectDeliveryOffers(
        [
          cream,
          { ...cream, id: 'copy', popularityScore: 0, name: '  ' + cream.name.toUpperCase() },
          { ...cream, name: 'empty', stockQuantity: 0 },
          { ...cream, name: 'missing', imageUrl: null },
          { ...cream, name: 'wrong', sellingPrice: 0 },
          { ...cream, name: 'Tretinoin 0.05%' },
        ],
        12,
      ),
    ).toMatchObject([{ id: 'cream', effectivePrice: 440, effectiveDiscountPercent: 12 }])
  })
  it('rotates equal offers without repeating a banner item in the cards', () => {
    const lotion = { ...cream, name: 'Body Lotion', id: 'lotion' }
    expect(selectDeliveryOffers([cream, lotion], 12, 0).map((p) => p.id)).toEqual(['cream', 'lotion'])
    expect(selectDeliveryOffers([cream, lotion], 12, 1).map((p) => p.id)).toEqual(['lotion', 'cream'])
    expect(selectDeliveryOffers([], 12, 1)).toEqual([])
  })
  it('prioritises the discount and uses the season to break ties without advertising old sales', () => {
    const sun = { ...cream, id: 'sun', name: 'Sunscreen SPF 50' }
    expect(selectDeliveryOffers([sun, cream], 12)[0].id).toBe('cream')
    expect(selectDeliveryOffers([sun, cream], 6)[0].id).toBe('sun')
    expect(selectDeliveryOffers([{ ...sun, flashSalePrice: 390 }, cream], 12)[0].id).toBe('sun')
    expect(selectDeliveryOffers([expired], 12)[0]).toMatchObject({
      effectivePrice: 500,
      effectiveDiscountPercent: 0,
      expiresAt: null,
    })
  })
})

describe('Offer price at checkout', () => {
  function quote(price?: number, variantId?: string) {
    return getCheckoutPricingQuote({
      userId: 'guest',
      items: [{ productId: 'cream', price, quantity: 2, variantId }],
    })
  }
  it('computes order lines and the coupon base from the same server-side price', async () => {
    lookup.mockResolvedValue([cream])
    for (const price of [440, undefined]) {
      expect(await quote(price)).toMatchObject({
        ok: true,
        products: [{ quotedUnitPrice: 440 }],
        subtotal: 880,
        eligibleForCoupon: 880,
      })
    }
    expect(await quote(1)).toMatchObject({ ok: false, status: 409 })
  })
  it('rejects an expired offer and does not allow a client to choose the old price', async () => {
    lookup.mockResolvedValue([expired])
    expect(await quote(440)).toMatchObject({ ok: false, status: 409 })
    expect(await quote(500)).toMatchObject({ ok: true, subtotal: 1000 })
    lookup.mockResolvedValue([{ ...expired, isFlashSale: false, flashSalePrice: null }])
    expect(await quote(440)).toMatchObject({ ok: false, status: 409 })
  })
  it('respects stock and variant pricing instead of applying a parent discount', async () => {
    lookup.mockResolvedValue([
      { ...cream, variants: [{ id: 'shade', stockQuantity: 2, inStock: true, sellingPrice: 750 }] },
    ])
    expect(await quote(750, 'shade')).toMatchObject({ ok: true, subtotal: 1500 })
    expect(await quote(750, 'unknown')).toMatchObject({ ok: false, status: 409 })
    lookup.mockResolvedValue([{ ...cream, stockQuantity: 1 }])
    expect(await quote(440)).toMatchObject({ ok: false, status: 409 })
  })
})

describe('Monthly delivery membership', () => {
  it('waives delivery only when every item is full-priced and the membership is active', async () => {
    const regular = {
      ...cream, id: 'regular', sellingPrice: 500, mrp: 500, isFlashSale: false,
      flashSalePrice: null, discountPercentage: null,
    }
    lookup.mockResolvedValue([regular])
    const fullPriceOrder = { userId: 'shopper', items: [{ productId: 'regular', quantity: 1 }] }
    expect(await getCheckoutPricingQuote(fullPriceOrder)).toMatchObject({ ok: true, membershipFreeDelivery: false })
    membershipLookup.mockImplementation(async (query) => {
      const where = (query as { where?: { plan?: { name?: unknown } } }).where
      return where?.plan?.name === 'Halalzi Monthly Delivery' ? { id: 'active' } : null
    })
    try {
      expect(await getCheckoutPricingQuote(fullPriceOrder)).toMatchObject({ ok: true, membershipFreeDelivery: true })
      lookup.mockResolvedValue([regular, cream])
      expect(await getCheckoutPricingQuote({
        userId: 'shopper',
        items: [...fullPriceOrder.items, { productId: 'cream', quantity: 1 }],
      })).toMatchObject({ ok: true, membershipFreeDelivery: false })
      lookup.mockResolvedValue([{
        ...regular, variants: [{ id: 'shade', stockQuantity: 2, inStock: true, sellingPrice: 400, mrp: 500 }],
      }])
      expect(await getCheckoutPricingQuote({
        userId: 'shopper', items: [{ productId: 'regular', variantId: 'shade', quantity: 1 }],
      })).toMatchObject({ ok: true, membershipFreeDelivery: false })
    } finally {
      membershipLookup.mockResolvedValue(null)
    }
  })
})
