import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { GET } from '@/app/api/search/route'
import { invalidateSearchIndex } from '@/lib/search-index'

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }))
vi.mock('@/lib/prisma', () => ({ prisma: { product: { findMany } } }))
vi.mock('@/lib/cache', () => ({
  getCachedData: async () => null, setCachedData: async () => {}, invalidateCache: async () => {},
}))

const product = {
  id: 'a', type: 'GENERAL', name: 'CeraVe Cream', slug: 'cerave-cream', popularityScore: 1,
  category: { name: 'Face Care', slug: 'face-care' }, isFeatured: false, brandName: 'CeraVe',
  medicine: null, sellingPrice: 750, stockQuantity: 3, imageUrl: null, mrp: null, description: 'Cream',
}
const other = { ...product, id: 'b', name: 'Daily cream', slug: 'daily-cream' }
const request = (query: string) => GET(new NextRequest('http://localhost/api/search?q=cerave&limit=10' + query))

describe('storefront search', () => {
  beforeEach(() => {
    vi.stubEnv('SEARCH_PROVIDER', 'db')
    invalidateSearchIndex()
    findMany.mockReset()
  })

  it('keeps ranked order when details return out of order, and returns compact suggestions', async () => {
    findMany.mockImplementation(({ where }) => where.id ? [other, product] : [product, other])
    const response = await request('&mode=suggestions')
    const data = await response.json()
    expect(data.items.map((item: { id: string }) => item.id)).toEqual(['a', 'b'])
    expect(data).not.toHaveProperty('products')
    expect(data.items[0]).not.toHaveProperty('description')
    expect(response.headers.get('Server-Timing')).toContain('fulltext;dur=')
  })

  it('reuses just the ranking and refreshes the public product details', async () => {
    let price = 750
    findMany.mockImplementation(({ where }) => {
      if (!where.id) return [product]
      expect(where).toMatchObject({ isActive: true, deletedAt: null })
      return [{ ...product, sellingPrice: price, stockQuantity: price === 750 ? 3 : 0 }]
    })
    await request('&mode=suggestions')
    price = 900
    const callsBefore = findMany.mock.calls.length
    const response = await request('')
    expect(findMany.mock.calls.length - callsBefore).toBe(1)
    expect((await response.json()).products[0]).toMatchObject({ id: 'a', sellingPrice: 900, stockQuantity: 0 })
    expect(response.headers.get('Server-Timing')).not.toContain('fulltext;')
    expect(response.headers.get('Server-Timing')).toContain('details;dur=')
  })
})
