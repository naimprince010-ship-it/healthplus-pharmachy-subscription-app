const PONDS_CLARITY_SKU = '8999999562182-1'
const PONDS_CLARITY_DUPLICATE = 'ponds-bright-miracle-ultimate-clarity-collagen-whip-foam-100g-8999999562182-1'
const PONDS_CLARITY_CANONICAL = 'pond-s-bright-miracle-ultimate-clarity-collagen-whip-foam-100g-8999999562182-1'

type CatalogIdentity = { slug: string; supplierSku: string | null; type: string }

export function preferredProductSlug(product: CatalogIdentity) {
  return product.type === 'GENERAL' && product.supplierSku === PONDS_CLARITY_SKU &&
    product.slug === PONDS_CLARITY_DUPLICATE ? PONDS_CLARITY_CANONICAL : product.slug
}

export function isMatchingCanonicalProduct(product: CatalogIdentity, preferred: CatalogIdentity | null | undefined) {
  return preferred?.slug === preferredProductSlug(product) &&
    preferred.type === product.type && preferred.supplierSku === product.supplierSku
}
