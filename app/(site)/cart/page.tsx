'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useCart, buildUnitLabelBn, getCartItemKey } from '@/contexts/CartContext'
import { useWishlist } from '@/contexts/WishlistContext'
import { useSession } from 'next-auth/react'
import { ArrowLeft, X, Heart, Minus, Plus, Clock, Lock, ChevronRight, Truck, ShoppingCart } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { trackEvent } from '@/lib/trackEvent'
import { toast } from 'react-hot-toast'
import { getStorefrontImageUrl } from '@/lib/image-url'

interface SuggestionProduct {
  id: string
  name: string
  price: number
  mrp?: number
  imageUrl: string | null
  slug: string
}

interface CartSettings {
  freeDeliveryThreshold: number | null
  freeDeliveryTextBn: string
  freeDeliverySuccessTextBn: string
  promoLabelBn: string
  promoApplyTextBn: string
  deliveryInfoTextBn: string
  totalMrpLabelBn: string
  savingsLabelBn: string
  grandTotalLabelBn: string
  checkoutButtonTextBn: string
  suggestionTitleBn: string
  emptyCartTextBn: string
  emptyCartSubtextBn: string
  startShoppingTextBn: string
  cartTitleBn: string
}

const DEFAULT_SETTINGS: CartSettings = {
  freeDeliveryThreshold: null,
  freeDeliveryTextBn: 'আর মাত্র ৳{remaining} টাকার পণ্য কিনলে ফ্রি ডেলিভারি পাবেন!',
  freeDeliverySuccessTextBn: 'অভিনন্দন! আপনি ফ্রি ডেলিভারি পেয়েছেন 🎉',
  promoLabelBn: 'প্রোমো কোড ব্যবহার করুন',
  promoApplyTextBn: '[Apply]',
  deliveryInfoTextBn: 'আনুমানিক ডেলিভারি: আগামীকাল',
  totalMrpLabelBn: 'মোট এম.আর.পি:',
  savingsLabelBn: 'আপনি সাশ্রয় করছেন:',
  grandTotalLabelBn: 'সর্বমোট:',
  checkoutButtonTextBn: 'নিরাপদ চেকআউট',
  suggestionTitleBn: 'আপনার জন্য সাজেশন',
  emptyCartTextBn: 'আপনার কার্ট খালি',
  emptyCartSubtextBn: 'পণ্য যোগ করুন শপিং শুরু করতে',
  startShoppingTextBn: 'শপিং শুরু করুন',
  cartTitleBn: 'আপনার কার্ট',
}

const BTN_CART_PROMO =
  'min-h-11 shrink-0 rounded-lg border border-store-line bg-purchase-soft px-3 text-sm font-semibold text-purchase-hover hover:bg-white disabled:opacity-50'
const BTN_CART_PRIMARY =
  'inline-flex min-h-11 items-center justify-center rounded-full bg-purchase-hover font-semibold text-white hover:bg-purchase'

/** সাজেশন কার্ড — গ্রিডের কার্ট বাটনের মতো */
const BTN_ADD_TO_CART =
  'flex w-full items-center justify-center gap-1 rounded-lg bg-purchase px-1.5 py-2 text-[10px] font-semibold text-white transition-all duration-200 hover:bg-purchase-hover hover:shadow-md active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purchase focus-visible:ring-offset-1 sm:gap-1.5 sm:px-2 sm:text-xs lg:text-sm'

function CartPageHeader({ title, count }: { title: string; count: number }) {
  return (
    <div className="sticky top-0 z-50 border-b border-store-line bg-white lg:static">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2 lg:px-8">
        <h1 className="min-w-0 break-words text-lg font-bold text-store-ink lg:text-2xl">
          {title} ({count.toLocaleString('bn-BD')})
        </h1>
        <Link href="/products" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-purchase-hover hover:bg-purchase-soft">
          <ArrowLeft aria-hidden="true" size={17} />
          কেনাকাটায় ফিরুন
        </Link>
      </div>
    </div>
  )
}

export default function CartPage() {
  const { items, removeItem, updateQuantity, total, itemCount, isInitialized, addItem } = useCart()
  const { isInWishlist, toggleWishlist } = useWishlist()
  const { data: session, status } = useSession()
  const [suggestions, setSuggestions] = useState<SuggestionProduct[]>([])
  const [suggestionsReady, setSuggestionsReady] = useState(false)
  const [settings, setSettings] = useState<CartSettings>(DEFAULT_SETTINGS)
  const [promoCode, setPromoCode] = useState('')
  const [promoApplied, setPromoApplied] = useState(false)
  const [discount, setDiscount] = useState(0)
  const [isApplyingPromo, setIsApplyingPromo] = useState(false)
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; id: string } | null>(null)

  // Hide footer on mobile for cart page
  useEffect(() => {
    const footer = document.querySelector('footer')
    if (footer) {
      footer.classList.add('hidden', 'lg:block')
    }
    return () => {
      if (footer) {
        footer.classList.remove('hidden', 'lg:block')
      }
    }
  }, [])

  const cartLineQuery = useMemo(
    () =>
      items
        .map((i) => i.medicineId || i.productId)
        .filter(Boolean)
        .join(','),
    [items]
  )

  // Settings + suggestions: অ্যাডমিন ম্যানুয়াল, না হলে সার্ভার ইঞ্জিন (অর্ডার/ক্যাটাগরি)
  useEffect(() => {
    let cancelled = false
    const fetchCartConfig = async () => {
      try {
        const qs = cartLineQuery
          ? `?cart=${encodeURIComponent(cartLineQuery)}`
          : ''
        const res = await fetch(`/api/cart/settings${qs}`)
        const data = await res.json()
        if (cancelled) return
        if (data.settings) {
          setSettings(data.settings)
        }
        setSuggestions((data.suggestions as SuggestionProduct[] | undefined) ?? [])
      } catch (error) {
        console.error('Failed to fetch cart config:', error)
        if (!cancelled) setSuggestions([])
      } finally {
        if (!cancelled) setSuggestionsReady(true)
      }
    }
    fetchCartConfig()
    return () => {
      cancelled = true
    }
  }, [cartLineQuery])

  const cartLineIds = useMemo(
    () =>
      new Set(
        items.flatMap((i) =>
          [i.productId, i.medicineId].filter(Boolean) as string[]
        )
      ),
    [items]
  )

  const visibleSuggestions = useMemo(
    () => suggestions.filter((s) => !cartLineIds.has(s.id)),
    [suggestions, cartLineIds]
  )

  // Gate content behind readiness check to avoid hydration mismatch
  const isReady = isInitialized && status !== 'loading'
  const cartTracked = useRef(false)
  useEffect(() => {
    if (!isReady || cartTracked.current || !items.length) return
    cartTracked.current = true
    trackEvent('view_cart', {
      currency: 'BDT', value: total,
      items: items.map(item => ({
        item_id: item.productId ?? item.medicineId ?? item.id, item_name: item.name,
        price: item.price, quantity: item.quantity,
      })),
    })
  }, [isReady, items, total])
  const checkoutHref = session ? '/checkout' : '/auth/signin?callbackUrl=/checkout'
  const configuredPromoLabel = settings.promoApplyTextBn.replace('[', '').replace(']', '')
  const promoApplyLabel = configuredPromoLabel === 'Apply' ? 'প্রয়োগ করুন' : configuredPromoLabel

  if (!isReady) {
    return (
      <div className="min-h-screen bg-[#F4F6F8]">
        {/* Mobile header skeleton */}
        <div className="sticky top-0 z-50 flex items-center gap-3 bg-white px-4 py-3 shadow-sm lg:hidden">
          <div className="h-6 w-6 animate-pulse rounded bg-gray-200" />
          <div className="h-6 w-32 animate-pulse rounded bg-gray-200" />
        </div>
        {/* Loading skeleton */}
        <div className="px-4 py-4">
          <div className="mb-3 h-10 animate-pulse rounded-lg bg-gray-200" />
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="rounded-xl bg-white p-3 shadow-sm">
                <div className="flex gap-3">
                  <div className="h-16 w-16 animate-pulse rounded-lg bg-gray-200" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-3/4 animate-pulse rounded bg-gray-200" />
                    <div className="h-3 w-1/2 animate-pulse rounded bg-gray-200" />
                    <div className="h-5 w-20 animate-pulse rounded bg-gray-200" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  // Calculate MRP total (sum of mrp * quantity for items with mrp, otherwise use price)
  const mrpTotal = items.reduce((sum, item) => {
    const mrp = item.mrp || item.price
    return sum + mrp * item.quantity
  }, 0)

  // Calculate total savings
  const totalSavings = mrpTotal - total

  // Free delivery progress (using admin-configured threshold)
  const remaining = settings.freeDeliveryThreshold ? Math.max(0, settings.freeDeliveryThreshold - total) : 0
  const progressPercent = settings.freeDeliveryThreshold ? Math.min(100, (total / settings.freeDeliveryThreshold) * 100) : 0
  const hasFreeDelivery = Boolean(settings.freeDeliveryThreshold && total >= settings.freeDeliveryThreshold)

  // Handle promo code apply
  const handleApplyPromo = async () => {
    if (!promoCode.trim()) {
      toast.error('প্রোমো কোডটি লিখুন')
      return
    }

    setIsApplyingPromo(true)
    try {
      const res = await fetch('/api/cart/apply-coupon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: promoCode,
          cartTotal: total,
          userId: session?.user?.id
        })
      })

      const data = await res.json()

      if (res.ok && data.valid) {
        setDiscount(data.discount)
        setPromoApplied(true)
        setAppliedCoupon({ code: data.coupon.code, id: data.coupon.id })
        toast.success('প্রোমো কোডটি সফলভাবে অ্যাপ্লাই হয়েছে!')
      } else {
        toast.error(data.error || 'প্রোমো কোডটি সঠিক নয়')
      }
    } catch {
      toast.error('প্রোমো কোড অ্যাপ্লাই করতে সমস্যা হয়েছে')
    } finally {
      setIsApplyingPromo(false)
    }
  }

  const handleRemovePromo = () => {
    setPromoApplied(false)
    setDiscount(0)
    setAppliedCoupon(null)
    setPromoCode('')
    toast.success('প্রোমো কোডটি রিমুভ করা হয়েছে')
  }

  // Add suggestion to cart
  const handleAddSuggestion = (product: SuggestionProduct) => {
    addItem({
      id: product.id,
      productId: product.id,
      name: product.name,
      price: product.price,
      mrp: product.mrp,
      image: product.imageUrl || undefined,
      type: 'PRODUCT',
      slug: product.slug,
      unitLabelBn: buildUnitLabelBn({}),
    })
  }

  const renderSuggestionsBlock = (opts: { compact?: boolean }) => {
    const showSkeleton = !suggestionsReady && suggestions.length === 0
    if (!showSkeleton && visibleSuggestions.length === 0) return null

    return (
      <div className={opts.compact ? 'mt-8 w-full self-stretch' : 'mt-6 lg:mt-10'}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-bold text-gray-900 lg:text-xl">
            <span aria-hidden>💡</span> {settings.suggestionTitleBn}
          </h2>
          <Link
            href="/products"
            className="flex items-center gap-0.5 rounded-md text-sm font-semibold text-orange-600 transition-colors hover:text-orange-700 active:text-orange-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 lg:text-base"
            aria-label="সব পণ্য দেখুন"
          >
            <span className="hidden sm:inline">আরও</span>
            <ChevronRight className="h-5 w-5" />
          </Link>
        </div>
        <div className="overflow-x-auto pb-2 [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="flex flex-nowrap gap-3 lg:gap-4">
            {showSkeleton
              ? [1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="flex min-h-[220px] min-w-[140px] max-w-[160px] flex-shrink-0 flex-col rounded-xl bg-white p-3 shadow-sm lg:min-w-[180px] lg:max-w-[200px]"
                  >
                    <div className="mb-2 h-20 w-full animate-pulse rounded-lg bg-gray-200 lg:h-28" />
                    <div className="mb-2 h-4 w-full animate-pulse rounded bg-gray-200" />
                    <div className="mb-2 h-4 w-2/3 animate-pulse rounded bg-gray-200" />
                    <div className="mb-2 h-5 w-16 animate-pulse rounded bg-gray-200" />
                    <div className="mt-auto h-9 w-full animate-pulse rounded-lg bg-gray-200" />
                  </div>
                ))
              : visibleSuggestions.map((product) => (
                  <div
                    key={product.id}
                    className="flex min-h-[220px] min-w-[140px] max-w-[160px] flex-shrink-0 flex-col rounded-xl bg-white p-3 shadow-sm lg:min-w-[180px] lg:max-w-[200px]"
                  >
                    <Link href={`/products/${product.slug}`} className="block min-w-0">
                      <div className="relative mb-2 h-20 w-full overflow-hidden rounded-lg bg-gray-100 lg:h-28">
                        {product.imageUrl ? (
                          <Image
                            src={getStorefrontImageUrl(product.imageUrl) || '/placeholder-medicine.png'}
                            alt={product.name}
                            fill
                            className="object-cover"
                            sizes="(max-width: 1024px) 160px, 200px"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-xs text-gray-400">
                            No img
                          </div>
                        )}
                      </div>
                      <p className="mb-1 line-clamp-2 min-h-[2.5rem] text-sm font-medium leading-snug text-gray-900 lg:min-h-[3rem] lg:text-base">
                        {product.name}
                      </p>
                    </Link>
                    <div className="mb-2 flex flex-wrap items-baseline gap-2">
                      <span className="text-sm font-bold text-gray-900 lg:text-base">
                        ৳{product.price.toFixed(0)}
                      </span>
                      {product.mrp != null &&
                        product.mrp > product.price && (
                          <span className="text-xs text-gray-400 line-through lg:text-sm">
                            ৳{product.mrp.toFixed(0)}
                          </span>
                        )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAddSuggestion(product)}
                      className={`mt-auto ${BTN_ADD_TO_CART}`}
                    >
                      <ShoppingCart className="h-3 w-3 flex-shrink-0 sm:h-4 sm:w-4" aria-hidden />
                      <span className="text-center leading-tight">কার্টে যোগ করুন</span>
                    </button>
                  </div>
                ))}
          </div>
        </div>
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-store-canvas">
        <CartPageHeader title={settings.cartTitleBn} count={0} />

        <div className="mx-auto flex max-w-7xl flex-col items-center px-4 py-5 sm:py-8">
          <section className="w-full max-w-lg rounded-[22px] border border-[#e9dfcc] bg-[#f8f3e9] px-5 py-6 text-center sm:py-9">
            <span aria-hidden="true" className="mx-auto mb-3 grid size-12 place-items-center rounded-full border border-white bg-purchase-soft text-purchase-hover">
              <ShoppingCart size={22} strokeWidth={1.6} />
            </span>
            <h2 className="text-xl font-semibold text-store-ink">{settings.emptyCartTextBn}</h2>
            {settings.emptyCartSubtextBn && (
              <p className="mt-1 text-sm text-purchase-muted">
                {settings.emptyCartSubtextBn === DEFAULT_SETTINGS.emptyCartSubtextBn ? 'পছন্দের পণ্য যোগ করে কেনাকাটা শুরু করুন।' : settings.emptyCartSubtextBn}
              </p>
            )}
            <Link href="/products" className={`mt-4 gap-2 px-5 ${BTN_CART_PRIMARY}`}>
              {settings.startShoppingTextBn === DEFAULT_SETTINGS.startShoppingTextBn ? 'সব পণ্য দেখুন' : settings.startShoppingTextBn}
              <ChevronRight aria-hidden="true" size={16} />
            </Link>
          </section>
          {renderSuggestionsBlock({ compact: true })}
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-store-canvas pb-[calc(9rem+env(safe-area-inset-bottom,0px))] lg:pb-8">
      <CartPageHeader title={settings.cartTitleBn} count={itemCount} />

      {/* Main content */}
      <div className="px-4 py-4 lg:mx-auto lg:max-w-7xl lg:px-8">
        {/* Free Delivery Progress Bar */}
        {settings.freeDeliveryThreshold && settings.freeDeliveryThreshold > 0 && <div className="mb-3 rounded-xl border border-store-line bg-white p-3 lg:hidden">
          {hasFreeDelivery ? (
            <div className="flex items-center gap-2">
              <span className="text-lg">🎉</span>
              <p className="text-sm font-medium text-[#00A651]">
                {settings.freeDeliverySuccessTextBn}
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 mb-2">
                <Truck className="h-5 w-5 text-[#00A651]" />
                <p className="text-sm text-gray-700">
                  {settings.freeDeliveryTextBn.replace('{remaining}', remaining.toFixed(0))}
                </p>
              </div>
              <div className="h-2 w-full rounded-full bg-gray-200 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#00A651] transition-all duration-500"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </>
          )}
        </div>}

        {/* Cart Items */}
        <div className="space-y-3 lg:grid lg:grid-cols-3 lg:gap-6 lg:space-y-0">
          <div className="lg:col-span-2 space-y-3">
            {items.map((item) => {
              const itemId = getCartItemKey(item)
              const hasDiscount = item.mrp && item.mrp > item.price
              const requiresPrescription = item.category?.toLowerCase().includes('antibiotic') ||
                item.category?.toLowerCase().includes('prescription')

              return (
                <div key={itemId} className="rounded-2xl border border-store-line bg-white p-3">
                  <div className="flex gap-3">
                    {/* Product Image */}
                    <Link href={`/products/${item.slug || itemId}`} className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-[#f8f3e9] sm:size-20">
                      {item.image ? (
                        <Image
                          src={item.image}
                          alt={item.name}
                          fill
                          unoptimized
                          className="object-contain p-1 mix-blend-multiply"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-gray-400">
                          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                        </div>
                      )}
                    </Link>

                    {/* Product Details */}
                    <div className="flex flex-1 flex-col min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <h3 className="line-clamp-2 text-sm leading-snug font-semibold text-store-ink sm:text-base">{item.name}</h3>
                          {item.variantLabel && !item.name.toLowerCase().includes(item.variantLabel.toLowerCase()) && (
                            <p className="mt-0.5 text-xs text-purchase-muted">{item.variantLabel}</p>
                          )}
                          {(item.genericName || item.category) && (
                            <p className="text-xs text-gray-500 line-clamp-1">
                              {item.genericName || item.category}
                            </p>
                          )}
                        </div>
                        {/* Action buttons */}
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => toggleWishlist(item.productId || itemId)}
                            className={`p-1 transition-colors ${isInWishlist(item.productId || itemId) ? 'text-red-500' : 'text-gray-400 hover:text-red-400'}`}
                            aria-label={isInWishlist(item.productId || itemId) ? 'Remove from wishlist' : 'Add to wishlist'}
                          >
                            <Heart
                              className="h-5 w-5"
                              fill={isInWishlist(item.productId || itemId) ? 'currentColor' : 'none'}
                            />
                          </button>
                          <button
                            onClick={() => removeItem(itemId)}
                            className="p-1 text-gray-400 hover:text-gray-600"
                            aria-label="Remove item"
                          >
                            <X className="h-5 w-5" />
                          </button>
                        </div>
                      </div>

                      {/* Price Row */}
                      <div className="mt-1 flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-purchase-hover">৳ {item.price.toFixed(0)}</span>
                        {hasDiscount && (
                          <span className="text-sm text-gray-400 line-through">৳{item.mrp?.toFixed(0)}</span>
                        )}
                        {requiresPrescription && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FF4D4F] px-2 py-0.5 text-xs font-medium text-white">
                            ⚠️ প্রেসক্রিপশন প্রয়োজন (Rx)
                          </span>
                        )}
                      </div>

                      {/* Quantity Stepper */}
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
                        <p className="text-xs text-gray-500">
                          {item.unitLabelBn || '/ ১ পিস'}
                        </p>
                        <div className="flex items-center rounded-full border border-store-line bg-store-canvas">
                          <button
                            onClick={() => updateQuantity(itemId, item.quantity - 1)}
                            className="flex size-11 items-center justify-center rounded-full text-purchase-hover hover:bg-purchase-soft"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <span className="min-w-5 text-center font-semibold text-store-ink">{item.quantity.toLocaleString('bn-BD')}</span>
                          <button
                            onClick={() => updateQuantity(itemId, item.quantity + 1)}
                            className="flex size-11 items-center justify-center rounded-full text-purchase-hover hover:bg-purchase-soft disabled:opacity-40"
                            aria-label="Increase quantity"
                            disabled={
                              item.stockQuantity !== undefined &&
                              item.quantity >= item.stockQuantity
                            }
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Desktop Order Summary */}
          <div className="hidden lg:block">
            <div className="sticky top-4 rounded-2xl border border-store-line bg-white p-6">
              <h2 className="text-lg font-bold text-gray-900">অর্ডার সারাংশ</h2>

              <div className="mt-4 space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">{settings.totalMrpLabelBn}</span>
                  <span className="font-medium text-gray-900">৳ {mrpTotal.toFixed(0)}</span>
                </div>

                {totalSavings > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-green-600">{settings.savingsLabelBn}</span>
                    <span className="font-semibold text-green-600">৳ {totalSavings.toFixed(0)}</span>
                  </div>
                )}

                {promoApplied && discount > 0 && (
                  <div className="flex justify-between text-sm py-1 border-y border-dashed border-green-200 my-1">
                    <span className="text-green-600">কুপন ডিসকাউন্ট:</span>
                    <span className="font-semibold text-green-600">- ৳ {discount.toFixed(0)}</span>
                  </div>
                )}

                <div className="flex justify-between border-t pt-3">
                  <span className="font-bold text-gray-900">{settings.grandTotalLabelBn}</span>
                  <span className="text-xl font-bold text-gray-900">৳ {(total - discount).toFixed(0)}</span>
                </div>
              </div>

              {/* Desktop Promo Code */}
              <div className="mt-6 pt-6 border-t">
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-lg">🎫</span>
                  <span className="text-sm font-semibold text-gray-700">{settings.promoLabelBn}</span>
                </div>

                {!promoApplied ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value)}
                      placeholder="কোডটি লিখুন"
                      className="min-w-0 flex-1 rounded-lg border border-store-line px-3 py-2 text-sm focus:border-purchase"
                    />
                    <button
                      onClick={handleApplyPromo}
                      disabled={isApplyingPromo}
                      type="button"
                      className={BTN_CART_PROMO}
                    >
                      {isApplyingPromo ? '…' : promoApplyLabel}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between rounded-lg bg-green-50 px-3 py-2 border border-green-100">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-green-700 bg-green-100 px-2 py-0.5 rounded">
                        {appliedCoupon?.code}
                      </span>
                      <span className="text-xs text-green-600">Applied</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemovePromo}
                      className="text-xs font-bold text-red-500 hover:text-red-700"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-6">
                <Link
                  href={checkoutHref}
                  className={`w-full gap-2 px-4 ${BTN_CART_PRIMARY}`}
                >
                  <Lock className="h-4 w-4" />
                  {settings.checkoutButtonTextBn}
                </Link>
              </div>
            </div>
          </div>
        </div>

        {renderSuggestionsBlock({})}

        <div className="mt-4 rounded-2xl border border-store-line bg-white p-4 lg:hidden">
          {/* Promo Code Row */}
          <div className="flex flex-col gap-3 mb-3">
            <div className="flex items-center gap-2">
              <span className="text-lg">🎫</span>
              <span className="text-sm font-semibold text-gray-700">{settings.promoLabelBn}</span>
            </div>

            {!promoApplied ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  placeholder="কোডটি লিখুন"
                  className="min-w-0 flex-1 rounded-lg border border-store-line px-3 py-2 text-sm focus:border-purchase"
                />
                <button
                  onClick={handleApplyPromo}
                  disabled={isApplyingPromo}
                  type="button"
                  className={BTN_CART_PROMO}
                >
                  {isApplyingPromo ? '…' : promoApplyLabel}
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between rounded-lg bg-green-50 px-3 py-2 border border-green-100">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-green-700 bg-green-100 px-2 py-0.5 rounded">
                    {appliedCoupon?.code}
                  </span>
                  <span className="text-xs text-green-600">Applied</span>
                </div>
                <button
                  type="button"
                  onClick={handleRemovePromo}
                  className="text-xs font-bold text-red-500 hover:text-red-700"
                >
                  Remove
                </button>
              </div>
            )}
          </div>

          {/* Delivery Info */}
          <div className="flex items-center gap-2 text-sm text-gray-600">
            <Clock className="h-4 w-4" />
            <span>{settings.deliveryInfoTextBn}</span>
          </div>
        </div>

        {/* Mobile Summary (above sticky footer) */}
        <div className="mt-4 rounded-2xl border border-store-line bg-white p-4 lg:hidden">
          <div className="flex justify-between text-sm mb-1">
            <span className="text-gray-600">{settings.totalMrpLabelBn}</span>
            <span className="text-gray-700">৳ {mrpTotal.toFixed(0)}</span>
          </div>
          {totalSavings > 0 && (
            <div className="flex justify-between text-sm mb-1">
              <span className="text-green-600">{settings.savingsLabelBn}</span>
              <span className="font-semibold text-green-600">৳ {totalSavings.toFixed(0)}</span>
            </div>
          )}
          {promoApplied && discount > 0 && (
            <div className="flex justify-between text-sm mb-1 py-1 border-y border-dashed border-green-200 my-1">
              <span className="text-green-600">কুপন ডিসকাউন্ট:</span>
              <span className="font-semibold text-green-600">- ৳ {discount.toFixed(0)}</span>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Sticky Checkout Footer */}
      <div
        className="fixed inset-x-0 bottom-0 z-[100] border-t border-store-line bg-white lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3">
          <div className="min-w-0">
            <p className="text-xs text-purchase-muted">{settings.grandTotalLabelBn}</p>
            <p className="text-lg leading-tight font-bold text-store-ink">৳ {(total - discount).toFixed(0)}</p>
          </div>
          <Link
            href={checkoutHref}
            className={`gap-2 px-4 text-sm ${BTN_CART_PRIMARY}`}
          >
            <Lock aria-hidden="true" className="size-4 shrink-0" />
            {settings.checkoutButtonTextBn}
          </Link>
        </div>
      </div>
    </div>
  )
}
