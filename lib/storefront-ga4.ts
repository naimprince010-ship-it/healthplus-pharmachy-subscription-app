import type { EventName, EventParams } from './trackEvent'
import { validPostSlot } from './facebook-attribution'

export const STOREFRONT_GA4_READY = 'halalzi:ga4-ready'

const events = new Set<EventName>([
  'page_view',
  'view_item_list',
  'select_item',
  'view_item',
  'add_to_cart',
  'remove_from_cart',
  'view_cart',
  'begin_checkout',
  'purchase',
  'share',
])

// Isolate direct GA commands from the existing GTM event queue and Meta Pixel.
declare global {
  interface Window {
    halalziGA4?: IArguments[]
  }
}

let destination = ''
let lastPage = ''
let lastProduct = ''

function command(...args: unknown[]) {
  if (!args.length) return
  window.halalziGA4 ??= []
  // Google consumes the Arguments object from the standard gtag wrapper.
  // eslint-disable-next-line prefer-rest-params
  window.halalziGA4.push(arguments)
}

function pageInfo() {
  const { pathname, origin, search } = window.location
  // No addresses, account paths, order IDs, search terms or arbitrary link parameters.
  const path =
    /^\/(?:delivery(?:\/[a-z0-9-]+){0,3}|(?:category|products|sections)(?:\/[a-z0-9-]+)?|cart|checkout|order-success|flash-sale|search)?\/?$/i.test(
      pathname,
    )
      ? pathname
      : '/'
  const query = new URLSearchParams(search)
  const location = new URL(path, origin)
  if (
    query.get('utm_source') === 'facebook' &&
    query.get('utm_medium') === 'organic_social' &&
    ['delivery_offers', 'product_rotation'].includes(query.get('utm_campaign') ?? '')
  ) {
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content']) {
      const value = query.get(key)
      if (value && (key !== 'utm_content' || validPostSlot(value))) location.searchParams.set(key, value)
    }
  }
  let referrer = ''
  try {
    referrer = new URL(document.referrer).origin
  } catch {
    /* Direct visit */
  }
  return { page_location: location.href, page_referrer: referrer, page_title: path }
}

export function configureStorefrontGA4(id: string) {
  if (destination && destination !== id) {
    Reflect.set(window, 'ga-disable-' + destination, true)
    destination = ''
    lastPage = ''
  }
  if (!/^G-[A-Z0-9]{6,20}$/.test(id)) return
  const activating = !destination
  if (activating) {
    destination = id
    Reflect.set(window, 'ga-disable-' + id, false)
    command('js', new Date())
    command('config', id, { ...pageInfo(), send_page_view: false, allow_google_signals: false })
  }
  if (lastPage !== window.location.pathname) {
    lastPage = window.location.pathname
    lastProduct = ''
    if (pageInfo().page_title === lastPage) trackStorefrontGA4('page_view', {})
  }
  if (activating) window.dispatchEvent?.(new Event(STOREFRONT_GA4_READY))
}

export function trackStorefrontGA4(event: EventName, params: EventParams) {
  if (!destination || !events.has(event)) return
  const { value, currency, transaction_id, shipping, tax, item_list_id, items, method, content_type } = params
  if (event === 'view_item' && items?.length === 1) {
    if (lastProduct === items[0].item_id) return
    lastProduct = items[0].item_id
  }
  command('event', event, {
    send_to: destination,
    ...pageInfo(),
    ...(typeof value === 'number' && {
      currency: currency ?? 'BDT',
      // The checkout's order total includes delivery, GA reports it separately.
      value: event === 'purchase' ? Math.max(0, Math.round((value - (shipping ?? 0)) * 100) / 100) : value,
    }),
    ...(transaction_id && { transaction_id }),
    ...(typeof shipping === 'number' && { shipping }),
    ...(typeof tax === 'number' && { tax }),
    ...(item_list_id && { item_list_id }),
    ...(event === 'begin_checkout' &&
      params.source === 'delivery_offers' && { item_list_id: 'delivery_offers' }),
    ...(method && { method, content_type }),
    ...(items && {
      items: items.map(
        ({ item_id, item_name, item_category, item_brand, item_variant, price, quantity, index }) => ({
          item_id,
          item_name,
          item_category,
          item_brand,
          item_variant,
          price,
          quantity,
          index,
        }),
      ),
    }),
  })
}
