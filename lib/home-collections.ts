import { resolveCategoryIconKey, type CategoryIconKey } from '@/lib/category-icon-key'

export const collectionNames = {
  skincare: 'স্কিনকেয়ার',
  makeup: 'মেকআপ',
  hair: 'হেয়ার কেয়ার',
  fragrance: 'ফ্র্যাগরেন্স',
  grocery: 'দৈনন্দিন বাজার',
}

export type Collection = keyof typeof collectionNames

export function isCollection(value: unknown): value is Collection {
  return typeof value === 'string' && Object.hasOwn(collectionNames, value)
}

export function collectionUrl(key: Collection) {
  return '/products?collection=' + key
}

export const skinTypes = [
  { id: 'oily', label: 'তৈলাক্ত', terms: ['oily skin', 'oily to combination skin', 'oil control', 'তৈলাক্ত ত্বক'] },
  { id: 'dry', label: 'শুষ্ক', terms: ['dry skin', 'dry and sensitive skin', 'dry & sensitive skin', 'শুষ্ক ত্বক'] },
  { id: 'combination', label: 'মিশ্র', terms: ['combination skin', 'মিশ্র ত্বক'] },
  { id: 'sensitive', label: 'সংবেদনশীল', terms: ['sensitive skin', 'সংবেদনশীল ত্বক'] },
  { id: 'acne', label: 'ব্রণপ্রবণ', terms: ['acne', 'pimple', 'ব্রণপ্রবণ', 'ব্রণ প্রবণ'] },
] as const

export type SkinType = typeof skinTypes[number]

export function skinCollectionUrl(id: SkinType['id']) {
  return collectionUrl('skincare') + '&skin=' + id
}

type Category = { id: string; name: string; slug: string; isMedicineCategory: boolean }

export function homeProductFilter(categories: Category[], keys: CategoryIconKey[]) {
  const ids = categories
    .filter((c) => !c.isMedicineCategory && keys.includes(resolveCategoryIconKey(c.slug, c.name)))
    .map((c) => c.id)
  return {
    isActive: true,
    deletedAt: null,
    type: 'GENERAL' as const,
    stockQuantity: { gt: 0 },
    category: { isMedicineCategory: false, isActive: true },
    categoryId: { in: ids },
  }
}

/** The banner count and its destination share one in-stock catalogue filter. */
export function skinProductFilter(categories: Category[], skin: SkinType) {
  return {
    ...homeProductFilter(categories, ['skincare', 'body']),
    OR: skin.terms.flatMap((term) => [
      { name: { contains: term, mode: 'insensitive' as const } },
      { description: { contains: term, mode: 'insensitive' as const } },
    ]),
  }
}
