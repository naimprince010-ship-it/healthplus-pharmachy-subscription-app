import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { facebookShortCodeIn, readFacebookShortLinks } from './facebook-short-links'
import { facebookProductSlug, facebookSlot, receiptSchema, type Receipt } from './facebook-rotation'

export type PageCredentials = { pageId: string; token: string }
export const graphVersion = () => (process.env.FACEBOOK_GRAPH_API_VERSION || 'v21.0').replace(/^v?/, 'v')
export const receiptPrefix = (page: string) => 'facebook-publication:' + page + ':'
const cursorKey = (page: string) => 'facebook-history-sync:' + page

export async function readReceipts(db: Prisma.TransactionClient, page: string) {
  const rows = await db.setting.findMany({
    where: { key: { startsWith: receiptPrefix(page) } },
    select: { key: true, value: true },
  })
  return rows.map((row) => ({ key: row.key, ...receiptSchema.parse(row.value) }))
}

export async function lockPage(tx: Prisma.TransactionClient, page: string) {
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${receiptPrefix(page)}, 0))`
}

const checkpointSchema = z.object({
  since: z.number(),
  until: z.number(),
  cursor: z.record(z.string(), z.string()).nullable(),
  startedOn: z.string(),
})

const responseSchema = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      created_time: z.string(),
      message: z.string().optional(),
      permalink_url: z.string().url().nullish(),
      attachments: z.object({ data: z.array(z.object({ url: z.string().optional() })) }).optional(),
    })
  ),
  paging: z
    .object({ next: z.string().optional(), cursors: z.object({ after: z.string().optional() }).optional() })
    .optional(),
})

const MAX_HISTORY_ATTEMPTS = 3

async function readHistoryPage(url: URL, token: string, deadline: number) {
  for (let attempt = 1; ; attempt++) {
    const remaining = deadline - Date.now()
    if (remaining <= 0) throw new Error('Facebook history verification timed out')
    let delay = 750 * 2 ** (attempt - 1)
    let response: Response | undefined
    try {
      response = await fetch(url, {
        headers: { Authorization: 'Bearer ' + token },
        cache: 'no-store',
        signal: AbortSignal.timeout(Math.min(9_000, remaining)),
      })
      if (response.ok) return responseSchema.parse(await response.json())
    } catch (error) {
      const transient = error instanceof TypeError || (error instanceof Error && error.name === 'TimeoutError')
      if (!transient || attempt >= MAX_HISTORY_ATTEMPTS) throw error
    }
    if (response && !response.ok) {
      const { status } = response
      const body = await response.json().catch(() => null)
      const code = body?.error?.code
      const message = 'Cannot verify published Facebook history (HTTP ' + status +
        (typeof code === 'number' ? ', Graph code ' + code : '') + ')'
      if (attempt >= MAX_HISTORY_ATTEMPTS || !(status === 408 || status === 429 || status >= 500)) {
        throw new Error(message)
      }
      const retryAfter = response.headers.get('Retry-After')
      if (retryAfter) {
        const wait = /^\d+$/.test(retryAfter) ? Number(retryAfter) * 1000 : Date.parse(retryAfter) - Date.now()
        if (Number.isFinite(wait)) delay = Math.max(delay, wait)
      }
      if (Date.now() + delay >= deadline) throw new Error(message)
    }
    if (Date.now() + delay >= deadline) throw new Error('Facebook history verification timed out')
    await new Promise(resolve => setTimeout(resolve, delay))
  }
}

// Import published product posts before enabling rotation; subsequent runs reconcile
// manual posts and sends whose response was lost. Never store Graph tokens or paging URLs.
export async function syncFacebookHistory(creds: PageCredentials, site: string, now: Date) {
  const { pageId } = creds
  const key = cursorKey(pageId)
  const deadline = Date.now() + 30_000
  for (let batch = 0; batch < 4; batch++) {
    const saved = await prisma.setting.findUnique({ where: { key } })
    const previous = saved ? checkpointSchema.parse(saved.value) : null
    const startedOn = previous?.startedOn ?? facebookSlot(now).day
    const until = previous?.cursor ? previous.until : Math.floor(now.getTime() / 1000)
    const since = previous?.since ?? 0
    const url = new URL('https://graph.facebook.com/' + graphVersion() + '/' + pageId + '/published_posts')
    url.searchParams.set('fields', 'id,created_time,message,permalink_url,attachments{url}')
    url.searchParams.set('limit', '100')
    url.searchParams.set('until', String(until))
    if (since) url.searchParams.set('since', String(since))
    for (const [name, value] of Object.entries(previous?.cursor ?? {})) url.searchParams.set(name, value)
    const page = await readHistoryPage(url, creds.token, deadline)
    let cursor: Record<string, string> | null = null
    if (page.paging?.next) {
      const next = new URL(page.paging.next)
      cursor = {}
      for (const name of ['after', 'until', '__paging_token', 'offset']) {
        const value = next.searchParams.get(name)
        if (value) cursor[name] = value
      }
      if (!cursor.after && page.paging.cursors?.after) cursor.after = page.paging.cursors.after
      if (!Object.keys(cursor).length || JSON.stringify(cursor) === JSON.stringify(previous?.cursor)) {
        throw new Error('Facebook returned an unusable history cursor')
      }
    }
    const candidates = page.data.map((post) => {
      const links = (post.attachments?.data ?? []).map((a) => a.url || '')
      const text = [post.message, ...links].join(' ')
      return { post, text, code: facebookShortCodeIn(text, site) }
    })
    const shortLinks = await readFacebookShortLinks(candidates.flatMap(({ code }) => code ? [code] : []))
    const posts = candidates.flatMap(({ post, text, code }) => {
      const link = code ? shortLinks.get(code) : undefined
      const ownLink = link?.page === pageId ? link : undefined
      const slug = ownLink?.slug ?? facebookProductSlug(text, site)
      return slug ? [{ ...post, slug, slot: ownLink?.slot, time: new Date(post.created_time).toISOString() }] : []
    })
    const applied = await prisma.$transaction(
      async (tx) => {
        await lockPage(tx, pageId)
        const current = await tx.setting.findUnique({ where: { key }, select: { updatedAt: true } })
        if (current?.updatedAt.getTime() !== saved?.updatedAt.getTime()) return false
        if (posts.length) {
          const products = await tx.product.findMany({
            where: { slug: { in: posts.map((p) => p.slug) } },
            select: { id: true, slug: true, categoryId: true },
          })
          const history = await readReceipts(tx, pageId)
          const knownIds = new Set(history.map((r) => r.postId?.split('_').pop()).filter(Boolean))
          const round = history.reduce((max, r) => (r.status === 'published' ? Math.max(max, r.round) : max), 1)
          for (const post of posts) {
            const externalId = post.id.split('_').pop()!
            if (knownIds.has(externalId)) continue
            const pending = history.find(
              (r) =>
                r.status === 'sending' &&
                r.slug === post.slug &&
                (!post.slot || r.slot === post.slot) &&
                Date.parse(post.time) >= Date.parse(r.time) - 1000
            )
            const product = products.find((p) => p.slug === post.slug)
            const productId = pending?.productId ?? product?.id
            const categoryId = pending?.categoryId ?? product?.categoryId
            if (!productId || !categoryId) continue
            const record: Receipt = {
              productId,
              slug: post.slug,
              categoryId,
              slot: pending?.slot ?? facebookSlot(new Date(post.time)).key,
              round: pending?.round ?? round,
              time: post.time,
              status: 'published',
              ...(pending?.captionTrial ? { captionTrial: pending.captionTrial } : {}),
              ...(pending?.story ? { story: pending.story } : {}),
              postId: post.id,
              permalink: post.permalink_url ?? 'https://www.facebook.com/' + pageId + '/posts/' + externalId,
            }
            const recordKey = pending?.key ?? receiptPrefix(pageId) + 'import:' + post.id
            await tx.setting.upsert({
              where: { key: recordKey },
              create: { key: recordKey, value: record },
              update: { value: record },
            })
            if (pending) pending.status = 'published'
            knownIds.add(externalId)
          }
        }
        const value = { startedOn, until, cursor, since: cursor ? since : Math.max(0, until - 86400) }
        await tx.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
        return true
      },
      { timeout: 20_000 }
    )
    if (applied && !cursor) return { complete: true, startedOn }
  }
  return { complete: false, startedOn: facebookSlot(now).day }
}
