import { prisma } from '@/lib/prisma'
import { resolveFacebookImageUrl } from '@/lib/facebook-marketing'
import { getEffectivePrices } from '@/lib/pricing'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

const categories = [
  'face-care',
  'body-care',
  'hair-care',
  'lip-care',
  'skin-care',
  'beauty-care',
  'fragrance',
  'makeup',
  'serum',
  'cosmetics',
  'grocery',
  'groceries',
  'food',
  'snacks',
  'breakfast',
  'bakery',
  'chocolate',
  'beverages',
  'fruits',
  'vegetables',
  'spices',
  'cooking-essentials',
]

function xml(value: string) {
  return value
    .replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

export async function GET() {
  const site = process.env.NEXT_PUBLIC_SITE_URL || 'https://halalzi.com'
  const batchSize = 150
  let after: string | undefined
  let first = true
  const encoder = new TextEncoder()
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const products = await prisma.product.findMany({
        where: {
          ...(after ? { id: { gt: after } } : {}),
          type: 'GENERAL',
          isActive: true,
          deletedAt: null,
          medicine: null,
          sellingPrice: { gt: 0 },
          imageUrl: { not: null },
          category: {
            isActive: true,
            isMedicineCategory: false,
            OR: [
              { slug: { in: categories } },
              {
                parentCategory: {
                  isActive: true,
                  isMedicineCategory: false,
                  slug: { in: categories },
                },
              },
            ],
          },
        },
        orderBy: { id: 'asc' },
        take: batchSize,
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          brandName: true,
          imageUrl: true,
          stockQuantity: true,
          sellingPrice: true,
          mrp: true,
          discountPercentage: true,
          campaignPrice: true,
          campaignStart: true,
          campaignEnd: true,
          isFlashSale: true,
          flashSalePrice: true,
          flashSaleStart: true,
          flashSaleEnd: true,
        },
      })
      let chunk = first
        ? '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>Halalzi Beauty and Grocery</title><link>' +
          xml(site) +
          '</link><description>Halalzi beauty and grocery products</description>'
        : ''
      first = false
      for (const p of products) {
        const photo = resolveFacebookImageUrl(p.imageUrl, site)
        const price = getEffectivePrices(p).price
        if (
          !photo ||
          !p.name.trim() ||
          !p.slug.trim() ||
          price <= 0 ||
          /\b(tretinoin|adapalene|hydroquinone|clobetasol|minoxidil)\b/i.test(p.name)
        )
          continue
        const fields = {
          id: p.id,
          title: p.name,
          description: (p.description || p.name).replace(/<[^>]*>/g, '').slice(0, 5000) || p.name,
          link: new URL('/products/' + encodeURIComponent(p.slug), site).href,
          image_link: photo,
          brand: p.brandName || 'Halalzi',
          price: price.toFixed(2) + ' BDT',
          availability: p.stockQuantity > 0 ? 'in stock' : 'out of stock',
          condition: 'new',
        }
        chunk +=
          '<item>' +
          Object.entries(fields)
            .map(([tag, value]) => '<g:' + tag + '>' + xml(value) + '</g:' + tag + '>')
            .join('') +
          '</item>\n'
      }
      after = products.at(-1)?.id
      const done = products.length < batchSize
      if (done) chunk += '</channel></rss>'
      controller.enqueue(encoder.encode(chunk))
      if (done) controller.close()
    },
  })
  return new Response(body, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=60',
    },
  })
}
