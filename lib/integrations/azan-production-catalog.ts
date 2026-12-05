type SupplierRow = { id?: number; sku?: string; stock?: number; name?: string; pictures?: unknown; wholesale_price?: unknown; mrp_price?: unknown; product_categories?: unknown; product_brands?: unknown }
type CatalogPage = { data?: SupplierRow[]; meta?: { total: number; last_page: number } }

export async function readCatalog() {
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

export function getCatalogImage(pictures: unknown): string | undefined {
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
