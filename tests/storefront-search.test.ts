import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { GET } from '@/app/api/search/route'
import { invalidateSearchIndex } from '@/lib/search-index'

const { findMany, findFirst, findAlias } = vi.hoisted(() => ({
  findMany: vi.fn(), findFirst: vi.fn(), findAlias: vi.fn(),
}))
vi.mock('@/lib/prisma', () => ({
  prisma: { product: { findMany, findFirst }, setting: { findUnique: findAlias } },
}))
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
    findFirst.mockReset()
    findAlias.mockReset().mockResolvedValue(null)
  })

  it.each(['full', 'suggestions'])('returns a saved admin alias in %s mode', async (mode) => {
    findAlias.mockResolvedValueOnce({ value: product.id })
    findFirst.mockResolvedValueOnce(product)
    const url = new URL('http://localhost/api/search?q=cerave%20winter%20cream%2050%20ml')
    url.searchParams.set('mode', mode)
    const data = await (await GET(new NextRequest(url))).json()
    expect(data.items[0].id).toBe(product.id)
    expect(findAlias).toHaveBeenCalledWith(expect.objectContaining({
      where: { key: 'product-search-alias:cerave winter cream 50ml' },
    }))
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: product.id, isActive: true, deletedAt: null },
    }))
    expect(findMany).not.toHaveBeenCalled()
  })

  it('does not restore a removed default alias', async () => {
    const match = { ...product, slug: 'vaseline-725ml-8901030913013' }
    findAlias.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'saved-override' })
    findMany.mockImplementation(() => findMany.mock.calls.length <= 4 ? [match] : [other])
    const url = new URL('http://localhost/api/search')
    url.searchParams.set('q', 'Vaseline Healthy Bright Daily Brightening Serum In Lotion 725ml')
    const data = await (await GET(new NextRequest(url))).json()
    expect(data.items[0].id).toBe(other.id)
  })

  it.each(['full', 'suggestions'])('resolves the Bengali Vaseline name to the correct 725ml SKU in %s mode', async (mode) => {
    const match = {
      ...product,
      name: 'Vaseline Healthy Bright Daily Brightening Even Tone Body Lotion 725ml',
      slug: 'vaseline-healthy-bright-daily-brightening-even-tone-body-lotion-725ml-8901030913013',
    }
    findMany.mockResolvedValue([other, match])
    const url = new URL('http://localhost/api/search')
    url.searchParams.set('q', 'ভ্যাসলিন হেলদি ব্রাইট লোশন ৭২৫ মি.লি.')
    url.searchParams.set('mode', mode)
    url.searchParams.set('limit', '1')
    const data = await (await GET(new NextRequest(url))).json()
    expect(data.items).toHaveLength(1)
    expect(data.items[0].slug).toBe(match.slug)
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
