import type { Prisma } from '@prisma/client'
import { revalidatePath } from 'next/cache'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { getAzanResellerCategoryName } from '@/lib/integrations/azan-catalog'
import { getCatalogImage, readCatalog } from '@/lib/integrations/azan-production-catalog'
import { prisma } from '@/lib/prisma'
import { invalidateSearchIndex } from '@/lib/search-index'
import { slugify } from '@/lib/slugify'

export const maxDuration = 120

function positiveNumber(value: unknown) {
  const number = typeof value === 'number' || typeof value === 'string' ? Number(value) : 0
  return Number.isFinite(number) && number > 0 ? number : 0
}

export async function POST() {
  const session = await auth()
  if (session?.user.role !== 'ADMIN') return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })

  try {
    const supplier = await readCatalog()
    const local = await prisma.product.findMany({ select: {
      id: true, slug: true, type: true, supplierSku: true, supplierProductId: true,
      categoryId: true, isActive: true, deletedAt: true,
    } })
    const categories = await prisma.category.findMany({
      where: { isActive: true, isMedicineCategory: false }, select: { id: true, name: true },
    })
    const mappings = await prisma.azanCategoryMapping.findMany({
      where: { isActive: true }, select: { sourceCategoryKey: true, localCategoryId: true },
    })

    const categoryIds = new Set(categories.map(category => category.id))
    const fallback = categories.find(category => category.name === getAzanResellerCategoryName())
    const mapped = new Map(mappings.map(mapping => [mapping.sourceCategoryKey.trim().toLowerCase(), mapping.localCategoryId]))
    const localBySku = new Map<string, typeof local>()
    const localById = new Map<number, typeof local>()
    const localSlugs = new Set(local.map(product => product.slug))
    const counts = new Map<string, number>()
    for (const product of supplier) {
      const sku = String(product.sku ?? '').trim()
      if (sku) counts.set(sku, (counts.get(sku) ?? 0) + 1)
    }
    for (const product of local) {
      const sku = product.supplierSku?.trim()
      if (sku) localBySku.set(sku, [...(localBySku.get(sku) ?? []), product])
      const id = product.supplierProductId
      if (id != null) localById.set(id, [...(localById.get(id) ?? []), product])
    }

    const drafts: { id: string; oldId: number | null; oldSku: string | null; supplierId: number; sku: string; stock: number; cost: number; price: number; image: string }[] = []
    const creates: Prisma.ProductCreateManyInput[] = []
    const skipped = { identity: 0, price: 0, image: 0, category: 0 }
    let alreadyPublished = 0

    for (const product of supplier) {
      if (typeof product.stock !== 'number' || !Number.isInteger(product.stock) || product.stock <= 0) continue
      const sku = String(product.sku ?? '').trim()
      const id = product.id
      const name = product.name?.trim()
      const nameSlug = name ? slugify(name) : ''
      const skuSlug = slugify(sku)
      const slug = `${nameSlug}-${skuSlug}`
      const matches = new Set([...(id ? localById.get(id) ?? [] : []), ...(localBySku.get(sku) ?? [])])
      const hasPublishedMatch = [...matches].some(match =>
        match.isActive && !match.deletedAt && (match.supplierProductId == null || match.supplierProductId === id) &&
        (!match.supplierSku?.trim() || match.supplierSku.trim() === sku))
      if (hasPublishedMatch) {
        alreadyPublished++
        continue
      }
      const draft = matches.size === 1 ? [...matches][0] : undefined
      if (!id || !sku || !name || !skuSlug || !nameSlug || counts.get(sku) !== 1 ||
          (matches.size && (!draft || draft.isActive || draft.deletedAt || draft.type !== 'GENERAL' ||
          (draft.supplierProductId != null && draft.supplierProductId !== id) ||
          (draft.supplierSku?.trim() && draft.supplierSku.trim() !== sku))) ||
          (!draft && localSlugs.has(slug))) {
        skipped.identity++
        continue
      }

      const cost = positiveNumber(product.wholesale_price)
      const price = positiveNumber(product.mrp_price)
      if (!cost || price <= cost) {
        skipped.price++
        continue
      }
      const image = getCatalogImage(product.pictures)
      if (!image) {
        skipped.image++
        continue
      }
      const labels = typeof product.product_categories === 'string'
        ? product.product_categories.split(',').map(value => value.trim()).filter(Boolean) : []
      const categoryId = draft?.categoryId
        ?? [...labels].reverse().map(label => mapped.get(label.toLowerCase())).find(value => value && categoryIds.has(value))
        ?? fallback?.id
      if (!categoryId || !categoryIds.has(categoryId)) {
        skipped.category++
        continue
      }
      if (draft) {
        drafts.push({ id: draft.id, oldId: draft.supplierProductId, oldSku: draft.supplierSku, supplierId: id, sku, stock: product.stock, cost, price, image })
      } else {
        creates.push({
          type: 'GENERAL', slug, name, categoryId, supplierProductId: id, supplierSku: sku,
          sourceCategoryName: labels.at(-1) ?? null, brandName: typeof product.product_brands === 'string' ? product.product_brands : null,
          imageUrl: image, stockQuantity: product.stock, inStock: true, purchasePrice: cost,
          sellingPrice: price, mrp: price, isActive: true,
        })
        localSlugs.add(slug)
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      const publishedDrafts = await tx.$executeRaw`
        UPDATE "Product" AS product
        SET "isActive" = true, "inStock" = true, "stockQuantity" = draft.stock,
            "supplierProductId" = draft."supplierId", "supplierSku" = draft.sku,
            "purchasePrice" = draft.cost, "sellingPrice" = draft.price, "mrp" = draft.price,
            "imageUrl" = draft.image, "updatedAt" = CURRENT_TIMESTAMP
        FROM jsonb_to_recordset(${JSON.stringify(drafts)}::jsonb)
          AS draft(id text, "oldId" integer, "oldSku" text, "supplierId" integer, sku text, stock integer, cost double precision, price double precision, image text)
        WHERE product.id = draft.id AND product."deletedAt" IS NULL AND NOT product."isActive"
          AND product."supplierProductId" IS NOT DISTINCT FROM draft."oldId"
          AND product."supplierSku" IS NOT DISTINCT FROM draft."oldSku"
      `
      const created = await tx.product.createMany({ data: creates, skipDuplicates: true })
      return { publishedDrafts, created: created.count }
    }, { timeout: 30000 })

    invalidateSearchIndex()
    revalidatePath('/', 'layout')
    return NextResponse.json({ ...result, alreadyPublished, skipped })
  } catch (error) {
    console.error('Azan publication failed:', error)
    return NextResponse.json({ error: 'Could not publish in-stock Azan products' }, { status: 500 })
  }
}
