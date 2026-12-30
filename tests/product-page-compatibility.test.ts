import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ProductPage from '@/app/(site)/(shop)/products/[slug]/page'
import { ProductPurchasePanel } from '@/components/product-detail/ProductPurchasePanel'

const { product, settings } = vi.hoisted(() => ({
  product: {
    id: '214',
    name: 'Swiss Beauty Pure Matte Lipstick 214 Caramel',
    slug: 'swiss-beauty-pure-matte-lipstick-214-caramel-8904409712095',
    category: { id: 'lip', name: 'Lip Care', slug: 'lip-care', isMedicineCategory: false },
    type: 'GENERAL',
    brandName: 'Swiss Beauty',
    variants: [],
    imageUrl: null,
    stockQuantity: 5,
    sellingPrice: 500,
    isActive: true,
  },
  settings: vi.fn(),
}))

vi.mock('@/app/(site)/(shop)/products/[slug]/get-product-by-slug', () => ({
  getCachedProductBySlug: async () => product,
}))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    cartPageSettings: { findFirst: async () => null },
    productCooccurrence: { findMany: async () => [] },
    review: { aggregate: async () => null },
  },
}))
vi.mock('@/lib/settings-server', () => ({ getBasicSettings: settings }))
vi.mock('@/components/product-detail/ProductPurchasePanel', { spy: true })
vi.mock('next/navigation', () => ({ useRouter: () => ({}) }))
vi.mock('@/contexts/CartContext', () => ({ useCart: () => ({ items: [], total: 0 }) }))
vi.mock('@/lib/trackEvent', () => ({ trackAddToCart: vi.fn() }))
vi.mock('@/app/(site)/(shop)/products/[slug]/ProductRecommendationSections', () => ({
  ProductRecommendationSections: () => null,
}))
vi.mock('@/components/product-detail/ProductMobileHeader', () => ({
  ProductMobileHeader: () => null,
}))
vi.mock('@/components/product-detail/ProductImagePanel', () => ({ ProductImagePanel: () => null }))
vi.mock('@/components/product-detail/RecentlyViewed', () => ({ RecentlyViewed: () => null }))
vi.mock('@/components/product-detail/ProductViewTracker', () => ({
  ProductViewTracker: () => null,
}))
vi.mock('@/components/ProductReviews', () => ({ ProductReviews: () => null }))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

async function pageMarkup(storePhone?: string) {
  vi.stubEnv('NEXT_PUBLIC_WHATSAPP_NUMBER', '')
  settings.mockResolvedValue({ storePhone })
  const html = renderToStaticMarkup(
    await ProductPage({ params: Promise.resolve({ slug: product.slug }) }),
  )
  // The previous browser bundle calls .replace() and adds its own link for nonempty digits.
  const [props] = vi.mocked(ProductPurchasePanel).mock.calls[0]
  expect(props.whatsappNumber.replace(/\D/g, '')).toBe('')
  return html
}

describe('product page across deployments', () => {
  it('keeps the old panel safe and the server WhatsApp link unique', async () => {
    const html = await pageMarkup('+880 1000-123456')
    expect(html.match(/api\.whatsapp\.com\/send/g)).toHaveLength(1)
    const text = encodeURIComponent(`${product.name}\nhttps://halalzi.com/products/${product.slug}`)
    expect(html).toContain(`href="https://api.whatsapp.com/send?phone=8801000123456&amp;text=${text}"`)
    expect(html).toContain('WhatsApp-এ অর্ডার করুন')
    expect(html).toContain('কার্টে যোগ করুন')
  })

  it('still renders purchase actions without a configured phone', async () => {
    const html = await pageMarkup()
    expect(html).not.toContain('api.whatsapp.com')
    expect(html).toContain('এখনই কিনুন')
  })

  it('can render a pre-redesign payload without display metadata', () => {
    const props: ComponentProps<typeof ProductPurchasePanel> = {
      productId: product.id,
      name: product.name,
      slug: product.slug,
      imageUrl: null,
      category: product.category.name,
      stockQuantity: 5,
      sellingPrice: 500,
      variants: [],
      mrp: null,
      discountPercentage: null,
      freeDeliveryThreshold: null,
      isFlashSale: false,
      flashSalePrice: null,
      flashSaleStart: null,
      flashSaleEnd: null,
      campaignPrice: null,
      campaignStart: null,
      campaignEnd: null,
      whatsappNumber: '',
    }
    const html = renderToStaticMarkup(createElement(ProductPurchasePanel, props))
    expect(html).toContain(product.name)
    expect(html).toContain('কার্টে যোগ করুন')
  })
})
