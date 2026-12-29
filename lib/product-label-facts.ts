// Only use declared label information or a reviewed, pack-specific brand source.
// No ingredient list, skin claim or usage instruction is inferred from a category.
type Identity = {
  name: string
  slug: string
  supplierSku: string | null
  sizeLabel: string | null
  variantLabel: string | null
  brandName: string | null
  type: string
}

const cream454 = {
  title: 'Moisturizing Cream',
  summary:
    'মুখ ও শরীরের জন্য সুগন্ধিমুক্ত ময়েশ্চারাইজার। ক্রিমটি ঘন হলেও ত্বকে তেলতেলে লাগে না।',
  features: [
    'তিন ধরনের সেরামাইড — ত্বকের প্রাকৃতিক সুরক্ষাস্তর বজায় রাখতে সাহায্য করে।',
    'হায়ালুরোনিক অ্যাসিড — শুষ্ক ত্বকে পানি ধরে রাখতে সাহায্য করে।',
  ],
  ingredients:
    'প্রধান উপাদান তিন ধরনের সেরামাইড ও হায়ালুরোনিক অ্যাসিড। সম্পূর্ণ তালিকার জন্য জারের গায়ে লেখা উপাদানগুলো দেখে নিন।',
  usage:
    'দিনে বা রাতে প্রয়োজনমতো মুখ ও শরীরে লাগান। ব্যবহারের আগে প্যাকের নির্দেশনা দেখে নিন।',
  source: 'https://www.cerave.co.uk/skincare/moisturisers/moisturising-cream',
  usageSource:
    'https://www.cerave.com/skincare/moisturizers/moisturizing-cream',
}

export function reviewedLabel(p: Identity) {
  if (
    p.type !== 'GENERAL' ||
    p.variantLabel?.trim() ||
    !p.slug.endsWith('-3337875597388') ||
    (p.supplierSku?.trim() && p.supplierSku.trim() !== '3337875597388') ||
    (p.sizeLabel?.trim() && !/^454\s*gm?$/i.test(p.sizeLabel.trim())) ||
    (p.brandName?.trim() && p.brandName.trim().toLowerCase() !== 'cerave') ||
    !/^cerave moisturi[sz]ing cream\s*[-–—]\s*dry to very dry skin 454\s*g$/i.test(
      p.name.trim(),
    )
  )
    return undefined
  return cream454
}

const skinLabels: Record<string, string> = {
  'dry to very dry skin': 'শুষ্ক থেকে খুব শুষ্ক ত্বকের জন্য',
  'normal to dry skin': 'স্বাভাবিক থেকে শুষ্ক ত্বকের জন্য',
  'normal to oily skin': 'স্বাভাবিক থেকে তৈলাক্ত ত্বকের জন্য',
  'oily to combination skin': 'তৈলাক্ত থেকে মিশ্র ত্বকের জন্য',
  'all skin types': 'সব ধরনের ত্বকের জন্য',
  'sensitive skin': 'সংবেদনশীল ত্বকের জন্য',
  'dry skin': 'শুষ্ক ত্বকের জন্য',
  'oily skin': 'তৈলাক্ত ত্বকের জন্য',
  'combination skin': 'মিশ্র ত্বকের জন্য',
}

export function splitSkinLabel(name: string) {
  if (/\b(?:not|unsuitable|except|avoid|unfit)\b/i.test(name))
    return { title: name, label: '' }
  const match = /^(.+?)(?:\s+for\s+|\s+[-–—]\s+)([a-z ]+)$/i.exec(name.trim())
  const key = match?.[2].toLowerCase()
  const label = key && Object.hasOwn(skinLabels, key) && skinLabels[key]
  return match && label
    ? { title: match[1], label }
    : { title: name, label: '' }
}

export function labelAttributes(name: string) {
  if (/\b(?:not|without|no|non)\b/i.test(name)) return []
  const facts: string[] = []
  if (/\bfragrance[- ]free\b/i.test(name)) facts.push('সুগন্ধিমুক্ত')
  if (/\balcohol[- ]free\b/i.test(name)) facts.push('অ্যালকোহলমুক্ত')
  if (/\boil[- ]free\b/i.test(name)) facts.push('তেলমুক্ত')
  const spf = name.match(/\bSPF\s*([1-9]\d{0,2})\b(?!\.\d)(?:\s*(\+|plus\b))?/i)
  if (spf) facts.push('SPF ' + spf[1] + (spf[2] ? '+' : ''))
  return facts
}
