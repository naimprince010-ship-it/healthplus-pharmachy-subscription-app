import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CategoryPage, { generateMetadata } from '@/app/(site)/(shop)/category/[slug]/page'

const { productFindMany, groupBy, categoryFindUnique } = vi.hoisted(() => ({
  productFindMany: vi.fn(),
  groupBy: vi.fn(),
  categoryFindUnique: vi.fn(),
}))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    category: { findUnique: categoryFindUnique, findMany: vi.fn().mockResolvedValue([]) },
    product: { groupBy, findMany: productFindMany },
  },
}))
vi.mock('@/components/ProductCard', () => ({ ProductCard: () => null }))
vi.mock('@/components/CategorySortBar', () => ({ CategorySortBar: () => null }))

const props = (slug: string, filters = {}) => ({
  params: Promise.resolve({ slug }),
  searchParams: Promise.resolve(filters),
})

describe('skin care category pages', () => {
  beforeEach(() => {
    vi.stubGlobal('React', React)
    categoryFindUnique.mockImplementation(({ where }) => ({
      id: 'category-id', slug: where.slug, name: where.slug, description: null,
      imageUrl: null, isActive: true, isMedicineCategory: false,
    }))
    groupBy.mockResolvedValue([{ brandName: 'Dot & Key ' }, { brandName: 'DOT & KEY' }])
    productFindMany.mockResolvedValue([{
      id: 'product-id', slug: 'dot-key-sunscreen', name: 'Dot & Key Sunscreen', stockQuantity: 2,
      brandName: 'DOT & KEY', sellingPrice: 900, isFeatured: false,
    }])
  })

  it.each([
    ['sunscreen', 'সানস্ক্রিন', '/category/moisturizer'],
    ['moisturizer', 'ময়েশ্চারাইজার', '/category/sunscreen'],
  ])('keeps the %s canonical and renders grounded shopping guidance', async (slug, heading, related) => {
    const metadata = await generateMetadata(props(slug))
    expect(metadata.title).toContain(heading)
    expect(metadata.alternates?.canonical).toBe('https://halalzi.com/category/' + slug)
    const html = renderToStaticMarkup(await CategoryPage(props(slug)))
    expect(html).toContain('বেছে নেওয়ার আগে')
    expect(html).toContain(related)
    expect(html).toContain('https://halalzi.com/products/dot-key-sunscreen')
    expect(html).not.toContain('FAQPage')
  })

  it('applies brand and stock filters while preserving sort order', async () => {
    await CategoryPage(props('sunscreen', { brand: 'dot & key', stock: '1', sort: 'price_asc' }))
    expect(productFindMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        brandName: { in: ['Dot & Key ', 'DOT & KEY'], mode: 'insensitive' },
        stockQuantity: { gt: 0 },
        type: 'GENERAL',
        category: { isActive: true, isMedicineCategory: false },
        OR: expect.arrayContaining([
          { categoryId: { in: ['category-id'] } },
          { name: { contains: 'sunscreen', mode: 'insensitive' } },
        ]),
      }),
      orderBy: [{ sellingPrice: 'asc' }],
    }))
    expect(groupBy).toHaveBeenLastCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        OR: expect.arrayContaining([{ name: { contains: 'sunscreen', mode: 'insensitive' } }]),
      }),
    }))
  })

  it('shows a price-led serum guide with the lowest in-stock price on the page', async () => {
    productFindMany.mockResolvedValueOnce([
      { id: 'serum-a', slug: 'face-serum-a', name: 'Face Serum A', sellingPrice: 900, stockQuantity: 3 },
      { id: 'serum-b', slug: 'face-serum-b', name: 'Face Serum B', sellingPrice: 500, stockQuantity: 0 },
    ])
    const metadata = await generateMetadata(props('serum'))
    expect(metadata.title).toContain('ফেস সিরামের দাম বাংলাদেশে')
    expect(metadata.alternates?.canonical).toBe('https://halalzi.com/category/serum')
    const html = renderToStaticMarkup(await CategoryPage(props('serum')))
    expect(html).toContain('স্টকে থাকা সিরামের দাম শুরু')
    expect(html).toContain('৯০০')
    expect(html).not.toContain('৫০০')
    expect(html).toContain('/products/face-serum-a')
    expect(productFindMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        OR: expect.arrayContaining([{ name: { contains: 'face serum', mode: 'insensitive' } }]),
      }),
    }))
  })

  it('combines Body Care format, brand and stock filters within the assigned category', async () => {
    const page = await CategoryPage(props('body-care', { format: 'cream', brand: 'dot & key', stock: '1' }))
    const html = renderToStaticMarkup(page)
    expect(html).toContain('name="format"')
    expect(html).toContain('বডি ক্রিম ও বাটার')
    expect(productFindMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        OR: [{ categoryId: { in: ['category-id'] } }],
        AND: [{ OR: expect.arrayContaining([{ name: { contains: 'body cream', mode: 'insensitive' } }]) }],
        brandName: { in: ['Dot & Key ', 'DOT & KEY'], mode: 'insensitive' },
        stockQuantity: { gt: 0 },
      }),
    }))
  })
})
