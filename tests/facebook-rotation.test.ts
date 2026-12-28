import { describe, expect, it } from 'vitest'
import {
  chooseFacebookProduct,
  eveningAllowed,
  facebookHourlySlot,
  facebookProductSlug,
  facebookSlot,
  isWinterFacebookProduct,
  type Receipt,
} from '@/lib/facebook-rotation'

const now = new Date('2026-12-09T03:00:00Z')

it('uses a distinct hourly slot across Bangladesh midnight and retains the legacy morning key', () => {
  expect(facebookHourlySlot(new Date('2026-12-28T17:59:00Z')).key).toBe('2026-12-28:23')
  expect(facebookHourlySlot(new Date('2026-12-28T18:00:00Z')).key).toBe('2026-12-29:00')
  expect(facebookHourlySlot(now).key).toBe('2026-12-09:am')
})

it('prefers eligible winter products and falls back to the remaining catalog', () => {
  const products = [
    { id: 'makeup', categoryId: 'makeup', createdAt: new Date('2025-01-01'), name: 'Matte Lipstick' },
    { id: 'lotion', categoryId: 'body', createdAt: new Date('2025-01-02'), name: 'Nivea Body Lotion' },
  ]
  expect(chooseFacebookProduct(products, [], now, 'rotation', isWinterFacebookProduct)?.id).toBe('lotion')
  expect(chooseFacebookProduct(products.slice(0, 1), [], now, 'rotation', isWinterFacebookProduct)?.id).toBe('makeup')
})
const catalog = [
  { id: 'lip', categoryId: 'makeup', createdAt: new Date('2025-01-01') },
  { id: 'powder', categoryId: 'makeup', createdAt: new Date('2025-01-02') },
  { id: 'soap', categoryId: 'body', createdAt: new Date('2025-01-03') },
]
const posted: Receipt = {
  productId: 'lip',
  categoryId: 'makeup',
  round: 1,
  slug: 'lip',
  time: '2026-12-08T14:58:00.000Z',
  slot: '2026-12-08:pm',
  status: 'published',
}

describe('Facebook product rotation', () => {
  it('rotates away from the category of the verified post and chooses the oldest within a category', () => {
    expect(chooseFacebookProduct(catalog, [], now, 'rotation')).toEqual({ id: 'lip', round: 1 })
    expect(chooseFacebookProduct(catalog, [posted], now, 'rotation')).toEqual({ id: 'soap', round: 1 })
  })
  it('finishes the round, accepts restocks and respects a repeat interval across rounds', () => {
    const history = catalog.map((p) => ({ ...posted, productId: p.id, categoryId: p.categoryId }))
    expect(chooseFacebookProduct(catalog, history, now, 'rotation')).toBeNull()
    expect(chooseFacebookProduct(catalog, history, new Date('2027-01-01'), 'rotation')?.round).toBe(2)
    expect(chooseFacebookProduct(catalog, history.slice(0, 2), now, 'rotation')).toEqual({ id: 'soap', round: 1 })
  })
  it('quarantines an uncertain send and recovers abandoned preparation', () => {
    expect(
      chooseFacebookProduct(catalog.slice(0, 1), [{ ...posted, status: 'sending' }], now, 'rotation')
    ).toBeNull()
    expect(
      chooseFacebookProduct(catalog.slice(0, 1), [{ ...posted, status: 'preparing' }], now, 'rotation')?.id
    ).toBe('lip')
  })
  it('recognizes both approved slots and counts exactly fourteen evening dates', () => {
    expect(facebookSlot(now).key).toBe('2026-12-09:am')
    expect(facebookSlot(new Date('2026-12-09T14:00:00Z')).key).toBe('2026-12-09:pm')
    expect(facebookSlot(new Date('2026-12-10T02:59:59Z')).key).toBe('2026-12-09:pm')
    expect(eveningAllowed('2026-12-22', '2026-12-09')).toBe(true)
    expect(eveningAllowed('2026-12-23', '2026-12-09')).toBe(false)
  })
  it('imports store links in legacy Markdown, ignoring unrelated links', () => {
    expect(
      facebookProductSlug('দেখুন [পণ্য](https://halalzi.com/products/pink-beige?ref=fb)', 'https://halalzi.com')
    ).toBe('pink-beige')
    expect(facebookProductSlug('https://another.example/products/pink-beige', 'https://halalzi.com')).toBeNull()
  })
})
