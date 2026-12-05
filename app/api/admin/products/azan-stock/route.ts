import { revalidatePath } from 'next/cache'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { invalidateSearchIndex } from '@/lib/search-index'

export const maxDuration = 120

type SupplierRow = { id?: number; sku?: string; stock?: number }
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

export async function POST() {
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
      select: { id: true, supplierProductId: true, supplierSku: true, stockQuantity: true, inStock: true },
    })
    const byStock = new Map<number, string[]>()
    let unmatched = 0
    for (const product of products) {
      const sku = product.supplierSku?.trim()
      const item = product.supplierProductId != null ? byId.get(product.supplierProductId) : bySku.get(sku ?? '')
      if (!item || (sku && String(item.sku ?? '').trim() !== sku) || item.stock == null || !Number.isInteger(item.stock) || item.stock < 0) {
        unmatched++
        continue
      }

      if (product.stockQuantity > item.stock || (item.stock === 0 && product.inStock)) {
        const ids = byStock.get(item.stock) ?? []
        ids.push(product.id)
        byStock.set(item.stock, ids)
      }
    }

    const { updated, outOfStock } = await prisma.$transaction(async (tx) => {
      let updated = 0
      let outOfStock = 0
      for (const [stock, ids] of byStock) {
        const result = await tx.product.updateMany({
          where: {
            id: { in: ids },
            deletedAt: null,
            isActive: true,
            OR: stock === 0 ? [{ stockQuantity: { gt: 0 } }, { inStock: true }] : [{ stockQuantity: { gt: stock } }],
          },
          data: { stockQuantity: stock, ...(stock === 0 ? { inStock: false } : {}) },
        })
        updated += result.count
        if (stock === 0) outOfStock += result.count
      }
      return { updated, outOfStock }
    }, { timeout: 30000 })

    invalidateSearchIndex()
    revalidatePath('/', 'layout')
    return NextResponse.json({ checked: products.length, unmatched, updated, outOfStock })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Azan stock reconciliation failed'
    console.error('Azan stock reconciliation failed:', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
