const storageKey = 'halalzi:facebook-product-post'
export const facebookOrderPrefix = 'facebook-attributed-order:'

export function validPostSlot(value: string | null, now = Date.now()): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}:(am|pm|[01]\d|2[0-3])$/.test(value)) return false
  const date = value.slice(0, 10)
  const start = Date.parse(date + (value.endsWith(':am') ? 'T03:00:00Z' : 'T14:00:00Z'))
  const suffix = value.slice(11)
  const hourStart = /^\d{2}$/.test(suffix)
    ? Date.parse(date + 'T' + suffix + ':00:00+06:00')
    : start
  return Number.isFinite(start) && new Date(start).toISOString().startsWith(date) && hourStart <= now
}

// Attribute only a tagged organic product link, in this tab, with analytics consent.
export function captureFacebookPost() {
  try {
    if (!document.cookie.split(';').some((c) => c.trim() === 'cookieConsent=accepted')) {
      sessionStorage.removeItem(storageKey)
      return
    }
    const query = new URLSearchParams(location.search)
    if (!query.has('utm_source')) return
    const slot = query.get('utm_content')
    if (
      location.pathname.startsWith('/products/') &&
      query.get('utm_source') === 'facebook' &&
      query.get('utm_medium') === 'organic_social' &&
      query.get('utm_campaign') === 'product_rotation' &&
      validPostSlot(slot)
    )
      sessionStorage.setItem(storageKey, slot)
    else sessionStorage.removeItem(storageKey)
  } catch {
    /* Storage can be unavailable in private browsing. */
  }
}

export function readFacebookPost(): string | undefined {
  try {
    if (!document.cookie.split(';').some((c) => c.trim() === 'cookieConsent=accepted')) return
    const slot = sessionStorage.getItem(storageKey)
    return validPostSlot(slot) ? slot : undefined
  } catch {
    return undefined
  }
}
