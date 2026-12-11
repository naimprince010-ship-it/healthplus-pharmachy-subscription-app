import { describe, expect, it } from 'vitest'
import { scoreSearchCandidate, type SearchableProduct } from '@/lib/search-index'

function makeProduct(overrides: Partial<SearchableProduct>): SearchableProduct {
  return {
    id: 'id-1',
    type: 'PRODUCT',
    name: 'Sample Product',
    slug: 'sample-product',
    brandName: null,
    genericName: null,
    manufacturer: null,
    categoryName: 'Skincare',
    categorySlug: 'skincare',
    description: null,
    sellingPrice: 1000,
    mrp: null,
    stockQuantity: 10,
    imageUrl: null,
    discountPercentage: null,
    popularityScore: 10,
    isFeatured: false,
    isMedicine: false,
    medicineId: null,
    href: '/products/sample-product',
    sizeLabel: null,
    packSize: null,
    ...overrides,
  }
}

const axisY50ml = makeProduct({
  id: 'axisy-50',
  name: 'AXIS-Y Dark Spot Correcting Glow Serum 50ml',
  slug: 'axis-y-dark-spot-correcting-glow-serum-50ml-8809634610034',
  brandName: 'AXIS-Y',
  sizeLabel: '50ml',
  popularityScore: 20,
})

const axisY5ml = makeProduct({
  id: 'axisy-5',
  name: 'AXIS-Y Dark Spot Correcting Glow Serum 5ml',
  slug: 'axis-y-dark-spot-correcting-glow-serum-5ml',
  brandName: 'AXIS-Y',
  sizeLabel: '5ml',
  popularityScore: 50,
})

const popularOtherSerum = makeProduct({
  id: 'other-serum',
  name: 'The Ordinary Niacinamide 10% + Zinc 1% Serum 30ml',
  slug: 'the-ordinary-niacinamide-serum-30ml',
  brandName: 'The Ordinary',
  sizeLabel: '30ml',
  popularityScore: 500,
  isFeatured: true,
})

const ceraveCleanser = makeProduct({
  id: 'cerave-236',
  name: 'CeraVe Foaming Facial Cleanser 236ml',
  slug: 'cerave-foaming-facial-cleanser-236ml',
  brandName: 'CeraVe',
  sizeLabel: '236ml',
  popularityScore: 100,
})

const napa500 = makeProduct({
  id: 'napa-500',
  type: 'MEDICINE',
  name: 'Napa 500mg Tablet',
  slug: 'napa-500mg-tablet',
  brandName: 'Beximco',
  genericName: 'Paracetamol',
  isMedicine: true,
  packSize: '500mg',
  popularityScore: 300,
})

function rank(products: SearchableProduct[], query: string) {
  const maxPop = Math.max(...products.map((p) => p.popularityScore), 1)
  return [...products]
    .map((item) => ({ item, ...scoreSearchCandidate(item, query, maxPop) }))
    .sort((a, b) => b.combinedScore - a.combinedScore)
}

describe('scoreSearchCandidate', () => {
  const catalog = [popularOtherSerum, axisY5ml, axisY50ml, ceraveCleanser, napa500]

  it('ranks AXIS-Y 50ml #1 for "AXIS-Y 50 ml serum tube"', () => {
    const ranked = rank(catalog, 'AXIS-Y 50 ml serum tube')
    expect(ranked[0].item.id).toBe('axisy-50')
  })

  it('ranks AXIS-Y 50ml #1 for "axis y glow serum 50ml"', () => {
    const ranked = rank(catalog, 'axis y glow serum 50ml')
    expect(ranked[0].item.id).toBe('axisy-50')
  })

  it('ranks AXIS-Y 50ml #1 for "axisy 50 ml serum"', () => {
    const ranked = rank(catalog, 'axisy 50 ml serum')
    expect(ranked[0].item.id).toBe('axisy-50')
  })

  it('ranks AXIS-Y 50ml #1 for full product name', () => {
    const ranked = rank(catalog, 'AXIS-Y Dark Spot Correcting Glow Serum 50ml')
    expect(ranked[0].item.id).toBe('axisy-50')
  })

  it('ranks AXIS-Y 5ml #1 for "AXIS-Y 5ml serum"', () => {
    const ranked = rank(catalog, 'AXIS-Y 5ml serum')
    expect(ranked[0].item.id).toBe('axisy-5')
  })

  it('keeps other brands and SKUs ranking #1 for their queries', () => {
    expect(rank(catalog, 'cerave cleanser 236 ml')[0].item.id).toBe('cerave-236')
    expect(rank(catalog, 'napa 500mg')[0].item.id).toBe('napa-500')
  })
})
