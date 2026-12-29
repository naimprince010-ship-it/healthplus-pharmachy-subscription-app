import { getProductCardDisplay } from './product-card-display'
import { getPilotProductSeo } from './pilot-product-seo'
import { reviewedLabel, splitSkinLabel } from './product-label-facts'

type Product = Parameters<typeof reviewedLabel>[0] & {
  type: 'GENERAL' | 'MEDICINE'
  description: string | null
  keyFeatures: string | null
  ingredients: string | null
  variants: { id: string }[]
  medicine: unknown
  category: { isMedicineCategory: boolean }
}

export function localizePack(value: string) {
  const units: Record<string, string> = {
    g: 'গ্রাম',
    gm: 'গ্রাম',
    kg: 'কেজি',
    ml: 'মিলি',
    l: 'লিটার',
    pcs: 'টি',
    oz: 'আউন্স',
  }
  return value.replace(
    /^(\d+(?:\.\d+)?)\s*(g|gm|kg|ml|l|pcs|oz)$/i,
    (_, n: string, unit: string) =>
      n.replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]) +
      ' ' +
      units[unit.toLowerCase()],
  )
}

export function productPageCopy(p: Product) {
  const general =
    p.type === 'GENERAL' && !p.medicine && !p.category.isMedicineCategory
  const single = general && p.variants.length === 0
  const reviewed = single ? reviewedLabel(p) : undefined
  const pilot = getPilotProductSeo(p.slug, p.supplierSku)
  const parts = getProductCardDisplay({
    ...p,
    sizeLabel: p.sizeLabel || (single ? pilot?.size : null),
  })
  const brand =
    parts.brand &&
    p.name.toLowerCase().startsWith(parts.brand.toLowerCase() + ' ')
      ? p.name.slice(0, parts.brand.length)
      : parts.brand
  const { title, label } = single
    ? splitSkinLabel(parts.title)
    : { title: p.name, label: '' }
  const stored = p.description?.trim()
  // Upgrade the original identity-only automation template at render time.
  // An editor's own description still wins, including on the reviewed SKU.
  const placeholder =
    reviewed &&
    stored ===
      p.name.replace(/\s+454\s*g$/i, '') + '-এর এই প্যাকে রয়েছে ৪৫৪ গ্রাম।'
  const description =
    (!placeholder && stored) || reviewed?.summary || pilot?.description || ''
  const intro =
    description.length <= 160 && !description.includes('\n') ? description : ''
  const features =
    p.keyFeatures
      ?.split(/\r?\n/)
      .map((line) => line.replace(/^[-•]\s*/, '').trim())
      .filter(Boolean) || []
  const highlights = reviewed
    ? [
        ...new Set([
          ...reviewed.features,
          ...features.filter((line) => !/^(ব্র্যান্ড|ধরন|পরিমাণ) — /.test(line)),
        ]),
      ]
    : features
  return {
    brand: reviewed ? 'CeraVe' : brand,
    title: reviewed?.title || title,
    size: single ? localizePack(parts.size) : '',
    label,
    description,
    intro,
    pilot,
    reviewed,
    highlights,
    ingredients: p.ingredients?.trim() || reviewed?.ingredients,
    useReviewedMeta: reviewed && (!stored || placeholder),
  }
}
