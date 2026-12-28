import { z } from 'zod'
import { captionPatterns } from './facebook-caption-trial'

export type FacebookMarketingMode = 'rotation' | 'newest' | 'random'

export const receiptSchema = z.object({
  productId: z.string(),
  categoryId: z.string(),
  slug: z.string(),
  round: z.number().int().positive(),
  slot: z.string(),
  time: z.string().datetime(),
  status: z.enum(['preparing', 'sending', 'published', 'rejected']),
  // Older and imported feed receipts have no Story and must never be backfilled.
  story: z.discriminatedUnion('status', [
    z.object({ status: z.literal('pending') }),
    z.object({ status: z.literal('preparing'), attempt: z.string(), time: z.string().datetime() }),
    z.object({ status: z.literal('sending'), photoId: z.string() }),
    z.object({ status: z.literal('published'), postId: z.string() }),
    z.object({ status: z.literal('failed') }),
    z.object({ status: z.literal('skipped') }),
  ]).optional(),
  captionTrial: z.object({ pattern: z.enum(captionPatterns), price: z.number().positive() }).optional(),
  attempt: z.string().optional(),
  postId: z.string().optional(),
  permalink: z.string().optional(),
})
export type Receipt = z.infer<typeof receiptSchema>
export type Candidate = { id: string; categoryId: string; createdAt: Date }
const DAY = 86_400_000

// The most recent 09:00/20:00 Bangladesh slot, including retries after midnight.
export function facebookSlot(now: Date) {
  const utcHour = now.getUTCHours()
  const day = new Date(now.getTime() - (utcHour < 3 ? DAY : 0)).toISOString().slice(0, 10)
  const evening = utcHour >= 14 || utcHour < 3
  return { day, evening, key: day + (evening ? ':pm' : ':am') }
}

export function eveningAllowed(day: string, startedOn: string, override = '') {
  if (/^\d{4}-\d{2}-\d{2}$/.test(override)) return day <= override
  return Date.parse(day) - Date.parse(startedOn) < 14 * DAY
}

export function facebookHourlySlot(now: Date) {
  const local = new Date(now.getTime() + 6 * 60 * 60_000).toISOString()
  const day = local.slice(0, 10)
  const hour = local.slice(11, 13)
  // Keep the original keys for the existing slots and their order attribution.
  const suffix = hour === '09' ? 'am' : hour === '20' ? 'pm' : hour
  return { day, hour, key: day + ':' + suffix }
}

export function isWinterFacebookProduct({ name }: { name: string }) {
  return /\b(?:winter|cold cream|body (?:lotion|butter|cream)|serum in lotion|petroleum jelly|lip (?:balm|care|therapy)|hand cream|moisturi[sz](?:er|ing cream|ing lotion)|dry skin)\b/i.test(name)
}

export function chooseFacebookProduct<T extends Candidate>(
  catalog: T[],
  history: Receipt[],
  now: Date,
  mode: FacebookMarketingMode,
  prefer?: (candidate: T) => boolean
) {
  const blocked = new Set<string>()
  const productRound = new Map<string, number>()
  const categoryTime = new Map<string, number>()
  const lastPost = new Map<string, number>()
  let round = 1
  for (const entry of history) {
    const time = Date.parse(entry.time)
    if (entry.status !== 'published') {
      const age = now.getTime() - time
      if (
        entry.status === 'sending' ||
        (entry.status === 'rejected' && age < DAY) ||
        (entry.status === 'preparing' && age < 5 * 60_000)
      )
        blocked.add(entry.productId)
      continue
    }
    round = Math.max(round, entry.round)
    productRound.set(entry.productId, Math.max(productRound.get(entry.productId) ?? 0, entry.round))
    lastPost.set(entry.productId, Math.max(lastPost.get(entry.productId) ?? 0, time))
    categoryTime.set(entry.categoryId, Math.max(categoryTime.get(entry.categoryId) ?? 0, time))
  }
  const eligible = catalog.filter((p) => !blocked.has(p.id))
  if (eligible.length && eligible.every((p) => productRound.get(p.id) === round)) round++
  const choices = eligible.filter(
    (p) => productRound.get(p.id) !== round && (lastPost.get(p.id) ?? 0) <= now.getTime() - 14 * DAY
  )
  if (!choices.length) return null
  // Rotate categories first. Within that category, serve the longest-waiting product.
  const preferred = prefer ? choices.filter(prefer) : []
  const pool = preferred.length ? preferred : choices
  const oldestCategory = pool.reduce((min, p) => Math.min(min, categoryTime.get(p.categoryId) ?? 0), Infinity)
  const group = pool.filter((p) => (categoryTime.get(p.categoryId) ?? 0) === oldestCategory)
  if (mode === 'random') return { id: group[Math.floor(Math.random() * group.length)].id, round }
  group.sort((a, b) => {
    if (mode === 'newest') return b.createdAt.getTime() - a.createdAt.getTime() || a.id.localeCompare(b.id)
    const aSince = lastPost.get(a.id) ?? a.createdAt.getTime()
    const bSince = lastPost.get(b.id) ?? b.createdAt.getTime()
    return aSince - bSince || a.id.localeCompare(b.id)
  })
  return { id: group[0].id, round }
}

// Accept only an actual storefront product URL, including URLs inside legacy Markdown captions.
export function facebookProductSlug(text: string, site: string) {
  const host = new URL(site).hostname.replace(/^www\./i, '')
  for (const match of text.matchAll(/https?:\/\/[^\s<>()[\]]+/gi)) {
    try {
      const url = new URL(match[0])
      const path = /^\/products\/([^/]+)\/?$/.exec(url.pathname)
      if (url.hostname.replace(/^www\./i, '') === host && path) return decodeURIComponent(path[1])
    } catch {
      /* Ignore malformed links in older captions. */
    }
  }
  return null
}
