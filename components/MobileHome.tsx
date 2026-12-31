'use client'

import { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { collectionUrl } from '@/lib/home-collections'
import { ArrowRight, Check, Copy, ShieldCheck, Truck } from 'lucide-react'
import { HeroBannerSlider, type HeroBanner } from '@/components/HeroBannerSlider'
import type { ProductCardProps } from '@/components/ProductCard'
import { useCart } from '@/contexts/CartContext'
import type { HomeOffer } from '@/components/DesktopHome'
import { CategoryIconByKey } from '@/components/icons/CategoryPhotos'
import type { CategoryIconKey } from '@/lib/category-icon-key'
import {
  ProductRow,
  BestSellerHomeSection,
  FlashSaleHomeSection,
  GroceryHomeSection,
  PopularBrandsSection,
  SectionHeader,
  SkinTypeHomeSection,
  type CuratedHomeData,
} from '@/components/HomeCuratedSections'

interface HomeSection {
  section: { id: string; title: string; slug: string; badgeText: string | null; bgColor: string | null }
  products: ProductCardProps[]
}
interface MobileHomeProps {
  homeSections: HomeSection[]
  freeDeliveryThreshold: number | null
  curated: CuratedHomeData
}
const CATEGORY_GRID: Array<{ label: string; iconKey: CategoryIconKey; href: string }> = [
  { label: 'স্কিনকেয়ার', iconKey: 'skincare', href: collectionUrl('skincare') },
  { label: 'মেকআপ', iconKey: 'makeup', href: collectionUrl('makeup') },
  { label: 'হেয়ার কেয়ার', iconKey: 'hair', href: collectionUrl('hair') },
  { label: 'ফ্র্যাগরেন্স', iconKey: 'fragrance', href: collectionUrl('fragrance') },
  { label: 'বডি কেয়ার', iconKey: 'body', href: '/category/body-care' },
  { label: 'নারী যত্ন', iconKey: 'feminine', href: '/category/women-s-choice' },
  { label: 'গ্রোসারি', iconKey: 'grocery', href: collectionUrl('grocery') },
  { label: 'অফার', iconKey: 'deals', href: '/flash-sale' },
]

function MobileCategoryGrid({ grocery }: { grocery: boolean }) {
  return (
    <section
      aria-label="ক্যাটাগরি"
      className="grid grid-cols-4 gap-x-1 gap-y-3 py-4 [@media(max-height:600px)]:gap-y-2 [@media(max-height:600px)]:py-2 sm:grid-cols-8"
    >
      {CATEGORY_GRID.map((category) => {
        const cat =
          !grocery && category.iconKey === 'grocery'
            ? { label: 'সব পণ্য', iconKey: 'all' as const, href: '/products' }
            : category
        return (
          <Link
            key={cat.href}
            href={cat.href}
            className="flex min-w-0 flex-col items-center gap-1.5 text-center text-[13px] font-semibold leading-4 text-store-ink active:opacity-75"
          >
            <span className="rounded-full bg-white p-[2px] ring-1 ring-[#eadcd4]">
              <CategoryIconByKey iconKey={cat.iconKey} size={52} />
            </span>
            {cat.label}
          </Link>
        )
      })}
    </section>
  )
}

function MobileOfferHero({ offer }: { offer: HomeOffer | null }) {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'manual'>('idle')
  async function copy() {
    if (!offer) return
    try {
      await navigator.clipboard.writeText(offer.code)
      setCopyStatus('copied')
      window.setTimeout(() => setCopyStatus('idle'), 2000)
    } catch {
      setCopyStatus('manual')
    }
  }

  return (
    <section className="relative isolate flex min-h-[158px] items-center overflow-hidden rounded-[20px] bg-[#f9e5e0] [@media(max-height:600px)]:min-h-[140px] sm:min-h-[210px]">
      <div className="pointer-events-none absolute inset-y-0 right-0 -z-10 w-[59%] [mask-image:linear-gradient(to_right,transparent,#000_33%)] sm:w-[51%]">
        <Image
          src="/halalzi-beauty-hero.webp"
          alt=""
          unoptimized
          priority
          fill
          className="object-cover object-[54%_22%]"
        />
      </div>
      <div className="w-[55%] py-4 pl-4 [@media(max-height:600px)]:py-2 sm:pl-8">
        <h1 className="text-[clamp(21px,6.4vw,36px)] font-bold leading-[1.25] text-purchase-hover">
          {offer ? (
            <>
              প্রথম অর্ডারে
              <br />
              {offer.percentage}% ছাড়
            </>
          ) : (
            <>
              সৌন্দর্য হোক
              <br />
              নিজের মতো
            </>
          )}
        </h1>
        {offer && (
          <div className="mt-1 flex flex-wrap items-center gap-x-2 text-sm font-semibold text-store-ink">
            <span className="select-text break-all">{offer.code}</span>
            <button
              type="button"
              onClick={copy}
              aria-label="কুপন কোড কপি করুন"
              className="flex min-h-11 min-w-11 items-center justify-center gap-1 text-xs"
              aria-live="polite"
            >
              {copyStatus === 'copied' ? (
                <>
                  <Check size={16} /> কপি হয়েছে
                </>
              ) : copyStatus === 'manual' ? (
                'কোডটি চেপে ধরে কপি করুন'
              ) : (
                <>
                  <Copy size={16} /> কপি
                </>
              )}
            </button>
          </div>
        )}
        <Link
          href="/products"
          className={`inline-flex min-h-11 items-center gap-2 rounded-full bg-purchase-hover px-4 text-sm font-bold text-white active:bg-purchase ${offer ? 'mt-1' : 'mt-3'}`}
        >
          এখনই কিনুন <ArrowRight size={16} aria-hidden />
        </Link>
      </div>
    </section>
  )
}

function DeliveryBenefits({ threshold }: { threshold?: number | null }) {
  const { total, isInitialized } = useCart()
  const remaining = threshold && isInitialized ? Math.max(0, Math.ceil(threshold - total)) : threshold
  return (
    <div className="mt-2 flex min-h-8 flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[13px] font-medium text-purchase-hover">
      <span className="flex items-center gap-1">
        <ShieldCheck size={15} aria-hidden /> অরিজিনাল পণ্য
      </span>
      <span className="flex items-center gap-1" aria-live="polite">
        <Truck size={16} aria-hidden />
        {!threshold || threshold <= 0
          ? 'ক্যাশ অন ডেলিভারি'
          : !remaining
            ? 'ফ্রি ডেলিভারি পাচ্ছেন'
            : remaining === threshold
              ? `৳${threshold.toLocaleString('bn-BD')} থেকে ফ্রি ডেলিভারি`
              : `আর ৳${remaining.toLocaleString('bn-BD')} কিনলেই ফ্রি ডেলিভারি`}
      </span>
    </div>
  )
}

export function MobileHomeHero({ offer, heroBanners }: { offer: HomeOffer | null; heroBanners: HeroBanner[] }) {
  return (
    <div className="px-1 pt-3 text-store-ink sm:px-0">
      {heroBanners.length > 0 ? (
        <HeroBannerSlider
          banners={heroBanners}
          interval={4500}
          fallback={<MobileOfferHero offer={offer} />}
        />
      ) : (
        <MobileOfferHero offer={offer} />
      )}
    </div>
  )
}

export function MobileHome({ homeSections, freeDeliveryThreshold, curated }: MobileHomeProps) {
  return (
    <div className="px-1 pb-8 text-store-ink sm:px-0">
      <DeliveryBenefits threshold={freeDeliveryThreshold} />
      <MobileCategoryGrid grocery={curated.grocery.length > 0} />
      <div className="space-y-6">
        <FlashSaleHomeSection
          products={curated.flashSale}
          endsAt={curated.flashSaleEndsAt}
          serverNow={curated.serverNow}
          mobile
        />
        <SkinTypeHomeSection skinTypes={curated.skinTypes} mobile />
        <BestSellerHomeSection groups={curated.bestSellers} title={curated.bestSellerTitle} mobile />
        <GroceryHomeSection products={curated.grocery} mobile />
        {homeSections.map(({ section, products }) => (
          <section key={section.id}>
            <SectionHeader
              title={section.title}
              subtitle={section.badgeText}
              href={`/sections/${section.slug}`}
            />
            <ProductRow products={products} href={`/sections/${section.slug}`} mobile />
          </section>
        ))}
        <PopularBrandsSection brands={curated.brands} />
      </div>
    </div>
  )
}
