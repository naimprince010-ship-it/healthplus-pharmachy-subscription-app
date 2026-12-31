import { prisma } from '@/lib/prisma'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ProductCard } from '@/components/ProductCard'
import Image from 'next/image'
import { resolveCategoryPhotoKey } from '@/components/icons/CategoryPhotos'
import { categoryEditorialKeys } from '@/lib/category-editorial-assets'
import { getStorefrontImageUrl } from '@/lib/image-url'
import type { Metadata } from 'next'
import type { Prisma } from '@prisma/client'
import { GROCERY_CATEGORY_SLUG, isGroceryShopEnabled, isMedicineShopEnabled } from '@/lib/site-features'
import { serializeJsonLd } from '@/lib/serialize-json-ld'
import { resolveMediaUrlAbsolute } from '@/lib/media-url'
import { getSkinCareCategoryGuide } from '@/lib/skin-care-category-guides'
import { getEffectivePrices } from '@/lib/pricing'

import { CategorySortBar } from '@/components/CategorySortBar'

export const revalidate = 60 // Revalidate page every 60 seconds (ISR)

const editorialCategoryOverrides: Readonly<Record<string, string>> = {
  'beauty-care': 'makeup',
  'face-care': 'face-care',
  'item-for-kids': 'kids',
  'item-for-moms': 'items-for-mom',
  'items-for-mom': 'items-for-mom',
  'lip-care': 'lip-care',
  lips: 'lip-care',
  'mom-kids': 'mom-and-kids',
  'mom-and-kids': 'mom-and-kids',
  'women-s-choice': 'feminine',
}

const relatedCategoryLinks: Readonly<Record<string, readonly string[]>> = {
  'face-care': ['cleanser', 'moisturizer', 'sunscreen', 'serum', 'toner'],
  'body-care': ['personal-care', 'body-mist', 'deodorantsroll-on'],
  'beauty-care': ['makeup', 'face-care', 'lip-care', 'eye-care', 'nails'],
  'lip-care': ['lips', 'makeup'],
  'eye-care': ['eye', 'makeup'],
  fragrance: ['perfumes-edp', 'perfumes-edt', 'body-mist', 'body-spray'],
  serum: ['moisturizer', 'sunscreen', 'cleanser'],
  'item-for-kids': ['baby-skincare', 'baby-food'],
  'item-for-moms': ['mom-kids', 'baby-care'],
  'mom-kids': ['baby-care', 'baby-skincare', 'item-for-kids', 'item-for-moms'],
  'oral-health': ['dental-care'],
  'health-beauty': ['face-care', 'body-care', 'hair-care', 'personal-care'],
}

const hairProductTypes = [
  { key: 'shampoo', label: 'শ্যাম্পু', terms: ['shampoo', 'শ্যাম্পু'] },
  { key: 'conditioner', label: 'কন্ডিশনার', terms: ['conditioner', 'কন্ডিশনার'] },
  { key: 'serum', label: 'হেয়ার সিরাম', terms: ['serum', 'সিরাম'] },
] as const

interface CategoryPageProps {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ sort?: string; brand?: string; stock?: string; format?: string; productType?: string }>
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params

  const category = await prisma.category.findUnique({
    where: { slug },
    select: {
      name: true,
      description: true,
      imageUrl: true,
    },
  })

  if (!category) {
    return {
      title: 'Category Not Found',
    }
  }

  const guide = getSkinCareCategoryGuide(slug)
  const title = guide?.title || `${category.name} এর দাম এবং অফার - অনলাইনে কিনুন সেরা দামে | Halalzi`
  const description = guide?.description || category.description || `অরিজিনাল ${category.name} পণ্য অনলাইনে কিনুন সেরা দামে। বিকাশ ডিসকাউন্ট অফার, ফ্রি ডেলিভারি প্রোডাক্ট এবং দ্রুততম ডেলিভারি। Halalzi - আপনার বিশ্বস্ত অনলাইন শপ।`
  const resolvedOgUrl = category.imageUrl ? getStorefrontImageUrl(category.imageUrl) : null
  const ogImage: string =
    resolvedOgUrl ?? 'https://halalzi.com/images/default-product.png'

  return {
    title,
    description,
    ...(!guide && {
      keywords: `${category.name}, অরিজিনাল ${category.name} এর দাম, ${category.name} এর অফার, সেরা ${category.name}, ${category.name} অনলাইন, ${category.name} কিনুন, ${category.name} দাম, বিকাশ ডিসকাউন্ট অফার, Halalzi`,
    }),
    openGraph: {
      title,
      description,
      type: 'website',
      url: `https://halalzi.com/category/${slug}`,
      images: [{ url: ogImage }],
      siteName: 'Halalzi',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImage],
    },
    alternates: {
      canonical: `https://halalzi.com/category/${slug}`,
    },
  }
}

export default async function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const { slug } = await params
  const resolvedSearchParams = await searchParams
  const sort = resolvedSearchParams.sort

  const category = await prisma.category.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      imageUrl: true,
      isMedicineCategory: true,
      isActive: true,
    },
  })

  if (!category || !category.isActive) {
    notFound()
  }

  if (!isMedicineShopEnabled() && category.isMedicineCategory) {
    notFound()
  }
  if (!isGroceryShopEnabled() && slug === GROCERY_CATEGORY_SLUG) {
    notFound()
  }

  const photoKey = resolveCategoryPhotoKey(category.slug, category.name)
  const editorialKey = editorialCategoryOverrides[slug]
    || (photoKey === 'skincare' ? 'face-care' : photoKey)
  const editorialBase = categoryEditorialKeys.has(editorialKey)
    ? `/category-photos/${editorialKey}-editorial`
    : null
  const categoryImageUrl = (editorialBase ? `${editorialBase}-1280.webp` : null)
    || getStorefrontImageUrl(category.imageUrl)
    || (photoKey === 'all' ? null : `/category-photos/${photoKey}.webp`)
  const showMedicine = isMedicineShopEnabled()
  const showGrocery = isGroceryShopEnabled()
  const relatedSlugs = relatedCategoryLinks[slug] ?? []
  const visibleCategoryScope = {
    isActive: true,
    ...(showMedicine ? {} : { isMedicineCategory: false }),
    ...(showGrocery ? {} : { slug: { not: GROCERY_CATEGORY_SLUG } }),
  }
  const subcategories = await prisma.category.findMany({
    where: {
      parentCategoryId: category.id,
      ...visibleCategoryScope,
    },
    select: { name: true, slug: true },
    orderBy: [{ name: 'asc' }, { slug: 'asc' }],
    take: 6,
  })
  const existingSlugs = new Set(subcategories.map(child => child.slug))
  const relatedCategories = subcategories.length < 6 && relatedSlugs.length > 0
    ? await prisma.category.findMany({
      where: { ...visibleCategoryScope, AND: { slug: { in: [...relatedSlugs], notIn: [...existingSlugs, slug] } } },
      select: { name: true, slug: true },
    })
    : []
  const relatedBySlug = new Map(relatedCategories.map(child => [child.slug, child]))
  const categoryLinks = [...subcategories, ...relatedSlugs.flatMap(relatedSlug => {
    const child = relatedBySlug.get(relatedSlug)
    return child ? [child] : []
  })].slice(0, 6)

  // Find ALL descendant categories recursively (not just direct children)
  // This allows parent categories (like "Women's Choice") to show products from all nested subcategories
  async function getAllDescendantCategoryIds(parentId: string): Promise<string[]> {
    const children = await prisma.category.findMany({
      where: { parentCategoryId: parentId },
      select: { id: true },
    })

    if (children.length === 0) {
      return []
    }

    const childIds = children.map(c => c.id)
    const grandchildIds = await Promise.all(
      childIds.map(id => getAllDescendantCategoryIds(id))
    )

    return [...childIds, ...grandchildIds.flat()]
  }

  const descendantIds = await getAllDescendantCategoryIds(category.id)

  // Build array of category IDs: parent + all descendants (children, grandchildren, etc.)
  const categoryIds = [category.id, ...descendantIds]
  const guide = getSkinCareCategoryGuide(slug)
  const assignedCategory = { categoryId: { in: categoryIds } }
  const selectedFormat = guide?.formats?.find(format => format.value === resolvedSearchParams.format)
  const productScope: Prisma.ProductWhereInput = {
    isActive: true,
    deletedAt: null,
    ...(guide ? {
      type: 'GENERAL',
      category: { isActive: true, isMedicineCategory: false },
      OR: [
        assignedCategory,
        ...guide.catalogTerms.map(term => ({ name: { contains: term, mode: 'insensitive' as const } })),
      ],
    } : assignedCategory),
  }
  const hairTypeWhere = (terms: readonly string[]): Prisma.ProductWhereInput => ({
    OR: terms.map(term => ({ name: { contains: term, mode: 'insensitive' } })),
  })
  const availableHairTypes = slug === 'hair-care'
    ? (await Promise.all(hairProductTypes.map(async type => {
      const exists = await prisma.product.findFirst({
        where: { AND: [productScope, hairTypeWhere(type.terms)] },
        select: { id: true },
      })
      return exists ? type : null
    }))).filter(type => type !== null)
    : []
  const selectedHairType = availableHairTypes.find(type => type.key === resolvedSearchParams.productType)
  const hairTypeHref = (key?: string) => {
    const params = new URLSearchParams()
    if (typeof sort === 'string') params.set('sort', sort)
    if (key) params.set('productType', key)
    const query = params.toString()
    return query ? `/category/${slug}?${query}` : `/category/${slug}`
  }
  const brands = guide ? await prisma.product.groupBy({
    by: ['brandName'],
    where: { ...productScope, brandName: { not: null } },
    orderBy: { brandName: 'asc' },
  }) : []
  const brandOptions = new Map<string, { label: string; names: string[] }>()
  for (const { brandName } of brands) {
    const label = brandName?.trim()
    if (!brandName || !label) continue
    const key = label.toLowerCase()
    const existing = brandOptions.get(key)
    if (existing) existing.names.push(brandName)
    else brandOptions.set(key, { label, names: [brandName] })
  }
  const selectedBrand = typeof resolvedSearchParams.brand === 'string'
    ? brandOptions.get(resolvedSearchParams.brand.toLowerCase())
    : undefined
  const inStockOnly = Boolean(guide && resolvedSearchParams.stock === '1')

  let items: Array<{
    id: string
    name: string
    slug: string
    description: string | null
    imageUrl: string | null
    imagePath?: string | null
    mrp: number | null
    sellingPrice: number
    stockQuantity: number
    isFeatured: boolean
    brandName?: string | null
    requiresPrescription?: boolean
    genericName?: string | null
    strength?: string | null
    sizeLabel?: string | null
    packSize?: string | null
    discountPercentage?: number | null
    campaignPrice?: number | null
    campaignStart?: Date | null
    campaignEnd?: Date | null
    isFlashSale?: boolean
    flashSalePrice?: number | null
    flashSaleStart?: Date | null
    flashSaleEnd?: Date | null
  }> = []

  let orderBy: (Prisma.ProductOrderByWithRelationInput & Prisma.MedicineOrderByWithRelationInput)[] = [
    { isFeatured: 'desc' },
    { createdAt: 'desc' },
  ]
  
  if (sort === 'price_asc') {
    orderBy = [{ sellingPrice: 'asc' }]
  } else if (sort === 'price_desc') {
    orderBy = [{ sellingPrice: 'desc' }]
  } else if (sort === 'newest') {
    orderBy = [{ createdAt: 'desc' }]
  } else if (slug === 'serum' && !category.isMedicineCategory) {
    orderBy = [{ inStock: 'desc' }, ...orderBy]
  }

  if (category.isMedicineCategory) {
    const medicines = await prisma.medicine.findMany({
      where: {
        categoryId: { in: categoryIds },
        isActive: true,
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        imageUrl: true,
        imagePath: true,
        mrp: true,
        sellingPrice: true,
        stockQuantity: true,
        isFeatured: true,
        requiresPrescription: true,
        genericName: true,
        strength: true,
        discountPercentage: true,
        brandName: true,
      },
      orderBy,
      take: 100,
    })

    items = medicines.map((m) => ({
      ...m,
      imageUrl: m.imageUrl || (m.imagePath
        ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/medicine-images/${m.imagePath}`
        : null),
    }))
  } else {
    const products = await prisma.product.findMany({
      where: {
        ...productScope,
        AND: [
          ...(selectedFormat ? [hairTypeWhere(selectedFormat.terms)] : []),
          ...(selectedHairType ? [hairTypeWhere(selectedHairType.terms)] : []),
        ],
        ...(selectedBrand ? { brandName: { in: selectedBrand.names, mode: 'insensitive' } } : {}),
        ...(inStockOnly ? { stockQuantity: { gt: 0 } } : {}),
      },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        imageUrl: true,
        mrp: true,
        sellingPrice: true,
        stockQuantity: true,
        isFeatured: true,
        discountPercentage: true,
        campaignPrice: true,
        campaignStart: true,
        campaignEnd: true,
        isFlashSale: true,
        flashSalePrice: true,
        flashSaleStart: true,
        flashSaleEnd: true,
        brandName: true,
        sizeLabel: true,
      },
      orderBy,
      take: 100,
    })

    items = products.map((p) => ({
      ...p,
      requiresPrescription: false,
    }))
  }

  // Find the lowest price and if there's any active offer
  const lowestPrice = items.length > 0
    ? Math.min(...items.map(i => i.sellingPrice))
    : 0
  const maxDiscount = items.length > 0
    ? Math.max(...items.map(i => i.discountPercentage || 0))
    : 0
  const serumPrices = slug === 'serum' ? items
    .filter(item => item.stockQuantity > 0)
    .map(item => getEffectivePrices(item).price)
    .filter(price => Number.isFinite(price) && price > 0) : []
  const serumStartingPrice = serumPrices.length ? Math.min(...serumPrices) : null

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: 'https://halalzi.com',
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: category.name,
        item: `https://halalzi.com/category/${slug}`,
      },
    ],
  }

  const itemListJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: category.name,
    description: guide?.description || category.description || `${category.name} পণ্য`,
    numberOfItems: guide ? Math.min(items.length, 10) : items.length,
    itemListElement: items.slice(0, 10).map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      ...(guide ? {
        name: item.name,
        url: `https://halalzi.com/products/${item.slug}`,
      } : { item: {
        '@type': 'Product',
        name: item.name,
        url: `https://halalzi.com/${category.isMedicineCategory ? 'medicines' : 'products'}/${item.slug}`,
        image: resolveMediaUrlAbsolute(item.imageUrl, 'https://halalzi.com') || 'https://halalzi.com/images/default-product.png',
        offers: {
          '@type': 'Offer',
          priceCurrency: 'BDT',
          price: item.discountPercentage && item.discountPercentage > 0
            ? item.sellingPrice * (1 - item.discountPercentage / 100)
            : item.sellingPrice,
          availability: item.stockQuantity > 0
            ? 'https://schema.org/InStock'
            : 'https://schema.org/OutOfStock',
        },
      } }),
    })),
  }

  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: `${category.name} এর দাম কত?`,
        acceptedAnswer: {
          '@type': 'Answer',
          text: lowestPrice > 0 
            ? `আমাদের ওয়েবসাইটে অরিজিনাল ${category.name} এর দাম শুরু মাত্র ৳${lowestPrice.toFixed(2)} টাকা থেকে।` 
            : `আমাদের ওয়েবসাইটে অথেনটিক ${category.name} পণ্য অত্যন্ত সাশ্রয়ী মূল্যে পাওয়া যায়।`,
        },
      },
      {
        '@type': 'Question',
        name: `${category.name} এ কি কোনো ডিসকাউন্ট বা অফার আছে?`,
        acceptedAnswer: {
          '@type': 'Answer',
          text: maxDiscount > 0
            ? `হ্যাঁ! আমাদের এখানে ${category.name} পণ্যে সর্বোচ্চ ${maxDiscount}% পর্যন্ত ছাড়ের চমৎকার সব ডিসকাউন্ট অফার রয়েছে।`
            : `হ্যাঁ! আমাদের এখানে ক্যাশ অন ডেলিভারি এবং বিকাশ পেমেন্ট ডিসকাউন্ট অফার সহ বিভিন্ন সাশ্রয়ী দামে ${category.name} কেনা যায়।`,
        },
      },
      {
        '@type': 'Question',
        name: `${category.name} কীভাবে অর্ডার করব?`,
        acceptedAnswer: {
          '@type': 'Answer',
          text: `আপনি সরাসরি Halalzi সাইট থেকে আপনার পছন্দের পণ্যটি কার্টে যোগ করে ক্যাশ অন ডেলিভারি বা অনলাইনে পেমেন্টের মাধ্যমে অর্ডার করতে পারেন।`,
        },
      },
    ],
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(itemListJsonLd) }}
      />
      {!guide && <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqJsonLd) }}
      />}
      <div className="bg-white py-5 lg:pt-4 lg:pb-8">
        <div className="w-full px-4 sm:px-6 lg:px-8">
          {/* Category Header */}
          <div className="mb-4 lg:mb-5">
            <nav className="mb-3 text-sm text-gray-500">
              <Link href="/" className="hover:text-teal-600">হোম</Link>
              <span className="mx-2">/</span>
              <span className="text-gray-900">{category.name}</span>
            </nav>

            <section className={`relative isolate overflow-hidden rounded-[20px] bg-[#f7f3e9] ${categoryImageUrl ? 'grid grid-cols-[minmax(0,1fr)_88px] min-[380px]:grid-cols-[minmax(0,1fr)_106px] md:grid-cols-[3fr_2fr]' : ''} ${editorialBase ? 'lg:min-h-[180px] lg:grid-cols-[minmax(0,1fr)] lg:items-center xl:min-h-[210px]' : ''}`}>
              <div className={`relative z-10 min-w-0 px-4 py-4 sm:px-6 sm:py-5 ${editorialBase ? 'lg:w-[64%] lg:max-w-[48rem] lg:px-8 lg:py-5 xl:px-10' : ''}`}>
                <h1 className="font-serif text-[clamp(1.65rem,3.2vw,3rem)] leading-[1.12] tracking-tight text-purchase-hover [overflow-wrap:anywhere]">
                  {guide?.heading ?? category.name}
                </h1>
                <p className={`mt-2 max-w-prose text-sm leading-snug text-purchase-muted sm:text-base ${editorialBase ? 'line-clamp-2' : ''}`}>
                  {guide?.description || (slug === 'women-s-choice' ? 'নারীদের দৈনন্দিন ব্যক্তিগত যত্নের পণ্য।' : category.description?.trim())
                    || (photoKey === 'hair' && category.slug === 'hair-care'
                      ? 'চুলের যত্নে শ্যাম্পু, কন্ডিশনার ও হেয়ার সিরাম।'
                      : `${category.name} কালেকশনের পণ্য দেখুন।`)}
                </p>
                {(categoryLinks.length > 0 || availableHairTypes.length > 0) && (
                  <nav aria-label="ক্যাটাগরি ও পণ্যের ধরন" className="mt-3 flex flex-wrap gap-2">
                    {categoryLinks.map(child => (
                      <Link key={child.slug} href={`/category/${child.slug}`} className="inline-flex min-h-10 items-center rounded-full border border-[#c7d4c8] bg-white/60 px-4 text-sm font-semibold text-purchase-hover hover:bg-white">
                        {child.name}
                      </Link>
                    ))}
                    {selectedHairType && (
                      <Link href={hairTypeHref()} className="inline-flex min-h-10 items-center rounded-full border border-[#c7d4c8] bg-white/60 px-4 text-sm font-semibold text-purchase-hover">সব পণ্য</Link>
                    )}
                    {availableHairTypes.map(type => (
                      <Link key={type.key} href={hairTypeHref(type.key)} aria-current={selectedHairType?.key === type.key ? 'page' : undefined} className="inline-flex min-h-10 items-center rounded-full border border-[#c7d4c8] bg-white/60 px-4 text-sm font-semibold text-purchase-hover hover:bg-white aria-[current=page]:border-purchase-hover aria-[current=page]:bg-purchase-hover aria-[current=page]:text-white">
                        {type.label}
                      </Link>
                    ))}
                  </nav>
                )}
                {serumStartingPrice !== null && (
                  <p className="mt-2 text-sm font-semibold text-teal-800">
                    এই তালিকায় স্টকে থাকা সিরামের দাম শুরু {new Intl.NumberFormat('bn-BD', {
                      style: 'currency', currency: 'BDT', maximumFractionDigits: 2,
                    }).format(serumStartingPrice)} থেকে।
                  </p>
                )}
              </div>
              {categoryImageUrl && (
                <div className={`relative max-md:mr-3 max-md:aspect-[4/5] max-md:self-center max-md:overflow-hidden max-md:rounded-xl md:min-h-[180px] ${editorialBase ? 'lg:absolute lg:inset-y-0 lg:right-0 lg:w-[58%] lg:max-w-[31rem] lg:[mask-image:linear-gradient(to_right,transparent,#000_30%)]' : ''}`}>
                  {editorialBase ? (
                    <picture>
                      <source media="(max-width: 767px)" srcSet={`${editorialBase}-portrait.webp`} />
                      <source srcSet={`${editorialBase}-640.webp 640w, ${editorialBase}-1280.webp 1280w`} sizes="(min-width: 1024px) min(58vw, 496px), 40vw" />
                      <Image src={categoryImageUrl} alt="" fill unoptimized loading="eager" fetchPriority="high" className="object-cover object-[center_36%] lg:object-[center_18%]" />
                    </picture>
                  ) : (
                    <Image src={categoryImageUrl} alt="" fill unoptimized loading="eager" fetchPriority="high" sizes="40vw" className="object-cover object-[center_45%]" />
                  )}
                </div>
              )}
            </section>

            {guide && (
              <form action={`/category/${slug}`} className="mt-5 flex flex-wrap items-end gap-3">
                {sort && <input type="hidden" name="sort" value={sort} />}
                {guide.formats && (
                  <label className="grid gap-1 text-sm font-medium text-gray-800">
                    পণ্যের ধরন
                    <select name="format" defaultValue={selectedFormat?.value ?? ''} className="min-h-11 rounded-lg border border-gray-300 bg-white px-3">
                      <option value="">সব ধরনের পণ্য</option>
                      {guide.formats.map(format => <option key={format.value} value={format.value}>{format.label}</option>)}
                    </select>
                  </label>
                )}
                {brandOptions.size > 0 && (
                  <label className="grid gap-1 text-sm font-medium text-gray-800">
                    ব্র্যান্ড
                    <select name="brand" defaultValue={selectedBrand?.label ?? ''} className="min-h-11 rounded-lg border border-gray-300 bg-white px-3">
                      <option value="">সব ব্র্যান্ড</option>
                      {[...brandOptions.values()].map(({ label }) => <option key={label} value={label}>{label}</option>)}
                    </select>
                  </label>
                )}
                <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-gray-800">
                  <input type="checkbox" name="stock" value="1" defaultChecked={inStockOnly} />
                  শুধু স্টকে আছে
                </label>
                <button type="submit" className="min-h-11 rounded-lg bg-teal-700 px-4 text-sm font-semibold text-white">
                  ফিল্টার করুন
                </button>
                {(selectedBrand || inStockOnly || selectedFormat) && (
                  <Link href={`/category/${slug}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-teal-800 underline">
                    ফিল্টার সরান
                  </Link>
                )}
              </form>
            )}
            {slug === 'face-care' && (
              <nav aria-label="স্কিনকেয়ার ক্যাটাগরি" className="mt-5 flex flex-wrap gap-4 text-sm font-semibold text-teal-800">
                <Link href="/category/serum" className="underline underline-offset-4">ফেস সিরাম</Link>
                <Link href="/category/sunscreen" className="underline underline-offset-4">সানস্ক্রিন</Link>
                <Link href="/category/moisturizer" className="underline underline-offset-4">ময়েশ্চারাইজার</Link>
              </nav>
            )}
            <CategorySortBar 
              totalItems={items.length} 
              label={category.isMedicineCategory ? 'টি ওষুধ' : 'টি পণ্য'}
            />
          </div>

          {/* Products Grid */}
          {items.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-gray-500">{guide ? 'এই ফিল্টারে কোনো পণ্য পাওয়া যায়নি।' : `No ${category.isMedicineCategory ? 'medicines' : 'products'} found in this category`}</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-6 lg:grid-cols-4 xl:grid-cols-5">
              {items.map((item) => {
                const isMedicine = category.isMedicineCategory
                return (
                  <ProductCard
                    key={item.id}
                    product={{
                      id: item.id,
                      type: isMedicine ? 'MEDICINE' : 'GENERAL',
                      name: item.name,
                      slug: item.slug,
                      brandName: isMedicine
                        ? (item.brandName || item.genericName || null)
                        : (item.brandName ?? null),
                      description: item.description,
                      sellingPrice: item.sellingPrice,
                      mrp: item.mrp,
                      stockQuantity: item.stockQuantity,
                      imageUrl: item.imageUrl,
                      discountPercentage: item.discountPercentage,
                      campaignPrice: item.campaignPrice,
                      campaignStart: item.campaignStart,
                      campaignEnd: item.campaignEnd,
                      isFlashSale: !isMedicine ? item.isFlashSale : undefined,
                      flashSalePrice: !isMedicine ? item.flashSalePrice : undefined,
                      flashSaleStart: !isMedicine ? item.flashSaleStart : undefined,
                      flashSaleEnd: !isMedicine ? item.flashSaleEnd : undefined,
                      requiresPrescription: item.requiresPrescription,
                      genericName: item.genericName,
                      sizeLabel: item.sizeLabel ?? null,
                      packSize: item.packSize ?? null,
                      category: {
                        id: category.id,
                        name: category.name,
                        slug: category.slug,
                      },
                      cartInfo: isMedicine
                        ? { kind: 'medicine' as const, medicineId: item.id }
                        : { kind: 'product' as const, productId: item.id },
                    }}
                    variant="compact"
                  />
                )
              })}
            </div>
          )}
          {guide && (
            <section aria-labelledby="category-buying-guide" className="mt-8 rounded-2xl border border-teal-100 bg-teal-50/50 p-5 sm:p-7">
              <h2 id="category-buying-guide" className="text-xl font-bold text-slate-950">{guide.guideHeading}</h2>
              <dl className="mt-4 grid gap-5 md:grid-cols-3">
                {guide.points.map(({ title, text }) => (
                  <div key={title}>
                    <dt className="font-semibold text-slate-950">{title}</dt>
                    <dd className="mt-2 text-sm leading-relaxed text-slate-700">{text}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-5 flex flex-wrap gap-4 text-sm font-semibold text-teal-800">
                <Link href={guide.related.href} className="underline underline-offset-4">{guide.related.label}</Link>
                {guide.source && (
                  <a href={guide.source} className="underline underline-offset-4">American Academy of Dermatology-এর নির্দেশনা</a>
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  )
}
