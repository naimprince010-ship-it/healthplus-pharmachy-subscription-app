import { revalidatePath } from 'next/cache'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { prismaWhereAzanCatalogProducts } from '@/lib/integrations/azan-catalog'
import { invalidateSearchIndex } from '@/lib/search-index'

export const maxDuration = 120

type SupplierRow = { id?: number; sku?: string; stock?: number; name?: string; pictures?: unknown }
type CatalogPage = { data?: SupplierRow[]; meta?: { total: number; last_page: number } }

async function readCatalog() {
  const appId = process.env.AZAN_WHOLESALE_APP_ID?.trim()
  const secret = process.env.AZAN_WHOLESALE_SECRET_KEY?.trim()
  if (!appId || !secret) throw new Error('Azan API credentials are missing')
  const headers = { 'App-ID': appId, 'Secret-Key': secret, Accept: 'application/json' }
  const base = new URL(process.env.AZAN_WHOLESALE_BASE_URL || 'https://api.azanwholesale.com')
  if (base.origin !== 'https://api.azanwholesale.com') {
    throw new Error('Stock reconciliation requires the Azan production catalog')
  }

  async function readPage(page: number): Promise<CatalogPage> {
    const url = new URL('/api/en/products/by-api', base)
    url.search = new URLSearchParams({ page: String(page), per_page: '500', selected_product: '0', sort_by: 'asc' }).toString()
    const response = await fetch(url, {
      headers,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) throw new Error(`Azan catalog page ${page} returned HTTP ${response.status}`)
    return response.json()
  }

  const first = await readPage(1)
  const total = first.meta?.total ?? 0
  const pages = first.meta?.last_page ?? 0
  if (!Number.isInteger(pages) || pages < 1 || pages > 300 || !total || !first.data?.length) {
    throw new Error('Azan did not return a paginated catalog')
  }

  const items = [...first.data]
  for (let page = 2; page <= pages; page += 4) {
    const batch = await Promise.all(Array.from({ length: Math.min(4, pages - page + 1) }, (_, offset) => readPage(page + offset)))
    for (const result of batch) {
      if (result.meta?.total !== total || result.meta.last_page !== pages || !result.data?.length) {
        throw new Error('Azan catalog changed while loading. Retry reconciliation.')
      }
      items.push(...result.data)
    }
  }
  if (items.length !== total || new Set(items.map(item => item.id)).size !== total) {
    throw new Error('Azan catalog returned missing or duplicate product IDs')
  }
  return items
}

export async function GET() {
  return reconcile('report')
}

export async function POST() {
  return reconcile('stock')
}

export async function PATCH() {
  return reconcile('images')
}

export async function PUT() {
  return reconcile('resolve')
}

function comparableName(name: string) {
  return name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

function getCatalogImage(pictures: unknown): string | undefined {
  if (!Array.isArray(pictures)) return
  return pictures.find((picture): picture is string => {
    if (typeof picture !== 'string') return false
    try {
      const url = new URL(picture)
      return url.origin === 'https://cdn.azanwholesale.com' && url.pathname.startsWith('/live/public/products/')
    } catch {
      return false
    }
  })
}

async function reconcile(mode: 'report' | 'stock' | 'images' | 'resolve') {
  const session = await auth()
  if (session?.user.role !== 'ADMIN') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  try {
    const supplier = await readCatalog()
    const byId = new Map(supplier.map(item => [item.id, item]))
    const bySku = new Map<string, SupplierRow | null>()
    for (const item of supplier) {
      const sku = String(item.sku ?? '').trim()
      if (sku) bySku.set(sku, bySku.has(sku) ? null : item)
    }

    const products = await prisma.product.findMany({
      where: mode === 'report'
        ? { deletedAt: null, OR: [{ supplierProductId: { not: null } }, prismaWhereAzanCatalogProducts()] }
        : { deletedAt: null, isActive: true, OR: [{ supplierProductId: { not: null } }, { supplierSku: { not: null } }] },
      select: { id: true, name: true, slug: true, supplierProductId: true, supplierSku: true, stockQuantity: true, inStock: true, imageUrl: true, isActive: true },
    })
    const adjustments: { id: string; stock: number }[] = []
    const imageUpdates: { id: string; image: string; previous: string | null }[] = []
    let missingImages = 0
    const unmatched = []
    const publishedInStock = new Set<number>()
    const sellableOnHalalzi = new Set<number>()
    const importedInStock = new Set<number>()
    let publishedListings = 0
    const resolutions: {
      id: string
      previousId: number | null
      previousSku: string | null
      productId: number | null
      sku: string | null
      stock: number | null
      image: string | null
    }[] = []
    const localSkuCounts = new Map<string, number>()
    if (mode === 'resolve') {
      for (const product of products) {
        const sku = product.supplierSku?.trim() || product.slug.match(/-([0-9]{8,14})$/)?.[1]
        if (sku) localSkuCounts.set(sku, (localSkuCounts.get(sku) ?? 0) + 1)
      }
    }

    for (const product of products) {
      const sku = product.supplierSku?.trim()
      let item = product.supplierProductId != null ? byId.get(product.supplierProductId) : bySku.get(sku ?? '')
      if (mode === 'report') {
        if (!sku && product.supplierProductId == null) {
          const slugSku = product.slug.match(/-([0-9]{8,14})$/)?.[1]
          const candidate = slugSku ? bySku.get(slugSku) : undefined
          if (candidate?.name && comparableName(product.name) === comparableName(candidate.name)) item = candidate
        }
        if (item?.id && (!sku || String(item.sku ?? '').trim() === sku) &&
          typeof item.stock === 'number' && Number.isInteger(item.stock) && item.stock > 0) {
          importedInStock.add(item.id)
          if (product.isActive) {
            publishedInStock.add(item.id)
            if (product.inStock && product.stockQuantity > 0) sellableOnHalalzi.add(item.id)
          }
        }
        if (!product.isActive) continue
        publishedListings++
      }
      if (mode === 'images') {
        const current = product.imageUrl
        if (current?.trim() && !/^https?:\/\/euadmin\.eurasiasupplies\.com\//i.test(current)) continue
        const image = item && (!sku || String(item.sku ?? '').trim() === sku)
          ? getCatalogImage(item.pictures)
          : undefined
        if (image) imageUpdates.push({ id: product.id, image, previous: current })
        else missingImages++
        continue
      }
      const reason = !item
        ? product.supplierProductId != null
          ? 'Supplier product ID missing'
          : 'SKU missing or duplicated'
        : sku && String(item.sku ?? '').trim() !== sku
          ? 'Supplier product ID and SKU disagree'
          : item.stock == null || !Number.isInteger(item.stock) || item.stock < 0
            ? 'Supplier stock invalid'
            : null
      if (reason || item?.stock == null) {
        if (mode === 'resolve') {
          const candidateSku = sku || product.slug.match(/-([0-9]{8,14})$/)?.[1]
          const candidate = candidateSku ? bySku.get(candidateSku) : undefined
          const name = comparableName(product.name)
          const image = getCatalogImage(candidate?.pictures)
          const verified = candidateSku && localSkuCounts.get(candidateSku) === 1 && candidate?.id &&
            candidate.name && name && name === comparableName(candidate.name) && candidate.stock != null &&
            Number.isInteger(candidate.stock) && candidate.stock >= 0 && image
            ? { productId: candidate.id, sku: candidateSku, stock: candidate.stock, image }
            : { productId: null, sku: null, stock: null, image: null }
          resolutions.push({
            id: product.id,
            previousId: product.supplierProductId,
            previousSku: product.supplierSku,
            ...verified,
          })
        }
        unmatched.push({ name: product.name, slug: product.slug, sku, supplierProductId: product.supplierProductId, stock: product.stockQuantity, reason })
        continue
      }

      if (product.stockQuantity > item.stock || (item.stock === 0 && product.inStock)) {
        adjustments.push({ id: product.id, stock: item.stock })
      }
    }

    if (mode === 'images') {
      const updated = await prisma.$executeRaw`
        UPDATE "Product" AS product
        SET "imageUrl" = supplier.image, "updatedAt" = CURRENT_TIMESTAMP
        FROM jsonb_to_recordset(${JSON.stringify(imageUpdates)}::jsonb) AS supplier(id text, image text, previous text)
        WHERE product.id = supplier.id
          AND product."deletedAt" IS NULL
          AND product."isActive"
          AND product."imageUrl" IS NOT DISTINCT FROM supplier.previous
      `
      invalidateSearchIndex()
      revalidatePath('/', 'layout')
      return NextResponse.json({ checked: products.length, unmatched: missingImages, updated })
    }

    if (mode === 'resolve') {
      const changed = await prisma.$queryRaw<{ isActive: boolean }[]>`
        UPDATE "Product" AS product
        SET "supplierProductId" = COALESCE(match."productId", product."supplierProductId"),
            "supplierSku" = COALESCE(match.sku, product."supplierSku"),
            "stockQuantity" = CASE WHEN match.stock IS NULL THEN product."stockQuantity" ELSE LEAST(product."stockQuantity", match.stock) END,
            "inStock" = CASE WHEN match.stock = 0 THEN false ELSE product."inStock" END,
            "imageUrl" = COALESCE(match.image, product."imageUrl"),
            "isActive" = match."productId" IS NOT NULL,
            "updatedAt" = CURRENT_TIMESTAMP
        FROM jsonb_to_recordset(${JSON.stringify(resolutions)}::jsonb)
          AS match(id text, "previousId" integer, "previousSku" text, "productId" integer, sku text, stock integer, image text)
        WHERE product.id = match.id
          AND product."deletedAt" IS NULL
          AND product."isActive"
          AND product."supplierProductId" IS NOT DISTINCT FROM match."previousId"
          AND product."supplierSku" IS NOT DISTINCT FROM match."previousSku"
        RETURNING product."isActive"
      `
      invalidateSearchIndex()
      revalidatePath('/', 'layout')
      const repaired = changed.filter(product => product.isActive).length
      return NextResponse.json({ reviewed: resolutions.length, repaired, unpublished: changed.length - repaired })
    }

    if (mode === 'report') {
      const supplierInStock = supplier.filter(item => typeof item.stock === 'number' && Number.isInteger(item.stock) && item.stock > 0).length
      return NextResponse.json({
        checked: publishedListings,
        unmatched,
        availability: {
          supplierTotal: supplier.length,
          supplierInStock,
          publishedInStock: publishedInStock.size,
          sellableOnHalalzi: sellableOnHalalzi.size,
          notPublished: supplierInStock - publishedInStock.size,
          draftOnly: importedInStock.size - publishedInStock.size,
          noVerifiedLocalMatch: supplierInStock - importedInStock.size,
        },
      })
    }

    const changed = await prisma.$queryRaw<{ stockQuantity: number }[]>`
      UPDATE "Product" AS product
      SET "stockQuantity" = supplier.stock,
          "inStock" = CASE WHEN supplier.stock = 0 THEN false ELSE product."inStock" END,
          "updatedAt" = CURRENT_TIMESTAMP
      FROM jsonb_to_recordset(${JSON.stringify(adjustments)}::jsonb) AS supplier(id text, stock integer)
      WHERE product.id = supplier.id
        AND product."deletedAt" IS NULL
        AND product."isActive"
        AND (product."stockQuantity" > supplier.stock OR (supplier.stock = 0 AND product."inStock"))
      RETURNING product."stockQuantity"
    `
    const updated = changed.length
    const outOfStock = changed.filter(product => product.stockQuantity === 0).length

    invalidateSearchIndex()
    revalidatePath('/', 'layout')
    return NextResponse.json({ checked: products.length, unmatched: unmatched.length, updated, outOfStock })
  } catch (error) {
    const operation = mode === 'resolve' ? 'Azan listing repair' : mode === 'images' ? 'Azan image refresh' : 'Azan stock reconciliation'
    const message = error instanceof Error ? error.message : `${operation} failed`
    console.error(operation + ' failed:', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
