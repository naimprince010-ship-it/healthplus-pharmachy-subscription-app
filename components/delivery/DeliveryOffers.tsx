'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { ArrowRight, Share2 } from 'lucide-react'
import { ProductCard } from '@/components/ProductCard'
import { useCart } from '@/contexts/CartContext'
import { trackAddToCart, trackEvent } from '@/lib/trackEvent'
import { STOREFRONT_GA4_READY, trackStorefrontGA4 } from '@/lib/storefront-ga4'
import type { DeliveryOffer } from '@/lib/delivery-offers'

const money = (value: number) => '৳' + value.toLocaleString('bn-BD', { maximumFractionDigits: 2 })
const list = 'delivery_offers'
function item(product: DeliveryOffer, index: number) {
  return {
    item_id: product.id,
    item_name: product.name,
    item_category: product.category.name,
    price: product.effectivePrice,
    quantity: 1,
    index,
  }
}

export function ShareDelivery({ path }: { path: string }) {
  const url =
    'https://halalzi.com' +
    path +
    '?utm_source=facebook&utm_medium=organic_social&utm_campaign=delivery_offers'
  return (
    <a
      href={'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(url)}
      aria-label="Facebook-এ শেয়ার করুন"
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => trackEvent('share', { method: 'facebook', content_type: list })}
      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-purchase hover:bg-purchase-soft"
    >
      <Share2 aria-hidden className="size-4" />
      <span className="hidden sm:inline">Facebook-এ শেয়ার</span>
    </a>
  )
}

function FeaturedOffer({ product }: { product: DeliveryOffer }) {
  const [failed, setFailed] = useState(false)
  const { items, addItem, isInitialized } = useCart()
  const router = useRouter()
  const { name, imageUrl, effectiveDiscountPercent: discount, effectivePrice: price, mrp, slug } = product
  const href = '/products/' + slug
  const select = () => trackEvent('select_item', { item_list_id: list, items: [item(product, 0)] })
  const inCart = items.some((line) => line.productId === product.id && !line.variantId)
  const navigating = useRef(false)
  function buy() {
    if (navigating.current || !isInitialized) return
    if (product.expiresAt && product.expiresAt <= Date.now()) {
      router.refresh()
      return
    }
    navigating.current = true
    if (!inCart) {
      addItem(
        {
          id: product.id,
          productId: product.id,
          slug,
          name,
          image: imageUrl,
          price,
          mrp,
          type: 'PRODUCT',
          stockQuantity: product.stockQuantity,
          quantity: 1,
          category: product.category.name,
        },
        { silent: true },
      )
      trackAddToCart(item(product, 0), list)
    }
    try {
      sessionStorage.setItem('halalzi_checkout_source', list)
    } catch {
      /* private mode */
    }
    router.push('/checkout')
  }
  return (
    <section
      aria-label="বিশেষ পণ্য"
      className="relative isolate flex min-h-64 items-center overflow-hidden rounded-2xl bg-[linear-gradient(110deg,#fff3ea,#f8dcd6_64%,#e7b4b1)] sm:min-h-80 sm:rounded-3xl"
    >
      <div
        aria-hidden
        className="absolute inset-y-0 right-0 -z-10 hidden w-[34%] bg-cover bg-[50%_24%] [mask-image:linear-gradient(to_right,transparent,black_30%)] lg:block lg:bg-[url('/halalzi-beauty-hero.webp')]"
      />
      <div className="relative z-10 w-[60%] py-5 pl-4 sm:w-[55%] sm:py-9 sm:pl-10 lg:w-[46%]">
        <p className="mb-2 inline-flex items-center rounded-full bg-[#913b2d] px-3 py-1 text-sm font-bold text-white sm:text-base">
          {discount > 0 ? `${discount.toLocaleString('bn-BD')}% ছাড়` : 'বিউটি কালেকশন'}
        </p>
        <h2 className="text-[19px] font-bold leading-tight tracking-tight text-[#173c36] [overflow-wrap:anywhere] sm:text-3xl lg:text-4xl">
          <Link href={href} onClick={select} className="hover:underline">
            {name}
          </Link>
        </h2>
        <div className="my-3 flex flex-wrap items-baseline gap-x-2 text-[#184b43] sm:my-4">
          <strong className="text-2xl sm:text-3xl">{money(price)}</strong>
          {discount > 0 && <del className="text-base text-[#74514b]">{money(mrp)}</del>}
        </div>
        <button
          type="button"
          onClick={buy}
          disabled={!isInitialized}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-purchase px-3 py-2.5 font-bold text-white hover:bg-purchase-hover sm:px-6"
        >
          {inCart ? 'চেকআউট করুন' : 'এখনই কিনুন'} <ArrowRight aria-hidden className="size-4" />
        </button>
      </div>
      <Link
        href={href}
        onClick={select}
        aria-label={name}
        tabIndex={-1}
        className="absolute right-[2%] top-1/2 aspect-square w-[38%] max-w-[260px] -translate-y-1/2 rounded-full bg-white shadow-[0_12px_28px_#7638311a] sm:right-[6%] lg:right-[31%] lg:w-[23%]"
      >
        <Image
          src={failed ? '/halalzi-beauty-hero.webp' : imageUrl}
          alt=""
          fill
          priority
          sizes="(max-width: 680px) 38vw, 260px"
          onError={() => setFailed(true)}
          unoptimized={failed}
          className={failed ? 'rounded-full object-cover' : 'rounded-full object-contain p-[8%]'}
        />
      </Link>
    </section>
  )
}

export function DeliveryOffers({ products }: { products: DeliveryOffer[] }) {
  const [now, setNow] = useState(0)
  const visible = products.filter((p) => !p.expiresAt || p.expiresAt > now)
  const [lead, ...cards] = visible
  const lastList = useRef('')
  const router = useRouter()
  useEffect(() => {
    const end = Math.min(...products.map((p) => (p.expiresAt && p.expiresAt > now ? p.expiresAt : Infinity)))
    if (!Number.isFinite(end)) return
    let timer: ReturnType<typeof setTimeout>
    const update = () => {
      clearTimeout(timer)
      const time = Date.now()
      if (time >= end) {
        setNow(time)
        router.refresh()
      } else {
        timer = setTimeout(update, Math.min(2147483647, end - time + 5))
      }
    }
    timer = setTimeout(update, Math.max(0, Math.min(2147483647, end - Date.now() + 5)))
    document.addEventListener('visibilitychange', update)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [products, router, now])
  useEffect(() => {
    const current = products.filter((p) => !p.expiresAt || p.expiresAt > Date.now())
    const ids = current.map((p) => p.id).join(',')
    if (!ids) return
    const params = { item_list_id: list, items: current.map(item) }
    if (lastList.current !== ids) {
      lastList.current = ids
      trackEvent('view_item_list', params)
    }
    // Consent may be granted after the list is already on screen. Never replay earlier clicks.
    const onReady = () => trackStorefrontGA4('view_item_list', params)
    window.addEventListener(STOREFRONT_GA4_READY, onReady)
    return () => window.removeEventListener(STOREFRONT_GA4_READY, onReady)
  }, [products, now])
  if (!lead)
    return (
      <Link
        href="/products"
        className="flex items-center justify-between overflow-hidden rounded-2xl bg-[#f8e2df] pl-6 text-xl font-bold text-purchase"
      >
        <span>
          বিউটি কালেকশন দেখুন <ArrowRight className="inline size-5" aria-hidden />
        </span>
        <Image
          src="/halalzi-beauty-hero.webp"
          alt=""
          width={240}
          height={240}
          unoptimized
          className="w-2/5 max-w-64"
        />
      </Link>
    )
  return (
    <>
      <FeaturedOffer product={lead} key={lead.id} />
      <div className="my-4 flex flex-wrap items-center justify-between gap-2 pr-14 sm:my-6 lg:pr-0">
        {cards.length > 0 && (
          <h2 className="text-lg font-bold sm:text-2xl">
            {cards.every((p) => p.effectiveDiscountPercent > 0) ? 'আরও ছাড়ের পণ্য' : 'বাছাই করা পণ্য'}
          </h2>
        )}
        <Link
          href="/products"
          className="inline-flex min-h-11 items-center gap-1 font-semibold text-purchase hover:underline"
        >
          সব পণ্য দেখুন <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {cards.map((p, index) => (
          <div
            key={p.id}
            className="min-w-0"
            onClickCapture={(event) => {
              if (event.target instanceof Element && event.target.closest('a')) {
                trackEvent('select_item', { item_list_id: list, items: [item(p, index + 1)] })
              }
            }}
          >
            <ProductCard product={p} analyticsSource="delivery_offers" variant="compact" />
          </div>
        ))}
      </div>
    </>
  )
}
