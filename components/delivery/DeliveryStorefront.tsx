import Link from 'next/link'
import type { Metadata } from 'next'
import { unstable_cache } from 'next/cache'
import { ChevronRight, Truck, MapPin, Clock3 } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { serializeJsonLd } from '@/lib/serialize-json-ld'
import { deliveryEstimate, type DeliveryLocation } from '@/lib/delivery-location'
import { selectDeliveryOffers } from '@/lib/delivery-offers'
import { DeliveryOffers, ShareDelivery } from './DeliveryOffers'

const site = 'https://halalzi.com'
const beauty = [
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
  'moisturizer',
  'sunscreen',
  'cleanser',
  'women-s-choice',
]

// All locations share the same inventory. Never cache an individual visitor's cart or address.
const catalog = unstable_cache(
  async () => {
    const where = {
      isActive: true,
      deletedAt: null,
      inStock: true,
      stockQuantity: { gt: 0 },
      sellingPrice: { gt: 0 },
      imageUrl: { not: null },
      type: 'GENERAL' as const,
      medicine: null,
      variants: { none: { isActive: true } },
      category: {
        isActive: true,
        isMedicineCategory: false,
        OR: [
          { slug: { in: beauty } },
          { parentCategory: { isActive: true, isMedicineCategory: false, slug: { in: beauty } } },
        ],
      },
    }
    const select = {
      id: true,
      slug: true,
      name: true,
      imageUrl: true,
      brandName: true,
      popularityScore: true,
      stockQuantity: true,
      sizeLabel: true,
      sellingPrice: true,
      mrp: true,
      discountPercentage: true,
      isFlashSale: true,
      flashSalePrice: true,
      flashSaleStart: true,
      flashSaleEnd: true,
      campaignPrice: true,
      campaignStart: true,
      campaignEnd: true,
      category: { select: { id: true, name: true, slug: true } },
    }
    const deals = await prisma.product.findMany({
      where: {
        ...where,
        OR: [
          {
            isFlashSale: true,
            flashSalePrice: { gt: 0 },
            AND: [
              { OR: [{ flashSaleStart: null }, { flashSaleStart: { lte: new Date() } }] },
              { OR: [{ flashSaleEnd: null }, { flashSaleEnd: { gt: new Date() } }] },
            ],
          },
          { mrp: { gt: prisma.product.fields.sellingPrice } },
        ],
      },
      select,
      orderBy: [{ isFlashSale: 'desc' }, { popularityScore: 'desc' }, { id: 'asc' }],
      take: 200,
    })
    const dhaka = new Date(Date.now() + 6 * 3600000)
    const month = dhaka.getUTCMonth() + 1
    const dayIndex = Math.floor(dhaka.getTime() / 86400000)
    const offers = selectDeliveryOffers(deals, month, dayIndex)
    if (offers.length === 7) return offers
    const extras = await prisma.product.findMany({
      where,
      select,
      orderBy: [{ popularityScore: 'desc' }, { stockQuantity: 'desc' }, { id: 'asc' }],
      take: 60,
    })
    return selectDeliveryOffers([...deals, ...extras], month, dayIndex)
  },
  ['delivery-beauty-v1'],
  { revalidate: 60 },
)

const rates = unstable_cache(
  async () => {
    const [zones, settings] = await Promise.all([
      prisma.zone.findMany({
        where: { isActive: true },
        select: {
          name: true,
          deliveryFee: true,
          deliveryCharge: true,
          deliveryDays: true,
        },
      }),
      prisma.cartPageSettings.findFirst({ select: { freeDeliveryThreshold: true } }),
    ])
    return { zones, threshold: settings?.freeDeliveryThreshold }
  },
  ['delivery-rates-v1'],
  { revalidate: 300 },
)

export function deliveryMetadata(location: DeliveryLocation | null): Metadata {
  if (!location) return {}
  const { title, description, path } = location
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      type: 'website',
      url: site + path,
      locale: 'bn_BD',
      images: [{ url: site + '/halalzi-beauty-hero.webp', alt: 'Halalzi বিউটি ও স্কিনকেয়ার' }],
    },
  }
}

export async function DeliveryStorefront({
  location,
  children,
}: {
  location: DeliveryLocation
  children?: React.ReactNode
}) {
  const [products, rate] = await Promise.all([
    catalog().catch(() => {
      console.error('[delivery] Catalog unavailable')
      return []
    }),
    rates().catch(() => {
      console.error('[delivery] Delivery rates unavailable')
      return null
    }),
  ])
  const { label, english, description, path, crumbs } = location
  const estimate = rate && deliveryEstimate(location, rate.zones)
  const structured = [
    {
      '@context': 'https://schema.org',
      '@type': 'Service',
      name: 'Halalzi Home Delivery in ' + english,
      url: site + path,
      description,
      provider: { '@type': 'Organization', name: 'Halalzi', url: site },
      areaServed: {
        '@type': 'Place',
        name: label,
        alternateName: english,
        containedInPlace: { '@type': 'Country', name: 'Bangladesh' },
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map((crumb, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: crumb.name,
        item: site + crumb.path,
      })),
    },
  ]
  return (
    <div lang="bn" className="min-h-screen bg-white text-store-ink [color-scheme:light]">
      <div className="mx-auto max-w-[1320px] px-3 pb-24 pt-4 sm:px-6 md:pt-6">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(structured) }}
        />
        <nav
          aria-label="ডেলিভারি এলাকা"
          className="flex flex-wrap items-center gap-1 text-sm text-purchase-muted"
        >
          {crumbs.slice(0, -1).map((c) => (
            <span key={c.path} className="inline-flex items-center gap-1">
              <Link href={c.path} prefetch={false} className="hover:underline">
                {c.name}
              </Link>
              <ChevronRight className="size-3" aria-hidden />
            </span>
          ))}
          <span aria-current="page">{crumbs.at(-1)?.name}</span>
        </nav>
        <div className="my-3 flex items-center justify-between gap-2 sm:my-4">
          <h1 className="flex items-center gap-2 text-xl font-bold leading-snug text-store-ink sm:text-3xl">
            <MapPin aria-hidden className="size-5 shrink-0 text-purchase sm:size-6" />
            {label} • হোম ডেলিভারি
          </h1>
          <ShareDelivery path={path} />
        </div>
        <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm font-medium text-purchase sm:text-base">
          {estimate && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <Truck aria-hidden className="size-4" />
                সাধারণ চার্জ ৳{estimate.fee.toLocaleString('bn-BD')}
              </span>
              {estimate.days && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock3 aria-hidden className="size-4" />
                  আনুমানিক {estimate.days}
                </span>
              )}
            </>
          )}
          {rate?.threshold && rate.threshold > 0 ? (
            <span>৳{rate.threshold.toLocaleString('bn-BD')} থেকে ফ্রি ডেলিভারি</span>
          ) : null}
          {!estimate && <span>ঠিকানা অনুযায়ী চেকআউটে চার্জ দেখুন</span>}
        </div>
        <DeliveryOffers key={path} products={products} />
        <section className="mt-8 border-t border-store-line py-6">
          <h2 className="mb-2 text-xl font-bold">{label} এলাকায় অর্ডার</h2>
          <p className="max-w-3xl leading-7 text-purchase-muted">
            চেকআউটে {location.districtBn} জেলা বেছে নিয়ে সঠিক ডেলিভারি জোন, এলাকা, রোড ও বাড়ির ঠিকানা লিখুন।
            {estimate && <> উপরের চার্জ {estimate.zone} জোনের জন্য।</>} অর্ডার নিশ্চিত করার আগে চূড়ান্ত চার্জ দেখে
            নিন।
          </p>
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-3 font-semibold text-purchase">
            <Link href="/category/face-care">ফেস কেয়ার</Link>
            <Link href="/category/lip-care">লিপ কেয়ার</Link>
            <Link href="/category/body-care">বডি কেয়ার</Link>
            <Link href="/category/hair-care">হেয়ার কেয়ার</Link>
          </div>
        </section>
        {children}
        <Link
          href="/delivery"
          className="mt-5 inline-block font-semibold text-purchase underline underline-offset-4"
        >
          সব জেলার ডেলিভারি তথ্য
        </Link>
      </div>
    </div>
  )
}

export function AreaLinks({ title, links }: { title: string; links: { path: string; name: string }[] }) {
  if (!links.length) return null
  return (
    <section className="mt-4 rounded-2xl border border-store-line bg-white p-4 sm:p-6">
      <h2 className="mb-3 text-xl font-bold">{title}</h2>
      <ul className="grid grid-cols-2 gap-x-4 sm:grid-cols-3 lg:grid-cols-4">
        {links.map(({ path, name }) => (
          <li key={path}>
            <Link
              href={path}
              prefetch={false}
              className="flex min-h-11 items-center justify-between gap-1 border-b border-store-line py-2 text-purchase hover:underline"
            >
              {name}
              <ChevronRight aria-hidden className="size-4 shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
