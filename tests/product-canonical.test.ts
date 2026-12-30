import { describe, expect, it } from 'vitest'
import { isMatchingCanonicalProduct, preferredProductSlug } from '@/lib/product-canonical'

const duplicate = {
  slug: 'ponds-bright-miracle-ultimate-clarity-collagen-whip-foam-100g-8999999562182-1',
  supplierSku: '8999999562182-1',
  type: 'GENERAL',
}
const canonical = {
  ...duplicate,
  slug: 'pond-s-bright-miracle-ultimate-clarity-collagen-whip-foam-100g-8999999562182-1',
}

describe('catalog product canonical', () => {
  it('selects the verified main URL and leaves it self-canonical', () => {
    expect(preferredProductSlug(duplicate)).toBe(canonical.slug)
    expect(preferredProductSlug(canonical)).toBe(canonical.slug)
    expect(isMatchingCanonicalProduct(duplicate, canonical)).toBe(true)
  })

  it('keeps the original URL if the catalog identity changes or the target is missing', () => {
    expect(preferredProductSlug({ ...duplicate, supplierSku: 'different-sku' })).toBe(duplicate.slug)
    expect(isMatchingCanonicalProduct(duplicate, { ...canonical, supplierSku: 'different-sku' })).toBe(false)
    expect(isMatchingCanonicalProduct(duplicate, null)).toBe(false)
  })
})
