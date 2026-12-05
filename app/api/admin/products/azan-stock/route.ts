import { revalidatePath } from 'next/cache'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { invalidateSearchIndex } from '@/lib/search-index'

export const maxDuration = 120

type SupplierRow = { id?: number; sku?: string; stock?: number; pictures?: unknown }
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

async function reconcile(mode: 'report' | 'stock' | 'images') {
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
      where: { deletedAt: null, isActive: true, OR: [{ supplierProductId: { not: null } }, { supplierSku: { not: null } }] },
      select: { id: true, name: true, slug: true, supplierProductId: true, supplierSku: true, stockQuantity: true, inStock: true, imageUrl: true },
    })
    const adjustments: { id: string; stock: number }[] = []
    const imageUpdates: { id: string; image: string; previous: string | null }[] = []
    let missingImages = 0
    const unmatched = []
    for (const product of products) {
      const sku = product.supplierSku?.trim()
      const item = product.supplierProductId != null ? byId.get(product.supplierProductId) : bySku.get(sku ?? '')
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

    if (mode === 'report') return NextResponse.json({ checked: products.length, unmatched })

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
    const operation = mode === 'images' ? 'Azan image refresh' : 'Azan stock reconciliation'
    const message = error instanceof Error ? error.message : `${operation} failed`
    console.error(operation + ' failed:', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
