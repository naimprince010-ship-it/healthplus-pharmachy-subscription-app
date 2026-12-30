'use client'

import { HomeScreenOption } from '@/components/InstallPrompt'
import { useEffect, useState } from 'react'
import { useSession, signOut } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { ShoppingBag, Package, CreditCard, Heart, Camera, ChevronRight, LogOut, User, PackageX, MapPin } from 'lucide-react'
import Link from 'next/link'
import Image from 'next/image'
import { useCart } from '@/contexts/CartContext'
import { PrescriptionUploadModal } from '@/components/PrescriptionUploadModal'
import { getStorefrontImageUrl } from '@/lib/image-url'

const mobileStatuses: Record<string, string> = {
  PENDING: 'অপেক্ষমাণ',
  CONFIRMED: 'নিশ্চিত হয়েছে',
  PROCESSING: 'প্রস্তুত হচ্ছে',
  SHIPPED: 'পথে আছে',
  DELIVERED: 'ডেলিভারি হয়েছে',
  CANCELLED: 'বাতিল হয়েছে',
}

interface SavedAddress {
  id: string
  fullName: string
  addressLine1: string
  addressLine2: string | null
  city: string
}

interface Order {
  id: string
  orderNumber: string
  total: number
  status: string
  createdAt: string
  items: Array<{
    id: string
    quantity: number
    medicine?: { name: string } | null
    product?: { name: string } | null
  }>
}

interface Subscription {
  id: string
  plan: {
    name: string
    price: number
  }
  nextDeliveryDate: string
  isActive: boolean
}

interface Membership {
  id: string
  plan: {
    name: string
    discountPercent: number
  }
  endDate: string
  isActive: boolean
}

interface Product {
  id: string
  name: string
  slug: string
  imageUrl: string | null
  sellingPrice: number
  mrp: number | null
  discountPercentage: number | null
}

interface DashboardSection {
  id: string
  title: string
  slug: string
  bgColor: string | null
  badgeText: string | null
  products: Product[]
}

interface DashboardSettings {
  pageTitleBn: string
  welcomeTextBn: string
  showTotalOrdersCard: boolean
  showSubscriptionsCard: boolean
  showMembershipCard: boolean
  showWishlistCard: boolean
  showCrossSellSections: boolean
  totalOrdersLabelBn: string
  subscriptionsLabelBn: string
  membershipLabelBn: string
  wishlistLabelBn: string
  membershipUpsellTitleBn: string
  membershipUpsellButtonBn: string
  membershipActiveTitleBn: string
  recentOrdersTitleBn: string
  viewAllBn: string
  subscriptionsTitleBn: string
  curatedForYouTitleBn: string
  trendingNowTitleBn: string
  noOrdersTextBn: string
  startShoppingBn: string
  noSubscriptionsTextBn: string
  browsePlansBn: string
  curatedProductsCount: number
  trendingProductsCount: number
}

function DashboardProductImage({ product }: { product: Product }) {
  const displayImageUrl = getStorefrontImageUrl(product.imageUrl)

  if (!displayImageUrl) {
    return <div className="flex h-full items-center justify-center text-gray-400 text-xs">No image</div>
  }

  return (
    <Image
      src={displayImageUrl}
      alt={product.name}
      fill
      sizes="(max-width: 1024px) 140px, 200px"
      className="object-cover"
    />
  )
}

function DashboardAddButton({
  product,
  isAdded,
  onAdd,
}: {
  product: Product
  isAdded: boolean
  onAdd: (product: Product) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onAdd(product)}
      aria-label={isAdded ? `${product.name} added to cart` : `Add ${product.name} to cart`}
      className={`flex min-w-[44px] items-center justify-center rounded-full px-3 py-1 text-xs font-semibold text-white shadow-sm transition-colors ${
        isAdded ? 'bg-emerald-700' : 'bg-purchase hover:bg-purchase-hover'
      }`}
    >
      {isAdded ? 'Added' : 'Add'}
    </button>
  )
}

const DEFAULT_SETTINGS: DashboardSettings = {
  pageTitleBn: 'আমার ড্যাশবোর্ড',
  welcomeTextBn: 'স্বাগতম,',
  showTotalOrdersCard: true,
  showSubscriptionsCard: true,
  showMembershipCard: true,
  showWishlistCard: true,
  showCrossSellSections: true,
  totalOrdersLabelBn: 'মোট অর্ডার',
  subscriptionsLabelBn: 'সক্রিয় সাবস্ক্রিপশন',
  membershipLabelBn: 'মেম্বারশিপ স্ট্যাটাস',
  wishlistLabelBn: 'উইশলিস্ট',
  membershipUpsellTitleBn: 'আপনি এখনই ৳300 সেভ করার সুযোগ মিস করছেন!',
  membershipUpsellButtonBn: '৭ দিনের ফ্রি ট্রায়াল নিন',
  membershipActiveTitleBn: 'আপনার প্ল্যানে {remaining} টি ফ্রি ডেলিভারি বাকি আছে',
  recentOrdersTitleBn: 'সাম্প্রতিক অর্ডার',
  viewAllBn: 'সব দেখুন',
  subscriptionsTitleBn: 'সক্রিয় সাবস্ক্রিপশন',
  curatedForYouTitleBn: 'আপনার জন্য বাছাই করা',
  trendingNowTitleBn: 'এখন ট্রেন্ডিং',
  noOrdersTextBn: 'এখনো কোনো অর্ডার নেই',
  startShoppingBn: 'শপিং শুরু করুন →',
  noSubscriptionsTextBn: 'কোনো সক্রিয় সাবস্ক্রিপশন নেই',
  browsePlansBn: 'প্ল্যান দেখুন →',
  curatedProductsCount: 10,
  trendingProductsCount: 10,
}

export default function DashboardPageClient() {
  const { data: session, status } = useSession()
  const router = useRouter()
  const { addItem } = useCart()
  const [addresses, setAddresses] = useState<SavedAddress[] | 'loading' | 'error' | null>(null)
  async function loadAddresses() {
    if (addresses === 'loading' || Array.isArray(addresses)) return
    setAddresses('loading')
    try {
      const response = await fetch('/api/user/addresses', { cache: 'no-store' })
      if (!response.ok) throw new Error('Unable to load saved addresses')
      const data = await response.json()
      setAddresses(data.addresses)
    } catch {
      setAddresses('error')
    }
  }

  const [orders, setOrders] = useState<Order[]>([])
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([])
  const [membership, setMembership] = useState<Membership | null>(null)
  const [wishlistCount, setWishlistCount] = useState(0)
    const [trendingProducts, setTrendingProducts] = useState<Product[]>([])
    const [curatedProducts, setCuratedProducts] = useState<Product[]>([])
    const [dashboardSections, setDashboardSections] = useState<DashboardSection[]>([])
    const [settings, setSettings] = useState<DashboardSettings>(DEFAULT_SETTINGS)
    const [isLoading, setIsLoading] = useState(true)
    const [isPrescriptionOpen, setIsPrescriptionOpen] = useState(false)
    const [recentlyAddedProductId, setRecentlyAddedProductId] = useState<string | null>(null)

    useEffect(() => {
      if (status === 'unauthenticated') {
        router.push('/auth/signin')
        return
      }

      if (status === 'authenticated') {
        Promise.all([
          fetch('/api/orders').then((res) => res.json()),
          fetch('/api/subscriptions').then((res) => res.json()),
          fetch('/api/membership').then((res) => res.json()).catch(() => ({ membership: null })),
          fetch('/api/wishlist').then((res) => res.json()).catch(() => ({ items: [] })),
          fetch('/api/dashboard/settings').then((res) => res.json()).catch(() => ({ settings: DEFAULT_SETTINGS })),
          fetch('/api/dashboard/sections').then((res) => res.json()).catch(() => ({ sections: [] })),
          fetch('/api/products?limit=10&sort=popular').then((res) => res.json()).catch(() => ({ products: [] })),
        ])
          .then(([ordersData, subscriptionsData, membershipData, wishlistData, settingsData, sectionsData, productsData]) => {
            if (ordersData.orders) setOrders(ordersData.orders)
            if (subscriptionsData.subscriptions) setSubscriptions(subscriptionsData.subscriptions)
            if (membershipData.membership) setMembership(membershipData.membership)
            if (wishlistData.items) setWishlistCount(wishlistData.items.length)
            if (settingsData.settings) setSettings({ ...DEFAULT_SETTINGS, ...settingsData.settings })
            if (sectionsData.sections && sectionsData.sections.length > 0) {
              setDashboardSections(sectionsData.sections)
            }
            if (productsData.products) {
              setTrendingProducts(productsData.products.slice(0, 10))
              setCuratedProducts(productsData.products.slice(0, 10))
            }
          })
          .catch((err) => console.error('Failed to fetch dashboard data:', err))
          .finally(() => setIsLoading(false))
      }
    }, [status, router])

  const handleAddToCart = (product: Product) => {
    addItem({
      id: product.id,
      productId: product.id,
      name: product.name,
      price: product.sellingPrice,
      mrp: product.mrp || product.sellingPrice,
      type: 'PRODUCT',
      image: product.imageUrl || undefined,
      slug: product.slug || undefined,
    })
    setRecentlyAddedProductId(product.id)
    window.setTimeout(() => {
      setRecentlyAddedProductId((current) => (current === product.id ? null : current))
    }, 1500)
  }

  const getStatusBadgeClass = (orderStatus: string) => {
    switch (orderStatus) {
      case 'DELIVERED':
        return 'bg-green-100 text-green-600'
      case 'CANCELLED':
        return 'bg-red-100 text-red-600'
      case 'SHIPPED':
        return 'bg-blue-100 text-blue-600'
      case 'PROCESSING':
        return 'bg-purple-100 text-purple-600'
      default:
        return 'bg-yellow-100 text-yellow-600'
    }
  }

  if (status === 'loading' || isLoading) {
    return (
      <div className="min-h-screen bg-[#F5F7FA]">
        <div className="mx-auto max-w-screen-2xl px-4 lg:px-8 2xl:px-12 py-8">
          <div className="animate-pulse space-y-6">
            <div className="h-8 w-48 bg-gray-200 rounded" />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-5 gap-6 lg:gap-8">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="bg-white rounded-xl p-6 h-32" />
              ))}
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!session) {
    return null
  }

  const activeSubscriptions = subscriptions.filter((s) => s.isActive)

  return (
    <div className="min-h-screen bg-[#F5F7FA]">
      {/* Desktop Layout */}
      <div className="hidden lg:block">
        <div className="mx-auto max-w-screen-2xl px-6 lg:px-8 2xl:px-12 py-8">
          {/* Header */}
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-2xl xl:text-3xl 2xl:text-4xl font-bold text-gray-900">
                {settings.pageTitleBn}
              </h1>
              <p className="text-gray-500 mt-1">
                {settings.welcomeTextBn} {session.user?.name}
              </p>
            </div>
          </div>

          {/* Stats Cards Grid - 4 columns on lg, 5 on 2xl */}
          <div className="grid grid-cols-4 2xl:grid-cols-5 gap-8 xl:gap-10 2xl:gap-12 mb-8">
            {settings.showTotalOrdersCard && (
              <Link href="/orders" className="bg-white rounded-xl shadow-sm p-6 xl:p-8 2xl:p-10 hover:shadow-md transition-shadow">
                <div className="flex items-center gap-4">
                  <div className="flex-shrink-0">
                    <ShoppingBag className="h-10 w-10 xl:h-12 xl:w-12 text-[#0A9F6E]" />
                  </div>
                  <div>
                    <p className="text-3xl xl:text-4xl font-semibold text-gray-900">{orders.length}</p>
                    <p className="text-sm xl:text-base text-gray-500">{settings.totalOrdersLabelBn}</p>
                  </div>
                </div>
              </Link>
            )}

            {settings.showSubscriptionsCard && (
              <Link href="/subscriptions" className="bg-white rounded-xl shadow-sm p-6 xl:p-8 2xl:p-10 hover:shadow-md transition-shadow">
                <div className="flex items-center gap-4">
                  <div className="flex-shrink-0">
                    <Package className="h-10 w-10 xl:h-12 xl:w-12 text-[#0A9F6E]" />
                  </div>
                  <div>
                    <p className="text-3xl xl:text-4xl font-semibold text-gray-900">{activeSubscriptions.length}</p>
                    <p className="text-sm xl:text-base text-gray-500">{settings.subscriptionsLabelBn}</p>
                  </div>
                </div>
              </Link>
            )}

            {settings.showMembershipCard && (
              <Link href="/membership" className="bg-white rounded-xl shadow-sm p-6 xl:p-8 2xl:p-10 hover:shadow-md transition-shadow">
                <div className="flex items-center gap-4">
                  <div className="flex-shrink-0">
                    <CreditCard className="h-10 w-10 xl:h-12 xl:w-12 text-[#0A9F6E]" />
                  </div>
                  <div>
                    <p className="text-xl xl:text-2xl font-semibold text-gray-900">
                      {membership ? membership.plan.name : 'None'}
                    </p>
                    <p className="text-sm xl:text-base text-gray-500">{settings.membershipLabelBn}</p>
                  </div>
                </div>
              </Link>
            )}

            {settings.showWishlistCard && (
              <Link href="/dashboard/wishlist" className="bg-white rounded-xl shadow-sm p-6 xl:p-8 2xl:p-10 hover:shadow-md transition-shadow">
                <div className="flex items-center gap-4">
                  <div className="flex-shrink-0">
                    <Heart className="h-10 w-10 xl:h-12 xl:w-12 text-red-500" />
                  </div>
                  <div>
                    <p className="text-3xl xl:text-4xl font-semibold text-gray-900">{wishlistCount}</p>
                    <p className="text-sm xl:text-base text-gray-500">{settings.wishlistLabelBn}</p>
                  </div>
                </div>
              </Link>
            )}
          </div>

          {/* Membership Upsell Card */}
          {settings.showMembershipCard && !membership && (
            <div className="mb-8 rounded-2xl bg-gradient-to-r from-[#0A9F6E] to-[#12CBA0] p-6 xl:p-8 text-white">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xl xl:text-2xl font-bold">{settings.membershipUpsellTitleBn}</h3>
                  <p className="mt-2 text-white/80">Get exclusive discounts and free deliveries</p>
                </div>
                <Link
                  href="/memberships"
                  className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-[#0A9F6E] hover:bg-gray-100 transition-colors"
                >
                  {settings.membershipUpsellButtonBn}
                </Link>
              </div>
            </div>
          )}

          {/* Active Membership Card */}
          {settings.showMembershipCard && membership && (
            <div className="mb-8 rounded-2xl bg-gradient-to-r from-[#0A9F6E] to-[#12CBA0] p-6 xl:p-8 text-white">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xl xl:text-2xl font-bold">{membership.plan.name}</h3>
                  <p className="mt-2 text-white/80">
                    {membership.plan.discountPercent}% discount on all orders
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-white/80">Valid until</p>
                  <p className="text-lg font-semibold">{new Date(membership.endDate).toLocaleDateString('bn-BD')}</p>
                </div>
              </div>
            </div>
          )}

          {/* Recent Orders Section */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl xl:text-2xl font-bold text-gray-900">{settings.recentOrdersTitleBn}</h2>
              <Link href="/orders" className="text-sm font-semibold text-[#0A9F6E] hover:text-[#088a5b]">
                {settings.viewAllBn}
              </Link>
            </div>
            <div className="bg-white rounded-xl shadow-sm">
              {orders.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-gray-500">{settings.noOrdersTextBn}</p>
                  <Link href="/products" className="mt-2 inline-block text-sm font-semibold text-[#0A9F6E]">
                    {settings.startShoppingBn}
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {orders.slice(0, 5).map((order) => (
                    <Link
                      key={order.id}
                      href={`/orders/${order.id}`}
                      className="flex items-center justify-between p-4 hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex items-center gap-4">
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gray-100">
                          <ShoppingBag className="h-6 w-6 text-gray-500" />
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900">
                            {order.orderNumber || `Order #${order.id.slice(0, 8)}`}
                          </p>
                          <p className="text-sm text-gray-500">
                            {order.items.length} items • ৳{order.total}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className={`rounded-full px-3 py-1 text-xs font-medium ${getStatusBadgeClass(order.status)}`}>
                          {order.status}
                        </span>
                        <ChevronRight className="h-5 w-5 text-gray-400" />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Active Subscriptions Section */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl xl:text-2xl font-bold text-gray-900">{settings.subscriptionsTitleBn}</h2>
              <Link href="/subscriptions" className="text-sm font-semibold text-[#0A9F6E] hover:text-[#088a5b]">
                {settings.viewAllBn}
              </Link>
            </div>
            <div className="bg-white rounded-xl shadow-sm">
              {activeSubscriptions.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-gray-500">{settings.noSubscriptionsTextBn}</p>
                  <Link href="/subscriptions" className="mt-2 inline-block text-sm font-semibold text-[#0A9F6E]">
                    {settings.browsePlansBn}
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {activeSubscriptions.slice(0, 5).map((subscription) => (
                    <div key={subscription.id} className="flex items-center justify-between p-4">
                      <div>
                        <p className="font-semibold text-gray-900">{subscription.plan.name}</p>
                        <p className="text-sm text-gray-500">
                          Next delivery: {new Date(subscription.nextDeliveryDate).toLocaleDateString('bn-BD')}
                        </p>
                      </div>
                      <p className="font-semibold text-gray-900">৳{subscription.plan.price}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

                    {/* Cross-Selling Sections */}
                    {settings.showCrossSellSections && (
                      <>
                        {/* Dynamic Sections from Admin */}
                        {dashboardSections.length > 0 ? (
                          dashboardSections.map((section) => (
                            <div key={section.id} className="mb-8">
                              <div className="flex items-center justify-between mb-4">
                                <div className="flex items-center gap-2">
                                  <h2 className="text-xl xl:text-2xl font-bold text-gray-900">{section.title}</h2>
                                  {section.badgeText && (
                                    <span className="bg-red-500 text-white text-xs font-bold px-2 py-1 rounded">
                                      {section.badgeText}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div 
                                className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide rounded-xl p-4"
                                style={{ backgroundColor: section.bgColor || 'transparent' }}
                              >
                                {section.products.map((product) => (
                                  <div key={product.id} className="flex-shrink-0 w-[200px] bg-white rounded-xl shadow-sm p-4 hover:shadow-md transition-shadow">
                                    <Link href={`/products/${product.slug}`}>
                                      <div className="relative aspect-square mb-3 rounded-lg bg-gray-100 overflow-hidden">
                                        <DashboardProductImage product={product} />
                                        {product.discountPercentage && product.discountPercentage > 0 && (
                                          <span className="absolute top-2 left-2 bg-red-500 text-white text-xs font-bold px-2 py-1 rounded">
                                            -{product.discountPercentage}%
                                          </span>
                                        )}
                                      </div>
                                      <h3 className="text-sm font-medium text-gray-900 line-clamp-2 mb-2">{product.name}</h3>
                                    </Link>
                                    <div className="flex items-center justify-between">
                                      <p className="font-semibold text-[#0A9F6E]">৳{product.sellingPrice}</p>
                                      <DashboardAddButton product={product} isAdded={recentlyAddedProductId === product.id} onAdd={handleAddToCart} />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))
                        ) : (
                          <>
                            {/* Fallback: Curated For You */}
                            <div className="mb-8">
                              <div className="flex items-center justify-between mb-4">
                                <h2 className="text-xl xl:text-2xl font-bold text-gray-900">{settings.curatedForYouTitleBn}</h2>
                              </div>
                              <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide">
                                {curatedProducts.map((product) => (
                                  <div key={product.id} className="flex-shrink-0 w-[200px] bg-white rounded-xl shadow-sm p-4 hover:shadow-md transition-shadow">
                                    <Link href={`/products/${product.slug}`}>
                                      <div className="relative aspect-square mb-3 rounded-lg bg-gray-100 overflow-hidden">
                                        <DashboardProductImage product={product} />
                                        {product.discountPercentage && product.discountPercentage > 0 && (
                                          <span className="absolute top-2 left-2 bg-red-500 text-white text-xs font-bold px-2 py-1 rounded">
                                            -{product.discountPercentage}%
                                          </span>
                                        )}
                                      </div>
                                      <h3 className="text-sm font-medium text-gray-900 line-clamp-2 mb-2">{product.name}</h3>
                                    </Link>
                                    <div className="flex items-center justify-between">
                                      <p className="font-semibold text-[#0A9F6E]">৳{product.sellingPrice}</p>
                                      <DashboardAddButton product={product} isAdded={recentlyAddedProductId === product.id} onAdd={handleAddToCart} />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>

                            {/* Fallback: Trending Now */}
                            <div className="mb-8">
                              <div className="flex items-center justify-between mb-4">
                                <h2 className="text-xl xl:text-2xl font-bold text-gray-900">{settings.trendingNowTitleBn}</h2>
                              </div>
                              <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide">
                                {trendingProducts.map((product) => (
                                  <div key={product.id} className="flex-shrink-0 w-[200px] bg-white rounded-xl shadow-sm p-4 hover:shadow-md transition-shadow">
                                    <Link href={`/products/${product.slug}`}>
                                      <div className="relative aspect-square mb-3 rounded-lg bg-gray-100 overflow-hidden">
                                        <DashboardProductImage product={product} />
                                        {product.discountPercentage && product.discountPercentage > 0 && (
                                          <span className="absolute top-2 left-2 bg-red-500 text-white text-xs font-bold px-2 py-1 rounded">
                                            -{product.discountPercentage}%
                                          </span>
                                        )}
                                      </div>
                                      <h3 className="text-sm font-medium text-gray-900 line-clamp-2 mb-2">{product.name}</h3>
                                    </Link>
                                    <div className="flex items-center justify-between">
                                      <p className="font-semibold text-[#0A9F6E]">৳{product.sellingPrice}</p>
                                      <DashboardAddButton product={product} isAdded={recentlyAddedProductId === product.id} onAdd={handleAddToCart} />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </>
                        )}
                      </>
                    )}
        </div>
      </div>

      {/* Mobile Layout */}
      <div className="block lg:hidden">
        <div className="px-4 py-6 pb-32">
          <header className="mb-5 rounded-2xl border border-[#e9e3d7] bg-[#faf7ef] p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-sm font-semibold text-[#526561]">{settings.pageTitleBn}</h1>
                <p className="mt-1 break-words text-xl font-semibold text-[#173d39]">{settings.welcomeTextBn} {session.user?.name}</p>
              </div>
              <details className="shrink-0">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-full border border-[#cfdad4] px-3 text-sm font-semibold text-[#11544e] [&::-webkit-details-marker]:hidden">
                  <User aria-hidden="true" className="size-4" /> প্রোফাইল
                </summary>
                <p className="mt-2 max-w-32 break-words text-sm text-[#526561]">{session.user?.email || session.user?.name}</p>
              </details>
            </div>
          </header>

          <section className="mb-5">
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-[#173d39]">{settings.recentOrdersTitleBn}</h2>
              <Link href="/orders" className="flex min-h-11 items-center text-sm font-semibold text-[#11544e]">
                সব অর্ডার <ChevronRight aria-hidden="true" className="size-4" />
              </Link>
            </div>
            {orders.length === 0 ? (
              <div className="flex flex-col items-center rounded-2xl border border-[#e9e3d7] bg-[#faf7ef] p-5 text-center">
                <PackageX aria-hidden="true" className="mb-2 size-7 text-[#11544e]" />
                <p className="font-semibold text-[#173d39]">{settings.noOrdersTextBn}</p>
                <Link href="/products" className="mt-3 flex min-h-11 items-center rounded-xl bg-[#11544e] px-5 text-sm font-semibold text-white">সব পণ্য দেখুন</Link>
              </div>
            ) : orders.slice(0, 1).map((order) => (
              <article key={order.id} className="rounded-2xl border border-[#dae4de] bg-white p-4">
                <div className="flex flex-wrap justify-between gap-2">
                  <div className="min-w-0 break-words">
                    <p className="font-semibold text-[#173d39]">অর্ডার {order.orderNumber || order.id.slice(0, 8)}</p>
                    <p className="mt-1 text-sm text-[#526561]">
                      {order.items.reduce((quantity, item) => quantity + item.quantity, 0).toLocaleString('bn-BD')}টি পণ্য · ৳{order.total.toLocaleString('bn-BD')}
                    </p>
                  </div>
                  <span className={'self-start rounded-full px-3 py-1 text-xs font-semibold ' + getStatusBadgeClass(order.status)}>
                    {mobileStatuses[order.status] ?? order.status}
                  </span>
                </div>
                <Link href={'/orders/' + order.id} className="mt-3 flex min-h-11 items-center justify-center rounded-xl bg-[#11544e] px-3 text-sm font-semibold text-white">
                  {order.status === 'DELIVERED' || order.status === 'CANCELLED' ? 'অর্ডারের বিস্তারিত' : 'অর্ডার ট্র্যাক করুন'}
                </Link>
              </article>
            ))}
          </section>

          <section className="mb-6">
            <h2 className="mb-2 text-lg font-semibold text-[#173d39]">অ্যাকাউন্ট সেটিংস</h2>
            <div className="divide-y divide-[#e5ebe7] rounded-2xl border border-[#dae4de] bg-white text-[#173d39]">
              <details onToggle={(event) => { if (event.currentTarget.open) void loadAddresses() }}>
                <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-3 font-medium [&::-webkit-details-marker]:hidden">
                  <MapPin aria-hidden="true" className="size-5 text-[#11544e]" />
                  <span className="flex-1">সংরক্ষিত ঠিকানা</span>
                  <ChevronRight aria-hidden="true" className="size-4 text-[#526561]" />
                </summary>
                <div className="space-y-2 px-4 pb-4 text-sm text-[#526561]" aria-live="polite">
                  {addresses === 'loading' && <p>ঠিকানা লোড হচ্ছে…</p>}
                  {addresses === 'error' && (
                    <button type="button" onClick={loadAddresses} className="min-h-11 font-semibold text-[#11544e]">
                      ঠিকানা লোড হয়নি। আবার চেষ্টা করুন
                    </button>
                  )}
                  {Array.isArray(addresses) && addresses.length === 0 && <p>এখনও কোনো ঠিকানা সংরক্ষিত নেই।</p>}
                  {Array.isArray(addresses) && addresses.map((address) => (
                    <div key={address.id} className="break-words rounded-xl bg-[#faf7ef] p-3">
                      <p className="font-semibold text-[#173d39]">{address.fullName}</p>
                      <p>{[address.addressLine1, address.addressLine2, address.city].filter(Boolean).join(', ')}</p>
                    </div>
                  ))}
                </div>
              </details>
              {settings.showWishlistCard && (
                <Link href="/dashboard/wishlist" className="flex min-h-12 items-center gap-3 px-4 py-3 font-medium">
                  <Heart aria-hidden="true" className="size-5 text-[#11544e]" />
                  <span className="flex-1">পছন্দের তালিকা</span>
                  <ChevronRight aria-hidden="true" className="size-4 text-[#526561]" />
                </Link>
              )}
              {(settings.showMembershipCard || settings.showSubscriptionsCard) && (
                <details>
                  <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-3 font-medium [&::-webkit-details-marker]:hidden">
                    <CreditCard aria-hidden="true" className="size-5 text-[#11544e]" />
                    <span className="flex-1">মেম্বারশিপ ও সাবস্ক্রিপশন</span>
                    <ChevronRight aria-hidden="true" className="size-4 text-[#526561]" />
                  </summary>
                  <div className="px-4 pb-2 pl-12 text-sm font-semibold text-[#11544e]">
                    {settings.showMembershipCard && (
                      <Link href={membership ? '/membership' : '/memberships'} className="flex min-h-11 items-center">
                        {membership ? settings.membershipLabelBn : settings.membershipUpsellButtonBn}
                      </Link>
                    )}
                    {settings.showSubscriptionsCard && (
                      <Link href="/subscriptions" className="flex min-h-11 items-center">{settings.subscriptionsLabelBn}</Link>
                    )}
                  </div>
                </details>
              )}
            </div>
          </section>

          {/* Active Subscriptions - Mobile */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-semibold text-gray-900">{settings.subscriptionsTitleBn}</h2>
              <Link href="/subscriptions" className="text-sm font-medium text-[#0A9F6E]">
                {settings.viewAllBn}
              </Link>
            </div>
            <div className="space-y-3">
              {activeSubscriptions.length === 0 ? (
                <div className="bg-white rounded-xl p-8 text-center shadow-sm flex flex-col items-center">
                  <PackageX className="h-12 w-12 text-gray-300 mb-3" />
                  <p className="text-gray-500 font-medium">{settings.noSubscriptionsTextBn}</p>
                  <Link href="/subscriptions" className="mt-4 rounded-full bg-[#0A9F6E]/10 px-6 py-2.5 text-sm font-semibold text-[#0A9F6E] hover:bg-[#0A9F6E]/20 transition-colors">
                    {settings.browsePlansBn}
                  </Link>
                </div>
              ) : (
                activeSubscriptions.slice(0, 3).map((subscription) => (
                  <div key={subscription.id} className="bg-white rounded-xl p-4 shadow-sm flex items-center justify-between">
                    <div>
                      <p className="font-medium text-gray-900">{subscription.plan.name}</p>
                      <p className="text-sm text-gray-500">Next: {new Date(subscription.nextDeliveryDate).toLocaleDateString('bn-BD')}</p>
                    </div>
                    <p className="font-semibold text-[#0A9F6E]">৳{subscription.plan.price}</p>
                  </div>
                ))
              )}
            </div>
          </div>

                    {/* Cross-Selling - Mobile */}
                    {settings.showCrossSellSections && (
                      <>
                        {/* Dynamic Sections from Admin - Mobile */}
                        {dashboardSections.length > 0 ? (
                          dashboardSections.map((section) => (
                            <div key={section.id} className="mb-6">
                              <div className="flex items-center gap-2 mb-3">
                                <h2 className="text-lg font-semibold text-gray-900">{section.title}</h2>
                                {section.badgeText && (
                                  <span className="bg-red-500 text-white text-xs font-bold px-2 py-0.5 rounded">
                                    {section.badgeText}
                                  </span>
                                )}
                              </div>
                              <div 
                                className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide rounded-lg p-2"
                                style={{ backgroundColor: section.bgColor || 'transparent' }}
                              >
                                {section.products.slice(0, 6).map((product) => (
                                  <div key={product.id} className="flex-shrink-0 w-[140px] bg-white rounded-xl shadow-sm p-3">
                                    <Link href={`/products/${product.slug}`}>
                                      <div className="relative aspect-square mb-2 rounded-lg bg-gray-100 overflow-hidden">
                                        <DashboardProductImage product={product} />
                                      </div>
                                      <h3 className="text-xs font-medium text-gray-900 line-clamp-2 mb-1">{product.name}</h3>
                                    </Link>
                                    <div className="flex items-center justify-between">
                                      <p className="text-sm font-semibold text-[#0A9F6E]">৳{product.sellingPrice}</p>
                                      <DashboardAddButton product={product} isAdded={recentlyAddedProductId === product.id} onAdd={handleAddToCart} />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))
                        ) : (
                          <>
                            {/* Fallback: Curated For You - Mobile */}
                            <div className="mb-6">
                              <h2 className="text-lg font-semibold text-gray-900 mb-3">{settings.curatedForYouTitleBn}</h2>
                              <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
                                {curatedProducts.slice(0, 6).map((product) => (
                                  <div key={product.id} className="flex-shrink-0 w-[140px] bg-white rounded-xl shadow-sm p-3">
                                    <Link href={`/products/${product.slug}`}>
                                      <div className="relative aspect-square mb-2 rounded-lg bg-gray-100 overflow-hidden">
                                        <DashboardProductImage product={product} />
                                      </div>
                                      <h3 className="text-xs font-medium text-gray-900 line-clamp-2 mb-1">{product.name}</h3>
                                    </Link>
                                    <div className="flex items-center justify-between">
                                      <p className="text-sm font-semibold text-[#0A9F6E]">৳{product.sellingPrice}</p>
                                      <DashboardAddButton product={product} isAdded={recentlyAddedProductId === product.id} onAdd={handleAddToCart} />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>

                            {/* Fallback: Trending Now - Mobile */}
                            <div className="mb-6">
                              <h2 className="text-lg font-semibold text-gray-900 mb-3">{settings.trendingNowTitleBn}</h2>
                              <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
                                {trendingProducts.slice(0, 6).map((product) => (
                                  <div key={product.id} className="flex-shrink-0 w-[140px] bg-white rounded-xl shadow-sm p-3">
                                    <Link href={`/products/${product.slug}`}>
                                      <div className="relative aspect-square mb-2 rounded-lg bg-gray-100 overflow-hidden">
                                        <DashboardProductImage product={product} />
                                      </div>
                                      <h3 className="text-xs font-medium text-gray-900 line-clamp-2 mb-1">{product.name}</h3>
                                    </Link>
                                    <div className="flex items-center justify-between">
                                      <p className="text-sm font-semibold text-[#0A9F6E]">৳{product.sellingPrice}</p>
                                      <DashboardAddButton product={product} isAdded={recentlyAddedProductId === product.id} onAdd={handleAddToCart} />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </>
                        )}
                      </>
                    )}

          {/* Quick Actions / Logout - Mobile */}
          <div className="mt-8 pt-6 border-t border-gray-200">
            <h2 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 px-2">অ্যাকাউন্টের অন্যান্য অপশন</h2>
            <div className="bg-white rounded-xl shadow-sm divide-y divide-gray-100">
              <div className="empty:hidden px-4 text-purchase"><HomeScreenOption /></div>
              <button 
                onClick={() => signOut({ callbackUrl: '/' })}
                className="flex w-full items-center gap-4 p-4 hover:bg-red-50 transition-colors text-left"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-50 text-red-500">
                  <LogOut className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-red-600">লগ আউট</p>
                </div>
              </button>
            </div>
          </div>

        </div>

        {/* Floating Prescription Upload Button - Mobile Only */}
        <button
          onClick={() => setIsPrescriptionOpen(true)}
          className="fixed bottom-36 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#0A9F6E] text-white shadow-xl hover:bg-[#088a5b] transition-colors"
        >
          <Camera className="h-6 w-6" />
        </button>
      </div>

      <PrescriptionUploadModal 
        isOpen={isPrescriptionOpen} 
        onClose={() => setIsPrescriptionOpen(false)} 
      />
    </div>
  )
}
