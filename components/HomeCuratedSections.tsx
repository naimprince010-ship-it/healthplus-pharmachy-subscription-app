'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { collectionUrl, skinCollectionUrl, type Collection, type SkinType } from '@/lib/home-collections'
import { ArrowRight, Clock3, Zap } from 'lucide-react'
import { ProductCard, type ProductCardProps } from '@/components/ProductCard'
import type { CategoryIconKey } from '@/lib/category-icon-key'

export interface CuratedProduct extends ProductCardProps {
  soldPercentage?: number | null
}

export interface CuratedHomeData {
  flashSale: CuratedProduct[]
  flashSaleEndsAt: string | null
  serverNow: string
  skinTypes: Array<Pick<SkinType, 'id' | 'label'> & { count: number }>
  bestSellers: Partial<Record<CategoryIconKey, CuratedProduct[]>>
  bestSellerTitle: 'সবচেয়ে বেশি বিক্রি' | 'নতুন এসেছে'
  grocery: CuratedProduct[]
  brands: Array<{ id: string; name: string; slug: string; logoUrl: string | null }>
}

const TABS: Array<{ key: Collection; label: string }> = [
  { key: 'skincare', label: 'স্কিন কেয়ার' },
  { key: 'makeup', label: 'মেকআপ' },
  { key: 'hair', label: 'হেয়ার কেয়ার' },
  { key: 'fragrance', label: 'পারফিউম' },
]

export function ProductRow({ products, href, showSold = false, limit = 10, mobile = false }: {
  products: CuratedProduct[]
  href: string
  showSold?: boolean
  limit?: number
  mobile?: boolean
}) {
  if (mobile) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {products.slice(0, 4).map((product, index) => (
          <div className="flex min-w-0 flex-col" key={product.id}>
            <ProductCard product={product} variant="home" className="flex-1" imagePriority={showSold && index < 2} />
            {showSold && product.soldPercentage != null && (
              <p className="mt-1 text-center text-xs text-offer">{product.soldPercentage}% বিক্রি হয়েছে</p>
            )}
          </div>
        ))}
      </div>
    )
  }
  return <div className="scrollbar-hide -mx-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-4 md:gap-4 md:overflow-visible md:px-0 lg:grid-cols-5">
    {products.slice(0, limit).map((product, index) => <div key={product.id} className="w-[150px] flex-shrink-0 snap-start md:w-auto">
      <ProductCard product={product} variant="compact" className="h-full" imagePriority={index < 5} />
      {showSold && product.soldPercentage != null && <div className="mt-2 px-1">
        <div className="mb-1 text-[11px] font-semibold text-[#9A3412]">{product.soldPercentage}% বিক্রি হয়ে গেছে</div>
        <div className="h-1.5 overflow-hidden rounded-full bg-orange-100"><div className="h-full rounded-full bg-offer" style={{ width: `${product.soldPercentage}%` }} /></div>
      </div>}
    </div>)}
    <Link href={href} className="flex min-h-44 w-[120px] shrink-0 snap-start items-center justify-center rounded-2xl border border-store-line bg-white px-3 text-center text-sm font-bold text-purchase md:hidden">সব দেখুন →</Link>
  </div>
}

export function SectionHeader({ title, subtitle, href }: { title: string; subtitle?: string | null; href?: string }) {
  return <div className="mb-2 flex min-h-11 items-center justify-between gap-3 lg:mb-[14px] lg:items-start">
    <div className="min-w-0"><h2 className="font-display text-[22px] font-bold leading-tight text-purchase-hover">{title}</h2>{subtitle && <p className="mt-1 text-[13px] text-purchase-muted">{subtitle}</p>}</div>
    {href && <Link href={href} className="inline-flex min-h-11 shrink-0 items-center justify-center px-2 text-sm font-bold text-purchase">সব দেখুন →</Link>}
  </div>
}

function FlashCountdown({ endsAt, serverNow }: { endsAt: Date | string; serverNow: Date | string }) {
  const target = useMemo(() => new Date(endsAt).getTime(), [endsAt])
  const serverTimestamp = useMemo(() => new Date(serverNow).getTime(), [serverNow])
  const [remaining, setRemaining] = useState(() => Math.max(0, target - serverTimestamp))
  useEffect(() => {
    const storageKey = 'halalzi-flash-sale-end'
    const storedTarget = Number(window.sessionStorage.getItem(storageKey))
    const effectiveTarget = storedTarget > Date.now() ? Math.min(target, storedTarget) : target
    window.sessionStorage.setItem(storageKey, String(effectiveTarget))
    const serverRemaining = Math.max(0, target - serverTimestamp)
    const clientRemaining = Math.max(0, effectiveTarget - Date.now())
    const initialRemaining = Math.min(serverRemaining, clientRemaining)
    const startedAt = performance.now()
    const tick = () => {
      const next = Math.max(0, initialRemaining - (performance.now() - startedAt))
      setRemaining((previous) => Math.min(previous, next))
    }
    tick()
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [serverTimestamp, target])
  if (remaining === 0) return null
  const formatted = [Math.floor(remaining / 3_600_000), Math.floor((remaining % 3_600_000) / 60_000), Math.floor((remaining % 60_000) / 1000)].map((value) => String(value).padStart(2, '0')).join(':')
  const accessibleEndTime = new Intl.DateTimeFormat('bn-BD', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Dhaka',
  }).format(new Date(endsAt))
  return <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-bold tabular-nums text-offer"><Clock3 className="h-3.5 w-3.5" aria-hidden /><span className="sr-only">অফার শেষ হবে {accessibleEndTime}</span><span aria-hidden>{formatted}</span></span>
}

export function FlashSaleHomeSection({ products, endsAt, serverNow, mobile }: { products: CuratedProduct[]; endsAt: string | null; serverNow: string; mobile?: boolean }) {
  if (!products.length) return null
  if (mobile) return (
    <section className="border-t border-store-line pt-1">
      <div className="mb-2 flex min-h-11 flex-wrap items-center gap-x-2">
        <h2 className="flex items-center gap-1 text-[20px] font-bold text-store-ink">
          <Zap aria-hidden size={19} className="fill-offer text-offer" />ফ্ল্যাশ সেল
        </h2>
        {endsAt && <div className="rounded-lg bg-orange-50 px-2 py-1 [&>span]:bg-transparent [&>span]:p-0">
          <FlashCountdown key={endsAt} endsAt={endsAt} serverNow={serverNow} />
        </div>}
        <Link href="/flash-sale" className="ml-auto inline-flex min-h-11 items-center text-[13px] font-semibold text-purchase">সব দেখুন →</Link>
      </div>
      <ProductRow products={products} href="/flash-sale" showSold mobile />
    </section>
  )
  return <section className="mx-4 my-5 rounded-[20px] bg-orange-50 p-5 md:mx-0">
    <div className="mb-[14px] grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 md:flex md:items-center">
      <h2 className="font-display text-[22px] font-bold leading-tight text-purchase-hover">ফ্ল্যাশ সেল</h2>
      {endsAt && <FlashCountdown endsAt={endsAt} serverNow={serverNow} />}
      <Link href="/flash-sale" className="col-span-2 inline-flex min-h-11 items-center justify-center justify-self-end px-2 text-sm font-bold text-purchase md:ml-auto">সব দেখুন →</Link>
    </div>
    <ProductRow products={products} href="/flash-sale" showSold limit={5} />
  </section>
}

const skinBackgrounds = {
  dry: 'bg-[#fff0e3]',
  sensitive: 'bg-[#fcecef]',
  acne: 'bg-[#e6f5eb]',
  oily: 'bg-[#e8f4ff]',
  combination: 'bg-[#f2eefa]',
} satisfies Record<SkinType['id'], string>

export function SkinTypeHomeSection({ skinTypes, mobile }: { skinTypes: CuratedHomeData['skinTypes']; mobile?: boolean }) {
  if (skinTypes.length < 3) return null
  const layout = skinTypes.length === 3 ? 'grid grid-cols-3'
    : 'scrollbar-hide flex snap-x snap-mandatory overflow-x-auto sm:grid sm:auto-cols-fr sm:grid-flow-col sm:overflow-visible'

  return (
    <section className={mobile ? undefined : 'py-5'}>
      <h2 className="mb-3 font-display text-xl font-bold text-store-ink lg:text-[22px]">
        ত্বকের ধরন অনুযায়ী খুঁজুন
      </h2>
      <div className={`${layout} gap-2 sm:gap-3 lg:gap-4`}>
        {skinTypes.map(({ id, label, count }) => (
          <Link
            key={id}
            href={skinCollectionUrl(id)}
            prefetch={false}
            aria-label={`${label} ত্বকের জন্য ${count.toLocaleString('bn-BD')}টি পণ্য দেখুন`}
            className={`@container group min-w-0 shrink-0 basis-[30%] snap-start overflow-hidden rounded-2xl text-store-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-purchase ${skinBackgrounds[id]}`}
          >
            <span className="flex h-full flex-col @[248px]:flex-row-reverse">
              <Image
                src={`/skin-types/${id}.webp`}
                alt=""
                width={540}
                height={540}
                unoptimized
                className="aspect-[1.08] h-auto w-full object-cover @[248px]:aspect-square @[248px]:w-1/2 @[248px]:[mask-image:linear-gradient(to_right,transparent,black_24%)]"
              />
              <span className="flex flex-1 flex-col items-center justify-center gap-1 px-1 py-2.5 @[148px]:py-3 @[248px]:items-start @[248px]:gap-2 @[248px]:pl-4">
                <span className="text-[15px] font-semibold leading-tight @[110px]:text-base @[148px]:text-lg @[248px]:text-[22px]">{label}</span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-purchase group-hover:underline @[148px]:text-sm">
                  <span>
                    <span className="hidden @[112px]:inline">{count.toLocaleString('bn-BD')}টি </span>
                    পণ্য দেখুন
                  </span>
                  <ArrowRight aria-hidden className="size-3.5 shrink-0 motion-safe:transition-transform group-hover:translate-x-0.5 @[148px]:size-4" />
                </span>
              </span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}

export function BestSellerHomeSection({ groups, title, mobile }: { groups: CuratedHomeData['bestSellers']; title: CuratedHomeData['bestSellerTitle']; mobile?: boolean }) {
  const availableTabs = TABS.filter((tab) => (groups[tab.key]?.length ?? 0) > 0)
  const [active, setActive] = useState<CategoryIconKey>(availableTabs[0]?.key ?? 'skincare')
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([])
  if (!availableTabs.length) return null
  const selectedIndex = Math.max(0, availableTabs.findIndex((tab) => tab.key === active))
  const selected = availableTabs[selectedIndex]
  const products = groups[selected.key] ?? []
  const selectTab = (index: number) => {
    const next = (index + availableTabs.length) % availableTabs.length
    setActive(availableTabs[next].key)
    buttonRefs.current[next]?.focus()
  }
  const href = mobile ? collectionUrl(selected.key) : '/products'
  const id = mobile ? 'mobile-best' : 'best'
  return <section className={mobile ? '' : 'bg-white px-4 py-5 md:px-0'}>
    <SectionHeader title={title} href={href} />
    <div role="tablist" aria-label={`${title} ক্যাটাগরি`} className={mobile ? 'mb-3 flex flex-wrap gap-1' : 'scrollbar-hide mb-[14px] flex snap-x snap-mandatory gap-2 overflow-x-auto'}>
      {availableTabs.map((tab, index) => <button ref={(node) => { buttonRefs.current[index] = node }} key={tab.key} id={`${id}-tab-${tab.key}`} type="button" role="tab" aria-selected={active === tab.key} aria-controls={`${id}-panel-${tab.key}`} tabIndex={active === tab.key ? 0 : -1} onClick={() => setActive(tab.key)} onKeyDown={(event) => {
        if (event.key === 'ArrowRight') { event.preventDefault(); selectTab(index + 1) }
        if (event.key === 'ArrowLeft') { event.preventDefault(); selectTab(index - 1) }
        if (event.key === 'Home') { event.preventDefault(); selectTab(0) }
        if (event.key === 'End') { event.preventDefault(); selectTab(availableTabs.length - 1) }
      }} className={`min-h-11 shrink-0 snap-start rounded-full ${mobile ? "grow px-2 text-xs" : "px-4 text-sm"} font-bold ${active === tab.key ? 'bg-purchase text-white' : 'border border-store-line bg-white text-purchase-hover'}`}>{tab.label}</button>)}
    </div>
    <div role="tabpanel" id={`${id}-panel-${selected.key}`} aria-labelledby={`${id}-tab-${selected.key}`}><ProductRow products={products} href={href} mobile={mobile} /></div>
  </section>
}

export function GroceryHomeSection({ products, mobile }: { products: CuratedProduct[]; mobile?: boolean }) {
  if (!products.length) return null
  if (mobile) return <section>
    <SectionHeader title="দৈনন্দিন বাজার" href={collectionUrl('grocery')} />
    <ProductRow products={products} href={collectionUrl('grocery')} mobile />
  </section>
  return <section className="mx-4 my-5 rounded-[20px] bg-purchase-soft p-5 md:mx-0"><SectionHeader title="দৈনন্দিন বাজার" href="/products?category=grocery" /><ProductRow products={products} href="/products?category=grocery" /></section>
}

export function PopularBrandsSection({ brands }: { brands: CuratedHomeData['brands'] }) {
  if (brands.length < 4) return null
  return <section className="bg-white px-4 py-6 md:px-0">
    <SectionHeader title="জনপ্রিয় ব্র্যান্ড" />
    <div className="scrollbar-hide flex snap-x snap-mandatory gap-3 overflow-x-auto lg:grid lg:grid-cols-4 xl:grid-cols-8 lg:overflow-visible">
      {brands.map((brand) => <Link key={brand.id} href={`/manufacturer/${brand.slug}`} className="flex h-[72px] w-40 shrink-0 snap-start items-center justify-center rounded-[14px] border border-slate-100 bg-white p-3 text-center shadow-sm lg:w-auto">
        {brand.logoUrl ? <span className="relative h-10 w-full"><Image src={brand.logoUrl} alt={brand.name} fill sizes="160px" className="object-contain" /></span> : <span className="line-clamp-2 font-display text-base font-bold text-purchase-hover">{brand.name}</span>}
      </Link>)}
    </div>
  </section>
}
