import { NextRequest, NextResponse } from 'next/server'
import { getSearchProvider } from '@/lib/search/providers'
import { resolveMediaUrlAbsolute } from '@/lib/media-url'

import { withSearchTiming } from '@/lib/search/timing'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const supplierNameToSku = new Map([
  ['vaseline healthy bright daily brightening serum in lotion 725ml', '8901030913013'],
])

export function GET(request: NextRequest) {
  return withSearchTiming(() => search(request))
}

async function search(request: NextRequest) {
  try {
    const searchProvider = getSearchProvider()
    const { searchParams } = new URL(request.url)
    const q = (searchParams.get('q') || '').trim()
    const limitParam = Number(searchParams.get('limit') ?? '40')
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 40) : 40
    const mode = searchParams.get('mode') || 'full'

    if (!q) {
      if (mode === 'suggestions') {
        return NextResponse.json({ items: [], query: q })
      }
      const { products } = await searchProvider.getTopProducts(limit)
      const topProducts = products.slice(0, limit)
      return NextResponse.json({
        products: topProducts.map((item) => formatProduct(item, request.url)),
        items: topProducts.slice(0, 10).map((item) => formatSuggestion(item, request.url)),
        query: q,
        count: topProducts.length,
      })
    }

    if (q.length === 1) {
      const prefixResults = await searchProvider.searchProductsByPrefix(q, limit)
      if (mode === 'suggestions') {
        const items = prefixResults.slice(0, Math.min(limit, 10)).map((r) => formatSuggestion(r.item, request.url))
        return NextResponse.json({
          items,
          query: q,
          count: items.length,
        })
      }

      const products = prefixResults.map((r) => formatProduct(r.item, request.url))
      const items = prefixResults.slice(0, 10).map((r) => formatSuggestion(r.item, request.url))
      return NextResponse.json({
        products,
        items,
        query: q,
        count: products.length,
      })
    }

    const normalizedQuery = q.toLowerCase().replace(/\s+/g, ' ').replace(/\b725 ml\b/g, '725ml')
    const sku = supplierNameToSku.get(normalizedQuery)
    const skuResults = sku ? await searchProvider.searchProducts(sku, limit) : []
    const exactSkuResults = skuResults.filter(({ item }) => item.slug.endsWith('-' + sku))
    const results = exactSkuResults.length > 0
      ? exactSkuResults
      : await searchProvider.searchProducts(q, limit)

    if (mode === 'suggestions') {
      const items = results.slice(0, Math.min(limit, 10)).map((r) => formatSuggestion(r.item, request.url))
      return NextResponse.json({
        items,
        query: q,
        count: items.length,
      })
    }

    const products = results.map((r) => formatProduct(r.item, request.url))
    const items = results.slice(0, 10).map((r) => formatSuggestion(r.item, request.url))

    // Check if the results come from a fuzzy match
    const isFuzzy = results.some(r => r.isFuzzyMatch)
    const correctedQuery = isFuzzy ? results[0].correctedQuery : undefined

    return NextResponse.json({
      products,
      items,
      query: q,
      count: products.length,
      isFuzzy,
      correctedQuery,
    })
  } catch (error) {
    console.error('Search API error:', error)
    return NextResponse.json(
      { error: 'Search failed', products: [], items: [] },
      { status: 500 }
    )
  }
}

interface SearchableItem {
  id: string
  type: string
  name: string
  slug: string
  brandName: string | null
  categoryName: string
  categorySlug: string
  description: string | null
  sellingPrice: number
  mrp: number | null
  stockQuantity: number
  imageUrl: string | null
  discountPercentage: number | null
  isMedicine: boolean
  medicineId: string | null
  href: string
  sizeLabel: string | null
  packSize: string | null
}

function formatProduct(p: SearchableItem, siteOrigin: string) {
  return {
    id: p.id,
    type: p.type,
    name: p.name,
    slug: p.slug,
    brandName: p.brandName,
    description: p.description,
    sellingPrice: p.sellingPrice,
    mrp: p.mrp,
    stockQuantity: p.stockQuantity,
    imageUrl: resolveMediaUrlAbsolute(p.imageUrl, siteOrigin),
    discountPercentage: p.discountPercentage,
    sizeLabel: p.sizeLabel ?? null,
    packSize: p.packSize ?? null,
    category: {
      name: p.categoryName,
      slug: p.categorySlug,
    },
    href: p.href,
    cartInfo: {
      kind: p.isMedicine ? 'medicine' : 'product',
      productId: p.id,
      medicineId: p.medicineId,
    },
    isMedicine: p.isMedicine,
  }
}

function formatSuggestion(p: SearchableItem, siteOrigin: string) {
  return {
    id: p.id,
    name: p.name,
    imageUrl: resolveMediaUrlAbsolute(p.imageUrl, siteOrigin),
    price: p.sellingPrice,
    manufacturer: p.brandName,
    slug: p.slug,
    href: p.href,
    sizeLabel: p.sizeLabel,
  }
}
