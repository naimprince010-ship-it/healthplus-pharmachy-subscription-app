// Pilot aliases for live catalog products. Keep variant and size in ambiguous names.
const aliases = [
  ['8901030913013', ['vaseline healthy bright daily brightening serum in lotion 725ml', 'ভ্যাসলিন হেলদি ব্রাইট লোশন ৭২৫ মি.লি.']],
  ['8901030912955', ['vaseline essential healing lotion 725ml']],
  ['6281006593534', ['vaseline aloe soothe lotion 725ml']],
  ['8901030912993', ['vaseline soothing hydration lotion 725ml']],
  ['8809634610034', ['axis-y 50 ml serum tube', 'axis y glow serum 50ml', 'এক্সিস ওয়াই গ্লো সিরাম ৫০ মি.লি.']],
  ['3337875597371', ['cerave very dry skin cream 50ml']],
  ['8809747942121', ['missha aqua sun sunscreen 50ml']],
  ['8710447486337', ['simple vital vitamin day cream 50ml']],
  ['3337875597197', ['cerave foaming face wash 236ml']],
  ['3337875773430', ['cerave foaming oil face wash 236ml']],
  ['3337875684118', ['cerave sa face wash 236ml']],
  ['3337875597210', ['cerave moisturizing lotion 236ml']],
  ['8710908435812', ['simple protecting light moisturiser 125ml']],
  ['6928820043042', ['garnier micellar cleansing water pink 125ml']],
  ['8809576261127', ['skin1004 centella ampoule face wash 125ml']],
  ['8809634610959', ['axis-y glow toner 125ml']],
  ['3606000514959', ['cerave spf 50 hydrating sunscreen 75ml']],
  ['8851932353885', ['sunsilk smooth and manageable shampoo 300ml']],
  ['8851932355162', ['sunsilk hairfall solution shampoo 300ml']],
  ['8851932355131', ['সানসিল্ক ব্ল্যাক শাইন শ্যাম্পু ৩০০ মি.লি.']],
] as const

export function normalizeProductAlias(value: string) {
  return value.normalize('NFC').toLowerCase()
    .replace(/[০-৯]/g, digit => String('০১২৩৪৫৬৭৮৯'.indexOf(digit)))
    .replace(/মি\s*\.?\s*লি\.?/g, 'ml')
    .replace(/[\u2010-\u2015-]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/(\d+)\s*(ml|g)\b/g, '$1$2')
    .trim()
}

const aliasToSku = new Map(
  aliases.flatMap(([sku, names]) => names.map(name => [normalizeProductAlias(name), sku] as const)),
)

export function findProductAliasSku(query: string): string | undefined {
  return aliasToSku.get(normalizeProductAlias(query))
}

export function defaultProductAliases(slug: string): string[] {
  const entry = aliases.find(([sku]) => slug.endsWith('-' + sku))
  return entry ? [...entry[1]] : []
}

export const productAliasesKey = (id: string) => 'product-search-aliases:' + id
export const searchAliasKey = (alias: string) => 'product-search-alias:' + normalizeProductAlias(alias)
