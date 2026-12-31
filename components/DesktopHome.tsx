'use client'

import { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowUpRight, Check, Copy, MessageCircle } from 'lucide-react'
import { HeroBannerSlider, type HeroBanner } from '@/components/HeroBannerSlider'
import { SectionSlider } from '@/components/SectionSlider'
import { trackWhatsAppClick } from '@/lib/trackEvent'
import { BestSellerHomeSection, FlashSaleHomeSection, GroceryHomeSection, PopularBrandsSection, SkinTypeHomeSection, type CuratedHomeData } from '@/components/HomeCuratedSections'

export interface HomeOffer { code: string; percentage: number }
interface HomeSection {
  section: { id: string; title: string; slug: string; badgeText: string | null; bgColor: string | null }
  products: import('@/components/ProductCard').ProductCardProps[]
}
interface DesktopHomeHeroProps {
  heroBanners?: HeroBanner[]
  offer: HomeOffer | null
  hotline: string
  whatsappNumber: string
}
function OfferHero({ offer }: { offer: HomeOffer | null }) {
  const [copied, setCopied] = useState(false)
  const copyCode = async () => {
    if (!offer) return
    await navigator.clipboard.writeText(offer.code)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }
  return (
    <div className="grid min-h-[380px] grid-cols-2 overflow-hidden rounded-[22px] bg-[#f8f4ea]">
      <div className="flex min-w-0 flex-col justify-center px-7 py-8 xl:px-10">
      {offer && <span className="w-fit rounded-full bg-white px-4 py-2 text-sm font-bold text-[#BE185D] shadow-sm">নতুন কাস্টমার অফার</span>}
      <h1 className={`${offer ? 'mt-5' : ''} text-[clamp(1.8rem,3.7vw,3.3rem)] font-bold leading-[1.15] text-purchase-hover`}>
        {offer ? <>প্রথম অর্ডারে <span className="text-[#BE185D]">{offer.percentage}% ছাড়</span></> : <>আপনার বিউটি রুটিন,<br /><span className="text-[#267365]">Halalzi-তে</span></>}
      </h1>
      {offer && (
        <div className="mt-6 flex w-fit flex-wrap items-center gap-3 rounded-xl border border-dashed border-[#BE185D] bg-white/70 px-4 py-3">
          <span className="font-bold text-slate-800">কোড: {offer.code}</span>
          <button type="button" onClick={copyCode} className="flex min-h-11 min-w-[126px] items-center justify-center gap-2 rounded-lg bg-white px-3 text-sm font-semibold text-[#BE185D] shadow-sm" aria-label="কুপন কোড কপি করুন" aria-live="polite">
            {copied ? <>কপি হয়েছে <Check className="h-4 w-4" /></> : <><Copy className="h-4 w-4" />কপি</>}
          </button>
        </div>
      )}
      <div className="mt-6">
        <Link href="/products" className="inline-flex min-h-11 items-center gap-3 rounded-full bg-purchase-hover px-5 py-3 font-bold text-white hover:bg-purchase">
          বিউটি কালেকশন দেখুন <ArrowUpRight aria-hidden="true" size={17} className="shrink-0" />
        </Link>
      </div>
      </div>
      <div className="relative min-w-0">
        <Image
          src="/halalzi-beauty-hero.webp"
          unoptimized
          alt=""
          fill
          sizes="(max-width: 1279px) 50vw, 39vw"
          className="object-cover object-[center_43%]"
        />
      </div>
    </div>
  )
}

export function DesktopHomeHero({ heroBanners = [], offer, hotline, whatsappNumber }: DesktopHomeHeroProps) {
  const cleanWhatsApp = whatsappNumber.replace(/\D/g, '')
  const hasOrderContact = Boolean(hotline || cleanWhatsApp)
  const fallbackHero = <OfferHero offer={offer} />
  const orderCard = hasOrderContact ? (
    <aside className="hidden h-full flex-col justify-center rounded-[22px] bg-[#0c4038] bg-[radial-gradient(ellipse_at_top_right,#206d60,transparent_65%)] p-7 text-[#fffcf4] xl:flex">
      <span className="mb-5 grid size-11 place-items-center rounded-full border border-[#89b2a0] text-[#f1dfb5]">
        <MessageCircle aria-hidden="true" size={20} />
      </span>
      <h2 className="text-[30px] font-bold leading-tight">অর্ডারে সাহায্য লাগবে?</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-[#e0eee7]">
        {cleanWhatsApp ? 'পণ্যের নাম বা ছবি পাঠান। অর্ডার করতে আমরা সাহায্য করব।' : 'অর্ডারে সহায়তার জন্য আমাদের ফোন করুন।'}
      </p>
      <div className="mt-6 grid gap-2">
        {cleanWhatsApp && (
          <a href={`https://api.whatsapp.com/send?phone=${cleanWhatsApp}`} target="_blank" rel="noreferrer" onClick={() => trackWhatsAppClick('home_desktop_order_card')} className="flex min-h-11 items-center justify-between gap-2 rounded-full bg-[#faf3df] px-4 font-semibold text-[#143f36] hover:bg-white">
            WhatsApp-এ লিখুন <ArrowUpRight aria-hidden="true" size={16} className="shrink-0" />
          </a>
        )}
        {hotline && (
          <a href={`tel:${hotline}`} className={cleanWhatsApp ? 'inline-flex min-h-11 w-fit items-center px-1 underline underline-offset-4' : 'flex min-h-11 items-center justify-center rounded-full bg-[#faf3df] px-4 font-semibold text-[#143f36] hover:bg-white'}>
            ফোন করুন
          </a>
        )}
      </div>
    </aside>
  ) : null
  return (
    <section className="bg-white px-4 py-6">
      <div className={hasOrderContact ? 'xl:grid xl:grid-cols-[minmax(0,3.3fr)_minmax(235px,1fr)] xl:gap-5' : ''}>
        {heroBanners.length > 0 ? <HeroBannerSlider banners={heroBanners} interval={4500} fallback={fallbackHero} /> : fallbackHero}
        {orderCard}
      </div>
    </section>
  )
}

export function DesktopHome({ homeSections, curated }: { homeSections: HomeSection[]; curated: CuratedHomeData }) {
  return (
    <>
      <FlashSaleHomeSection products={curated.flashSale} endsAt={curated.flashSaleEndsAt} serverNow={curated.serverNow} />
      <SkinTypeHomeSection skinTypes={curated.skinTypes} />
      <BestSellerHomeSection groups={curated.bestSellers} title={curated.bestSellerTitle} />
      <GroceryHomeSection products={curated.grocery} />
      <div className="space-y-2 py-2 lg:space-y-1 lg:py-1">
        {homeSections.map(({ section, products }) => <SectionSlider key={section.id} section={section} products={products} />)}
      </div>
      <PopularBrandsSection brands={curated.brands} />
    </>
  )
}
