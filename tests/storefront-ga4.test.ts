import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { configureStorefrontGA4 } from '@/lib/storefront-ga4'
import {
  trackAddToCart,
  trackBeginCheckout,
  trackEvent,
  trackProductView,
  trackPurchase,
} from '@/lib/trackEvent'

const id = 'G-TEST123456'
const item = { item_id: 'cream', item_name: 'Nivea cream', price: 440, quantity: 1 }

function commands() {
  return (window.halalziGA4 ?? []).map((args) => Array.from(args))
}

describe('GA4 storefront events with no network requests', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {
      location: new URL(
        'https://halalzi.com/delivery/kushtia/mirpur?utm_source=facebook&utm_medium=organic_social&utm_campaign=delivery_offers&utm_content=private&phone=123',
      ),
      sessionStorage: { getItem: () => null, setItem: vi.fn() },
    })
    vi.stubGlobal('document', { referrer: 'https://example.com/test?private=1' })
  })
  afterEach(() => {
    configureStorefrontGA4('')
    vi.unstubAllGlobals()
  })
  it('ignores invalid destinations and stops direct events when disabled', () => {
    configureStorefrontGA4('bad-id')
    trackAddToCart(item)
    expect(commands()).toEqual([])
    configureStorefrontGA4(id)
    configureStorefrontGA4('')
    const count = commands().length
    trackAddToCart(item)
    expect(commands()).toHaveLength(count)
    expect(Reflect.get(window, 'ga-disable-' + id)).toBe(true)
  })
  it('keeps Facebook attribution, removes unrelated parameters and avoids duplicate views', () => {
    configureStorefrontGA4(id)
    configureStorefrontGA4(id)
    trackEvent('page_view', { page_location: 'private' })
    expect(commands()[1]).toMatchObject(['config', id, { send_page_view: false }])
    expect(commands()[2]).toMatchObject([
      'event',
      'page_view',
      {
        page_location:
          'https://halalzi.com/delivery/kushtia/mirpur?utm_source=facebook&utm_medium=organic_social&utm_campaign=delivery_offers',
        page_referrer: 'https://example.com',
        send_to: id,
      },
    ])
    window.location.pathname = '/products/cream'
    configureStorefrontGA4(id)
    trackProductView(item)
    trackProductView(item)
    expect(
      commands()
        .slice(2)
        .map((c) => c[1]),
    ).toEqual(['page_view', 'page_view', 'view_item'])
    expect(JSON.stringify(commands())).not.toContain('private')
  })
  it('records sales once without shipping or customer fields, including when GTM is absent', () => {
    configureStorefrontGA4(id)
    trackEvent('view_item_list', { item_list_id: 'delivery_offers', items: [item], phone: 'private' })
    trackAddToCart(item, 'delivery_offers')
    trackBeginCheckout([item], 440)
    const order = { transaction_id: 'testorder', value: 590, shipping: 150, items: [item] }
    trackPurchase(order)
    trackPurchase(order)
    const events = commands().slice(3)
    expect(events.map((c) => c[1])).toEqual(['view_item_list', 'add_to_cart', 'begin_checkout', 'purchase'])
    expect(events[1][2]).toMatchObject({ value: 440, currency: 'BDT', item_list_id: 'delivery_offers' })
    expect(events[3][2]).toMatchObject({ value: 440, shipping: 150, currency: 'BDT' })
    expect(JSON.stringify(events)).not.toContain('private')
  })
})
