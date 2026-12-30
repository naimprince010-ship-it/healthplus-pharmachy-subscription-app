'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowUpRight, Clock3, ImageOff, Tag } from 'lucide-react'
import { AddToCartButton } from '@/components/AddToCartButton'
import { MAIN_CONTAINER } from '@/lib/layout'
import { getStorefrontImageUrl } from '@/lib/image-url'

interface Product {
  id: string
  name: string
  slug: string
  imageUrl: string | null
  sellingPrice: number
  flashSalePrice: number | null
  flashSaleEnd: string
  discountPercentage: number
  stockQuantity: number
  category: {
    id: string
    name: string
    slug: string
  }
}

interface FlashSaleData {
  products: Product[]
  count: number
}

const wholeNumber = new Intl.NumberFormat('bn-BD')
const money = new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 2 })
const clockNumber = new Intl.NumberFormat('bn-BD', { minimumIntegerDigits: 2, useGrouping: false })

export default function FlashSalePage() {
  const [data, setData] = useState<FlashSaleData | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null)
  const products = data?.products

  async function fetchFlashSaleProducts(signal?: AbortSignal) {
    try {
      const response = await fetch('/api/flash-sale', { signal })
      if (!response.ok) throw new Error('Could not load flash sale')
      const result: FlashSaleData = await response.json()
      if (!Array.isArray(result?.products)) throw new Error('Invalid flash sale response')
      setData(result)
      setFailed(false)
    } catch {
      if (!signal?.aborted) {
        setData(null)
        setFailed(true)
      }
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    void fetchFlashSaleProducts(controller.signal)
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!products?.length) return
    const deadlines = products.map(product => Date.parse(product.flashSaleEnd)).filter(Number.isFinite)
    if (!deadlines.length) return
    const nearestEnd = Math.min(...deadlines)
    const controller = new AbortController()
    const timer = window.setInterval(tick, 1000)
    function tick() {
      const remaining = Math.max(0, Math.ceil((nearestEnd - Date.now()) / 1000))
      setSecondsLeft(remaining)
      if (remaining === 0) {
        window.clearInterval(timer)
        void fetchFlashSaleProducts(controller.signal)
      }
    }
    tick()
    return () => {
      window.clearInterval(timer)
      controller.abort()
    }
  }, [products])

  const hasProducts = !!products?.length
  const showTime = hasProducts && secondsLeft !== null && secondsLeft > 0
  const time = secondsLeft ?? 0

  return (
    <div className="min-h-[65vh] bg-store-canvas">
      <div className={`${MAIN_CONTAINER} py-3 max-sm:px-3 sm:py-6`}>
        <section className="relative isolate flex flex-wrap items-center justify-between gap-x-8 gap-y-3 overflow-hidden rounded-[20px] bg-purchase-hover bg-[radial-gradient(ellipse_at_top_right,#246b5d,transparent_75%)] px-4 py-3.5 text-white sm:px-7 sm:py-5">
          <div aria-hidden="true" className="pointer-events-none absolute -right-8 -bottom-20 -z-10 size-48 rounded-full border border-[#d9caa4]/25 ring-1 ring-[#d9caa4]/15 ring-offset-8 ring-offset-transparent sm:size-56" />
          <div className="min-w-0">
            <h1 className="text-[1.7rem] font-bold leading-tight tracking-tight sm:text-4xl">ফ্ল্যাশ সেল</h1>
            <p className="mt-0.5 text-sm text-[#e1eee7]">সীমিত সময়ের অফার</p>
          </div>
          {showTime && (
            <div className="flex items-center gap-2">
              <Clock3 aria-hidden="true" size={16} className="shrink-0 text-[#efdfb6]" />
              <div>
                <p className="text-xs text-[#e1eee7]">নিকটতম অফার শেষ হতে</p>
                <p role="timer" aria-live="off" className="whitespace-nowrap font-semibold tabular-nums text-[#fbf1d8]">
                  {clockNumber.format(Math.floor(time / 3600))}:{clockNumber.format(Math.floor((time % 3600) / 60))}:{clockNumber.format(time % 60)}
                </p>
              </div>
            </div>
          )}
        </section>

        {loading ? (
          <div role="status" className="my-8 flex items-center justify-center gap-3 text-sm text-purchase-muted">
            <span aria-hidden="true" className="size-5 rounded-full border-2 border-purchase border-r-transparent motion-safe:animate-spin" />
            অফারের পণ্য লোড হচ্ছে…
          </div>
        ) : !hasProducts ? (
          <section className="mx-auto my-5 max-w-lg rounded-2xl border border-store-line bg-white px-5 py-7 text-center sm:my-8">
            <Tag aria-hidden="true" size={24} className="mx-auto mb-3 text-purchase" />
            <h2 className="text-xl font-semibold text-store-ink">{failed ? 'অফার লোড করা যায়নি' : 'এখন কোনো ফ্ল্যাশ সেল চলছে না'}</h2>
            {failed ? (
              <button type="button" className="mt-4 min-h-11 rounded-full bg-purchase-hover px-5 font-semibold text-white" onClick={() => { setLoading(true); void fetchFlashSaleProducts() }}>আবার চেষ্টা করুন</button>
            ) : (
              <Link href="/products" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-purchase-hover px-5 font-semibold text-white">
                সব পণ্য দেখুন <ArrowUpRight aria-hidden="true" size={16} />
              </Link>
            )}
          </section>
        ) : (
          <section aria-labelledby="flash-sale-products" className="mt-3 sm:mt-5">
            <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-store-line pb-2">
              <h2 id="flash-sale-products" className="text-lg font-semibold text-store-ink">অফারের পণ্য</h2>
              <p className="text-sm text-purchase-muted">{wholeNumber.format(products.length)}টি পণ্য</p>
            </div>
            <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {products.map(product => {
                const image = getStorefrontImageUrl(product.imageUrl)
                const price = product.flashSalePrice ?? product.sellingPrice
                const savings = product.sellingPrice - price
                return (
                  <li key={product.id} className="flex min-w-0 flex-col rounded-2xl border border-store-line bg-white p-2 sm:p-2.5">
                    <Link href={`/products/${product.slug}`} className="group block min-w-0">
                      <div className="relative aspect-[5/4] overflow-hidden rounded-xl bg-[#f8f6ef]">
                        {image ? (
                          <Image fill unoptimized src={image} alt="" className="object-contain p-2 mix-blend-multiply" />
                        ) : (
                          <ImageOff aria-hidden="true" size={22} className="absolute inset-0 m-auto text-purchase-muted" />
                        )}
                        {savings > 0 && product.discountPercentage > 0 && (
                          <span className="absolute top-1.5 left-1.5 rounded-full bg-[#f2dfb7] px-2 py-0.5 text-xs font-bold text-[#584019]">
                            {wholeNumber.format(product.discountPercentage)}% ছাড়
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2 line-clamp-2 min-h-[2.5em] text-[13px] leading-tight font-semibold text-store-ink group-hover:text-purchase sm:text-sm">
                        {product.name}
                      </h3>
                    </Link>
                    <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
                      <strong className="text-base leading-tight text-purchase-hover sm:text-lg">৳{money.format(price)}</strong>
                      {savings > 0 && <del className="text-xs text-purchase-muted">৳{money.format(product.sellingPrice)}</del>}
                    </div>
                    <div className="mt-auto pt-2">
                      <AddToCartButton
                        productId={product.id}
                        name={product.name}
                        price={price}
                        mrp={product.sellingPrice}
                        image={image ?? undefined}
                        stockQuantity={product.stockQuantity}
                        category={product.category?.name ?? 'General'}
                        type="PRODUCT"
                        className="min-h-11 w-full"
                      />
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}
