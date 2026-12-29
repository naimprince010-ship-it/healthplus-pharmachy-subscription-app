import { describe, expect, it } from 'vitest'
import { collectionNames, collectionUrl, homeProductFilter, isCollection } from '@/lib/home-collections'

const category = (slug: string, isMedicineCategory = false) => ({
  id: slug,
  slug,
  name: slug,
  isMedicineCategory,
})

describe('mobile storefront collections', () => {
  it('accepts only known collection URLs', () => {
    for (const key of Object.keys(collectionNames)) {
      if (!isCollection(key)) throw new Error(key)
      expect(collectionUrl(key)).toBe('/products?collection=' + key)
    }
    for (const input of [undefined, '', 'toString', '__proto__', 'unknown', ['makeup']]) {
      expect(isCollection(input)).toBe(false)
    }
  })

  it('includes different skin categories without mixing in baby or medicine products', () => {
    const filter = homeProductFilter(
      [
        category('skin-care'),
        category('face-care'),
        category('serum'),
        category('baby-skin-care'),
        category('skin-cream', true),
        category('hair-care'),
      ],
      ['skincare'],
    )
    expect(filter.categoryId.in).toEqual(['skin-care', 'face-care', 'serum'])
    expect(filter).toMatchObject({
      type: 'GENERAL',
      stockQuantity: { gt: 0 },
      isActive: true,
      deletedAt: null,
      category: { isActive: true, isMedicineCategory: false },
    })
  })

  it('combines fresh and household goods for the grocery destination', () => {
    const categories = [category('household'), category('fresh-fruit'), category('lip-care')]
    expect(homeProductFilter(categories, ['fresh', 'grocery']).categoryId.in).toEqual([
      'household',
      'fresh-fruit',
    ])
    expect(homeProductFilter(categories, ['makeup']).categoryId.in).toEqual(['lip-care'])
    expect(homeProductFilter(categories, ['hair']).categoryId.in).toEqual([])
  })
})
