import { getStorefrontImageUrl } from './image-url'
import { flashAdjustedPrice, getEffectivePrices, type ProductWithPricing } from './pricing'

type Candidate = ProductWithPricing & {
  id: string
  name: string
  slug: string
  brandName: string | null
  imageUrl: string | null
  category: { id: string; name: string; slug: string }
  stockQuantity: number
  popularityScore: number
  sizeLabel?: string | null
}

export function selectDeliveryOffers(rows: Candidate[], month: number, dayIndex = 0) {
  const seasonal = [11, 12, 1, 2].includes(month)
    ? /moisturi|lotion|lip (balm|therapy)|cold cream|body butter/i
    : /sunscreen|sunblock|spf|cleanser|face wash|gel/i
  const candidates = rows.flatMap((row) => {
    const { id, slug, name, imageUrl, brandName, category, stockQuantity, sellingPrice } = row
    const image = getStorefrontImageUrl(imageUrl)
    if (
      !image ||
      !/^(?:\/[^/]|https:\/\/)/.test(image) ||
      !name.trim() ||
      !slug.trim() ||
      stockQuantity < 1 ||
      /\b(tretinoin|adapalene|hydroquinone|clobetasol|minoxidil)\b/i.test(name)
    )
      return []
    const { price, mrp, isFlashSale, discountPercent } = getEffectivePrices(row)
    if (price <= 0 || price !== flashAdjustedPrice(row) || price > mrp || discountPercent >= 100) return []
    return [
      {
        product: {
          id,
          slug,
          name,
          brandName,
          category,
          stockQuantity,
          sellingPrice,
          imageUrl: image,
          sizeLabel: row.sizeLabel?.trim() || name.match(/\b\d+(?:\.\d+)?\s*(?:ml|g|gm|kg|oz|pcs)\b/i)?.[0],
          type: 'GENERAL' as const,
          description: null,
          mrp,
          effectivePrice: price,
          effectiveMrp: mrp,
          effectiveDiscountPercent: discountPercent,
          isFlashSaleActive: isFlashSale,
          expiresAt: isFlashSale && row.flashSaleEnd ? new Date(row.flashSaleEnd).getTime() : null,
        },
        seasonal: Number(seasonal.test(name)),
        popularity: row.popularityScore,
      },
    ]
  })
  candidates.sort(
    (a, b) =>
      b.product.effectiveDiscountPercent - a.product.effectiveDiscountPercent ||
      b.seasonal - a.seasonal ||
      b.popularity - a.popularity ||
      b.product.stockQuantity - a.product.stockQuantity ||
      a.product.id.localeCompare(b.product.id),
  )
  const seen = new Set<string>()
  const selected = candidates
    .filter(({ product }) => {
      const key = product.name.trim().toLowerCase().replace(/\s+/g, ' ')
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, 7)
  // Rotate the hero daily among equally strong offers. Keep higher discounts first.
  const tied = selected.filter(
    (entry) =>
      entry.seasonal === selected[0].seasonal &&
      entry.product.effectiveDiscountPercent === selected[0].product.effectiveDiscountPercent,
  )
  if (tied.length > 1) {
    const [featured] = selected.splice(dayIndex % tied.length, 1)
    selected.unshift(featured)
  }
  return selected.map((item) => item.product)
}

export type DeliveryOffer = ReturnType<typeof selectDeliveryOffers>[number]
