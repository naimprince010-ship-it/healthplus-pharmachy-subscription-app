import { describe, expect, it } from 'vitest'
import { productPageCopy } from '@/lib/product-page'
import { splitSkinLabel, labelAttributes } from '@/lib/product-label-facts'

const cream = {
  name: 'CeraVe Moisturizing cream - Dry to Very Dry Skin 454g',
  brandName: 'CERAVE',
  slug: 'cerave-moisturizing-cream-dry-to-very-dry-skin-454g-3337875597388',
  supplierSku: '3337875597388',
  sizeLabel: null,
  variantLabel: null,
  variants: [],
  type: 'GENERAL' as const,
  medicine: null,
  category: { isMedicineCategory: false },
  description:
    'CeraVe Moisturizing cream - Dry to Very Dry Skin-এর এই প্যাকে রয়েছে ৪৫৪ গ্রাম।',
  ingredients: null,
  keyFeatures: 'ধরন — ক্রিম\nপরিমাণ — ৪৫৪ গ্রাম',
}

describe('product detail display', () => {
  it('shows the verified cream once and separates the title, pack, skin label and benefits', () => {
    const copy = productPageCopy(cream)
    expect(copy).toMatchObject({
      brand: 'CeraVe',
      title: 'Moisturizing Cream',
      size: '৪৫৪ গ্রাম',
      label: 'শুষ্ক থেকে খুব শুষ্ক ত্বকের জন্য',
      useReviewedMeta: true,
    })
    expect(copy.intro).toContain('সুগন্ধিমুক্ত')
    expect(copy.highlights).toHaveLength(2)
    expect(copy.reviewed?.usageSource).toMatch(/^https:\/\/www\.cerave\.com\//)
  })

  it('keeps handwritten copy, ingredients and custom features intact', () => {
    const copy = productPageCopy({
      ...cream,
      description: 'সম্পাদিত বিবরণ।',
      ingredients: 'লেবেলের তালিকা',
      keyFeatures: 'নিজস্ব তথ্য',
    })
    expect(copy).toMatchObject({
      intro: 'সম্পাদিত বিবরণ।',
      ingredients: 'লেবেলের তালিকা',
      useReviewedMeta: false,
    })
    expect(copy.highlights).toContain('নিজস্ব তথ্য')
  })

  it('never borrows reviewed information across products, sizes, variants or medicine records', () => {
    for (const change of [
      { supplierSku: '555' },
      { sizeLabel: '50ml' },
      { brandName: 'Other' },
      { slug: 'other-454g' },
      { name: 'CeraVe Lotion 454g' },
      { variants: [{ id: '1' }] },
      { variantLabel: 'Blue' },
      { medicine: {} },
      { category: { isMedicineCategory: true } },
    ]) {
      const copy = productPageCopy({ ...cream, ...change, description: null })
      expect(copy.reviewed).toBeUndefined()
      expect(copy.ingredients).toBeUndefined()
      expect(copy.description).toBe('')
    }
  })

  it('keeps bundles and negative skin labels intact and rejects ambiguous SPF text', () => {
    const bundle = productPageCopy({
      ...cream,
      name: 'CeraVe Lotion 2 x 50 ml',
      slug: 'bundle',
    })
    expect(bundle.size).toBe('')
    expect(bundle.title).toContain('2 x 50 ml')
    expect(splitSkinLabel('Lotion Not For Dry Skin').label).toBe('')
    expect(labelAttributes('SPF50ml')).toEqual([])
    expect(labelAttributes('SPF25.5')).toEqual([])
    expect(labelAttributes('SPF 50+')).toEqual(['SPF 50+'])
  })
})
