import Link from 'next/link'
import { ProductCard } from '@/components/ProductCard'
import { collectionNames, collectionUrl, isCollection, skinCollectionUrl, skinTypes } from '@/lib/home-collections'
import { getHomeCollection } from '@/lib/home-page-data'
import { isGroceryShopEnabled } from '@/lib/site-features'
import { Suspense } from 'react'
import { MobileShopServer } from '@/components/MobileShopServer'
import { MAIN_CONTAINER_WITH_SIDEBAR } from '@/lib/layout'
import { ProductsContentClient } from './ProductsContentClient'

/** Avoid SSG that hits Prisma when DB is mid-migration; also keeps catalog fresh. */
export const dynamic = 'force-dynamic'

function ProductsDesktopSkeleton() {
  return (
    <div className="w-full bg-gray-50 py-6" aria-busy aria-label="পণ্য লোড হচ্ছে">
      <div className={`${MAIN_CONTAINER_WITH_SIDEBAR} animate-pulse`}>
        <aside className="hidden lg:block flex-shrink-0">
          <div className="sticky top-20 space-y-4 py-1">
            <div className="h-44 w-[240px] rounded-2xl bg-gray-200" />
          </div>
        </aside>
        <div className="min-w-0 px-2 sm:px-0">
          <div className="mb-6 h-10 max-w-md rounded-lg bg-gray-200" />
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-gray-100 bg-white p-3 shadow-sm">
                <div className="aspect-square w-full rounded-lg bg-gray-100" />
                <div className="mt-2 h-4 w-full rounded bg-gray-100" />
                <div className="mt-2 h-9 w-full rounded-lg bg-gray-100" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export default async function ProductsPage({ searchParams }: {
  searchParams: Promise<{ collection?: string; page?: string; skin?: string }>
}) {
  const { collection, page: param, skin: skinId } = await searchParams
  if (isCollection(collection) && (collection !== 'grocery' || isGroceryShopEnabled())) {
    const page = typeof param === 'string' && /^[1-9]\d{0,3}$/.test(param) ? Number(param) : 1
    const skin = collection === 'skincare' ? skinTypes.find(({ id }) => id === skinId) : undefined
    const { items, hasNext } = await getHomeCollection(collection, page, skin)
    const link = skin ? skinCollectionUrl(skin.id) : collectionUrl(collection)
    return (
      <section className="mx-auto max-w-6xl px-1 pt-4 pb-24 text-store-ink">
        <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm text-purchase">← হোম</Link>
        <h1 className="mb-4 text-2xl font-bold">
          {skin ? skin.label + ' ত্বকের জন্য পণ্য' : collectionNames[collection]}
        </h1>
        {items.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {items.map((item, index) => (
              <ProductCard key={item.id} product={item} variant="home" imagePriority={index < 2} />
            ))}
          </div>
        ) : (
          <p>এখন এই পাতায় পণ্য নেই। <Link className="text-purchase underline" href="/products">সব পণ্য দেখুন</Link></p>
        )}
        <nav aria-label="পণ্যের পাতা" className="mt-5 flex gap-5 text-purchase">
          {page > 1 && <Link className="py-3" href={link + '&page=' + (page - 1)}>← আগের পাতা</Link>}
          {hasNext && <Link className="ml-auto py-3" href={link + '&page=' + (page + 1)}>পরের পাতা →</Link>}
        </nav>
      </section>
    )
  }
  return (
    <>
      {/* Desktop View - shows traditional product grid with filters */}
      <div className="hidden lg:block">
        <Suspense fallback={<ProductsDesktopSkeleton />}>
          <ProductsContentClient />
        </Suspense>
      </div>

      {/* Mobile View - shows products organized by sidebar categories (server-rendered for instant loading) */}
      <div className="block lg:hidden">
        <MobileShopServer />
      </div>
    </>
  )
}
