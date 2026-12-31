import { buyerNeed, comparablePrice, patternForSlot, type CaptionPattern } from './facebook-caption-trial'
import { publishProductStory } from './facebook-stories'
import { productStoryPhoto } from './facebook-story-image'
import { productFeedPhoto } from './facebook-feed-image'
import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { saveFacebookShortLink } from './facebook-short-links'
import { getOpenAIClient, isOpenAIConfigured } from '@/lib/openai'
import { getEffectivePrices } from '@/lib/pricing'
import { getStorefrontImageUrl } from '@/lib/image-url'
import {
  graphVersion,
  lockPage,
  readReceipts,
  receiptPrefix,
  syncFacebookHistory,
  type PageCredentials,
} from './facebook-history'
import {
  chooseFacebookProduct,
  facebookHourlySlot,
  isWinterFacebookProduct,
  type FacebookMarketingMode,
  type Receipt,
} from './facebook-rotation'

export type { FacebookMarketingMode } from './facebook-rotation'

const eligible = {
  type: 'GENERAL',
  isActive: true,
  deletedAt: null,
  stockQuantity: { gt: 0 },
  sellingPrice: { gt: 0 },
  slug: { not: '' },
  name: { not: '' },
  category: { isActive: true, isMedicineCategory: false },
} as const
const priceFields = {
  sellingPrice: true,
  mrp: true,
  discountPercentage: true,
  isFlashSale: true,
  flashSalePrice: true,
  flashSaleStart: true,
  flashSaleEnd: true,
  campaignPrice: true,
  campaignStart: true,
  campaignEnd: true,
} as const
const productFields = {
  ...priceFields,
  id: true, slug: true, categoryId: true, name: true, imageUrl: true, brandName: true, sizeLabel: true,
} as const
function loadProduct(id: string) {
  return prisma.product.findFirst({ where: { ...eligible, id }, select: productFields })
}
type Product = NonNullable<Awaited<ReturnType<typeof loadProduct>>>

function getSiteBaseUrl(): string {
  const u =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.VERCEL_URL ||
    (process.env.NODE_ENV === 'development' ? 'http://localhost:3000' : '')
  if (!u) {
    throw new Error('Set NEXT_PUBLIC_SITE_URL (or VERCEL_URL in production) for product and image links')
  }
  if (!/^https?:\/\//i.test(u)) {
    return `https://${u.replace(/^\/+/, '')}`
  }
  return u.replace(/\/$/, '')
}

/**
 * Public image URL for Facebook: prefer direct https (e.g. Supabase); else absolute storefront/proxy path.
 */
export function resolveFacebookImageUrl(imageUrl: string | null, siteBase: string): string | null {
  if (!imageUrl?.trim()) return null
  const raw = imageUrl.trim()
  if (/^https?:\/\//i.test(raw)) {
    return raw
  }
  const storefront = getStorefrontImageUrl(imageUrl)
  if (!storefront) return null
  if (storefront.startsWith('http')) return storefront
  const base = siteBase.replace(/\/$/, '')
  return `${base}${storefront.startsWith('/') ? '' : '/'}${storefront}`
}

function pageCredentials(): PageCredentials | null {
  const pageId = process.env.FACEBOOK_PAGE_ID
  const token = process.env.FACEBOOK_PAGE_ACCESS_TOKEN || process.env.FB_PAGE_ACCESS_TOKEN
  return pageId && /^\d+$/.test(pageId) && token ? { pageId, token } : null
}
export function isFacebookMarketingConfigured() {
  return !!pageCredentials()
}

// The AI chooses a relevant, reviewed Bangla opening. Catalog facts, price and
// checkout URL are composed separately so AI cannot invent a claim or change them.
function captionOpenings(name: string) {
  const options = ['আপনার কেনাকাটার তালিকায় আছে কি?', 'পণ্যটি দেখে নিন Halalzi-তে।']
  if (/lip (color|colour|gloss)|lipstick|nail polish/i.test(name)) options.unshift('পরের শেডটি বেছে নিচ্ছেন?')
  if (/shampoo|conditioner|hair mask/i.test(name)) options.unshift('চুলের যত্নের জন্য কী খুঁজছেন?')
  if (/body wash|shower gel|soap/i.test(name)) options.unshift('গোসলের জন্য কিছু খুঁজছেন?')
  if (/moisturi[sz]er|face wash|cleanser/i.test(name)) options.unshift('ত্বকের যত্নের তালিকায় কী রাখছেন?')
  return options
}
async function chooseOpening(name: string) {
  const options = captionOpenings(name)
  if (!isOpenAIConfigured()) return options[0]
  try {
    const response = await getOpenAIClient().chat.completions.create(
      {
        model: process.env.OPENAI_FACEBOOK_MODEL || 'gpt-4o',
        messages: [
          {
            role: 'system',
            content:
              'Select the most relevant opening for this product from the numbered options. Return only its number.',
          },
          {
            role: 'user',
            content: JSON.stringify({ product: name, options: options.map((text, i) => [i + 1, text]) }),
          },
        ],
        max_tokens: 8,
      },
      { timeout: 7000, maxRetries: 0 }
    )
    const result = response.choices[0]?.message.content?.trim() ?? ''
    return /^[1-9]$/.test(result) ? (options[Number(result) - 1] ?? options[0]) : options[0]
  } catch {
    return options[0]
  }
}
export function composeFacebookCaption(
  product: Pick<Product, 'name' | 'brandName' | 'sizeLabel'>,
  opening: string,
  price: number,
  url: string,
  pattern?: CaptionPattern
) {
  if (!Number.isFinite(price) || price <= 0) throw new Error('Product has no valid selling price')
  const clean = (s: string) => s.replace(/\s+/g, ' ').trim()
  const name = clean(product.name)
  const facts = [name]
  if (product.sizeLabel && !name.toLowerCase().includes(clean(product.sizeLabel).toLowerCase()))
    facts.push('পরিমাণ: ' + clean(product.sizeLabel))
  if (product.brandName && !name.toLowerCase().includes(clean(product.brandName).toLowerCase()))
    facts.push('ব্র্যান্ড: ' + clean(product.brandName))
  if (!name || facts.some((line) => /https?:\/\/|www\./i.test(line)))
    throw new Error('Invalid product caption fields')
  const amount = '৳' + price.toLocaleString('bn-BD', { maximumFractionDigits: 2 })
  if (pattern) {
    const size = clean(product.sizeLabel ?? '')
    const brand = clean(product.brandName ?? '')
    const title = [brand && !name.toLowerCase().includes(brand.toLowerCase()) ? brand : '', name,
      size && !name.toLowerCase().includes(size.toLowerCase()) ? size : ''].filter(Boolean).join(' ')
    const need = buyerNeed(name)
    if (!need) throw new Error('No verified caption topic for this product')
    const first = pattern === 'product_price' ? [title + ' — ' + amount, need] : [need + ' ' + title, 'দাম: ' + amount]
    return [...first, '', 'স্টক দেখে অর্ডার করুন 👇', url].join('\n')
  }
  return [
    opening,
    '',
    ...facts,
    'দাম: ' + amount,
    '',
    'Halalzi-তে অর্ডার করুন 👇',
    url,
  ].join('\n')
}
export function productLink(site: string, slug: string, slot: string, pattern?: CaptionPattern) {
  if (!slug.trim() || /[/\\?#]/.test(slug) || slug === '.' || slug === '..')
    throw new Error('Invalid product slug')
  const url = new URL('/products/' + encodeURIComponent(slug), site)
  url.search = new URLSearchParams({
    utm_source: 'facebook',
    utm_medium: 'organic_social',
    utm_campaign: 'product_rotation',
    utm_content: slot,
    ...(pattern ? { hz_pattern: pattern, utm_term: pattern } : {}),
  }).toString()
  return url.href
}

class FacebookRejected extends Error {}
async function publish(creds: PageCredentials, message: string, image: string | null, url: string, photo: Blob | null) {
  const form = new FormData()
  form.set('message', message)
  if (photo) form.set('source', photo, 'halalzi-product.jpg')
  else form.set(image ? 'url' : 'link', image || url)
  const res = await fetch(
    'https://graph.facebook.com/' + graphVersion() + '/' + creds.pageId + (image ? '/photos' : '/feed'),
    {
      method: 'POST',
      body: form,
      headers: { Authorization: 'Bearer ' + creds.token },
      signal: AbortSignal.timeout(18_000),
    }
  )
  const result = (await res.json()) as { id?: string; post_id?: string; error?: { code?: number } }
  if (!res.ok || !result.id) {
    const detail = 'Facebook publish response HTTP ' + res.status + ', code ' + (result.error?.code ?? 'unknown')
    if (res.status >= 400 && res.status < 500 && res.status !== 408 && result.error)
      throw new FacebookRejected(detail)
    throw new Error(detail)
  }
  const postId = result.post_id || result.id
  const permalink =
    image && !result.post_id
      ? 'https://www.facebook.com/' + result.id
      : 'https://www.facebook.com/' + creds.pageId + '/posts/' + postId.split('_').pop()
  return { postId, permalink }
}
async function updateReceipt(key: string, before: Receipt, after: Receipt) {
  const { count } = await prisma.setting.updateMany({
    where: { key, value: { equals: before } },
    data: { value: after },
  })
  return count === 1
}

export async function runFacebookMarketingJob(input: { mode: FacebookMarketingMode; dryRun?: boolean }) {
  const { mode, dryRun = false } = input
  const creds = pageCredentials()
  if (!creds && !dryRun) throw new Error('Missing Facebook Page configuration')
  const page = creds?.pageId ?? 'preview'
  const site = getSiteBaseUrl()
  const now = new Date()
  const slot = facebookHourlySlot(now)
  const scheduledPattern = patternForSlot(slot.key)
  const key = receiptPrefix(page) + 'slot:' + slot.key
  const storiesEnabled = process.env.FACEBOOK_PRODUCT_STORIES !== 'false'
    && (slot.hour === '09' || slot.hour === '20')
  async function storyForFeed(receipt: Receipt) {
    if (!creds || !storiesEnabled || !receipt.story) return 'skipped'
    return publishProductStory(creds, key, receipt, async () => {
      const current = await loadProduct(receipt.productId)
      if (!current?.imageUrl?.trim() || current.slug !== receipt.slug) return null
      return productStoryPhoto(site, current.imageUrl, current.name, getEffectivePrices(current).price)
    })
  }
  const skip = (reason: string) => ({
    success: true as const,
    skipped: true as const,
    mode,
    dryRun,
    slot: slot.key,
    reason,
  })

  if (!dryRun && creds) {
    const sync = await syncFacebookHistory(creds, site, now)
    if (!sync.complete) return skip('Importing earlier Facebook posts')
  }

  const claim = await prisma.$transaction(
    async (tx) => {
      if (!dryRun) await lockPage(tx, page)
      const history = await readReceipts(tx, page)
      const occupied = history.find(
        (r) =>
          r.slot === slot.key &&
          (r.status === 'published' ||
            r.status === 'sending' ||
            (r.status === 'preparing' && now.getTime() - Date.parse(r.time) < 300_000))
      )
      if (occupied && !dryRun) {
        const { key: occupiedKey, ...receipt } = occupied
        return { skip: 'Slot already claimed or published', resume: occupiedKey === key ? receipt : undefined } as const
      }
      const anchor = history.find(r => r.status === 'published' && r.captionTrial && r.slot === slot.day + ':am')
      const qualifies = (p: Pick<Product, 'name' | 'categoryId'> & Parameters<typeof getEffectivePrices>[0]) =>
        !!buyerNeed(p.name) && (slot.hour !== '20' || (!!anchor?.captionTrial && p.categoryId === anchor.categoryId &&
          comparablePrice(getEffectivePrices(p).price, anchor.captionTrial.price)))
      const catalog = await tx.product.findMany({
        where: eligible,
        select: { id: true, categoryId: true, createdAt: true, name: true, ...priceFields },
      })
      const choice = chooseFacebookProduct(catalog, history, now, mode, scheduledPattern ? qualifies : isWinterFacebookProduct)
      if (!choice) return { skip: 'No eligible product remaining outside the repeat interval' } as const
      const product = await tx.product.findFirst({ where: { ...eligible, id: choice.id }, select: productFields })
      if (!product) return { skip: 'Product is no longer available' } as const
      const trial = scheduledPattern && qualifies(product) ? { pattern: scheduledPattern, price: getEffectivePrices(product).price } : undefined
      const record: Receipt = {
        ...(trial ? { captionTrial: trial } : {}),
        productId: product.id,
        categoryId: product.categoryId,
        slug: product.slug,
        status: 'preparing',
        ...(storiesEnabled ? { story: { status: 'pending' as const } } : {}),
        attempt: randomUUID(),
        time: now.toISOString(),
        round: choice.round,
        slot: slot.key,
      }
      if (!dryRun)
        await tx.setting.upsert({ where: { key }, create: { key, value: record }, update: { value: record } })
      return { product, record } as const
    },
    { timeout: 20_000 }
  )
  if ('skip' in claim) {
    const result = skip(claim.skip!)
    if (claim.resume?.status === 'published' && claim.resume.story) {
      return { ...result, story: await storyForFeed(claim.resume) }
    }
    return result
  }
  const { product, record } = claim
  let sending: Receipt | undefined
  try {
    const pattern = record.captionTrial?.pattern
    const destination = productLink(site, product.slug, slot.key, pattern)
    const [opening, head] = await Promise.all([
      pattern ? '' : chooseOpening(product.name),
      fetch(destination, { method: 'HEAD', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(9000) }),
    ])
    if (!head.ok) throw new Error('Storefront product link returned HTTP ' + head.status)
    let photo: Blob | null = null
    if (!dryRun && product.imageUrl) {
      try {
        const jpeg = await productFeedPhoto(site, product.imageUrl, product.slug)
        photo = new Blob([Uint8Array.from(jpeg)], { type: 'image/jpeg' })
      } catch {
        console.warn('[Facebook Feed] Image preparation failed, using catalog URL for slot ' + slot.key)
      }
    }
    const fresh = await loadProduct(product.id)
    if (
      !fresh ||
      fresh.name !== product.name ||
      fresh.slug !== product.slug ||
      fresh.imageUrl !== product.imageUrl ||
      fresh.categoryId !== product.categoryId
    ) {
      throw new Error('Product changed during preparation')
    }
    const price = getEffectivePrices(fresh).price
    if (record.captionTrial && price !== record.captionTrial.price) throw new Error('Product price changed during preparation')
    const url = dryRun ? destination : await saveFacebookShortLink(site, page, slot.key, fresh.slug, destination)
    const message = composeFacebookCaption(fresh, opening, price, url, pattern)
    const imageUrlUsed = resolveFacebookImageUrl(fresh.imageUrl, site)
    const result = {
      success: true as const,
      mode,
      dryRun,
      product: { id: fresh.id, name: fresh.name, slug: fresh.slug, productUrl: url },
      message,
      imageUrlUsed,
    }
    if (dryRun) return result
    const dispatch: Receipt = { ...record, status: 'sending', time: new Date().toISOString() }
    if (!(await updateReceipt(key, record, dispatch))) return skip('Reservation changed before dispatch')
    sending = dispatch
    const posted = await publish(creds!, message, imageUrlUsed, url, photo)
    const confirmed: Receipt = { ...dispatch, status: 'published', ...posted }
    if (!(await updateReceipt(key, dispatch, confirmed)))
      throw new Error('Check published Facebook history for this slot')
    return { ...result, facebookPostId: posted.postId, permalink: posted.permalink, story: await storyForFeed(confirmed) }
  } catch (error) {
    // A timeout after dispatch may mean Facebook accepted the post. Keep its claim
    // until a subsequent read of published_posts confirms it; never blindly resend.
    if (!dryRun && (!sending || error instanceof FacebookRejected)) {
      await updateReceipt(key, sending ?? record, { ...record, status: 'rejected' })
    }
    throw error
  }
}
