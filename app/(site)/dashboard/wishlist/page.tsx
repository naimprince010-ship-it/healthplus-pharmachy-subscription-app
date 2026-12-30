'use client'

import { useEffect } from 'react'
import { useSession } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowLeft, Heart, Package, ShoppingCart, Trash2 } from 'lucide-react'
import { useWishlist } from '@/contexts/WishlistContext'
import { useCart, buildUnitLabelBn } from '@/contexts/CartContext'
import { getStorefrontImageUrl } from '@/lib/image-url'

const money = (price: number) => '৳' + price.toLocaleString('bn-BD', { maximumFractionDigits: 2 })
const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-purchase px-4 py-2 text-center text-sm font-semibold text-white hover:bg-purchase-hover disabled:bg-[#edf1ef] disabled:text-[#526561]'

export default function WishlistPage() {
  const { status } = useSession()
  const router = useRouter()
  const { items, isLoading, loadError, removeFromWishlist, refetch } = useWishlist()
  const { addItem, items: cartItems, openDrawer } = useCart()

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace('/auth/signin?callbackUrl=%2Fdashboard%2Fwishlist')
    }
  }, [status, router])

  function addSavedProduct(item: typeof items[number]) {
    addItem({
      id: item.productId,
      productId: item.productId,
      name: item.name,
      price: item.price,
      image: item.imageUrl ?? undefined,
      type: item.type === 'MEDICINE' ? 'MEDICINE' : 'PRODUCT',
      category: item.category.name,
      mrp: item.mrp ?? undefined,
      slug: item.slug,
      stockQuantity: item.stockQuantity,
      unitLabelBn: buildUnitLabelBn({}),
    })
    openDrawer()
  }

  const loading = status !== 'authenticated' || (isLoading && items.length === 0)
  return (
    <section className="min-h-[65vh] bg-[#f7f8f7] pb-24 lg:pb-10">
      <div className="mx-auto w-full max-w-6xl px-4 py-5 lg:px-8 lg:py-8">
        <Link href="/dashboard" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-purchase-hover">
          <ArrowLeft aria-hidden="true" className="size-4" /> আমার অ্যাকাউন্ট
        </Link>

        <header className="mb-5 mt-2 flex items-center gap-3 rounded-2xl border border-[#e9e3d7] bg-[#faf7ef] p-4 lg:p-6">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-purchase-hover">
            <Heart aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold text-[#173d39] lg:text-3xl">পছন্দের তালিকা</h1>
            {!loading && items.length > 0 && <p className="mt-1 text-sm text-[#526561]">{items.length.toLocaleString('bn-BD')}টি সংরক্ষিত পণ্য</p>}
          </div>
        </header>

        {loading && <p role="status" className="p-4 text-[#526561]">পছন্দের তালিকা লোড হচ্ছে…</p>}
        {!loading && loadError && (
          <div role="alert" className="mb-4 rounded-xl border border-[#e9e3d7] bg-[#faf7ef] p-4 text-[#173d39]">
            <p>পছন্দের তালিকা লোড করা যায়নি।</p>
            <button type="button" onClick={() => void refetch()} className="min-h-11 font-semibold text-purchase-hover">আবার চেষ্টা করুন</button>
          </div>
        )}
        {!loading && !loadError && items.length === 0 && (
          <div className="mx-auto max-w-xl rounded-2xl border border-[#dae4de] bg-white p-6 text-center lg:p-10">
            <h2 className="text-lg font-semibold text-[#173d39]">এখনও কোনো পণ্য সংরক্ষণ করেননি</h2>
            <p className="mt-2 text-sm text-[#526561]">পণ্যের হার্ট আইকনে চাপ দিলে সেটি এখানে থাকবে।</p>
            <Link href="/products" className={primary + ' mt-5'}>সব পণ্য দেখুন</Link>
          </div>
        )}
        {!loading && items.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => {
              const image = getStorefrontImageUrl(item.imageUrl)
              const available = item.available !== false
              const outOfStock = !item.requiresVariant && item.stockQuantity <= 0
              const inCart = cartItems.find((line) => line.productId === item.productId && !line.variantId)?.quantity ?? 0
              const atLimit = inCart >= item.stockQuantity
              const href = '/products/' + item.slug
              const title = <h2 className="break-words font-semibold leading-snug text-[#173d39]">{item.name}</h2>
              return (
                <article key={item.id} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-[#dae4de] bg-white p-3 lg:p-4">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#f7f8f7] text-[#526561]">
                      {image ? <Image src={image} alt="" fill sizes="80px" className="object-contain" /> : <Package aria-hidden="true" className="size-6" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      {available ? <Link href={href} className="hover:underline">{title}</Link> : title}
                      <p className="mt-1 text-xs text-[#526561]">{item.category.name}</p>
                      {available && !item.requiresVariant && (
                        <p className="mt-1 flex flex-wrap gap-x-2 text-base font-semibold text-purchase-hover">
                          {money(item.price)}
                          {item.mrp !== null && item.mrp > item.price && <del className="text-sm font-normal text-[#526561]">{money(item.mrp)}</del>}
                        </p>
                      )}
                      {(!available || outOfStock) && <p className="mt-1 text-xs font-medium text-[#526561]">{available ? 'স্টক শেষ' : 'পণ্যটি এখন পাওয়া যাচ্ছে না'}</p>}
                    </div>
                    <button type="button" onClick={() => void removeFromWishlist(item.productId)}
                      className="grid size-11 shrink-0 place-items-center rounded-lg text-[#526561] hover:bg-red-50 hover:text-red-700"
                      aria-label={item.name + ' পছন্দের তালিকা থেকে সরান'}>
                      <Trash2 aria-hidden="true" className="size-4" />
                    </button>
                  </div>
                  {available && item.requiresVariant ? (
                    <Link href={href} className={primary + ' mt-auto'}>ভ্যারিয়েন্ট বেছে নিন</Link>
                  ) : available && !outOfStock ? (
                    <button type="button" className={primary + ' mt-auto'} onClick={() => atLimit ? openDrawer() : addSavedProduct(item)}>
                      <ShoppingCart aria-hidden="true" className="size-4" />
                      {atLimit ? 'কার্ট দেখুন' : 'কার্টে যোগ করুন'}
                    </button>
                  ) : null}
                </article>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
