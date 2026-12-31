import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { graphVersion, receiptPrefix } from './facebook-history'
import { receiptSchema } from './facebook-rotation'
import { facebookOrderPrefix } from './facebook-attribution'
import { trialSlots } from './facebook-caption-trial'
import { facebookShortCode, readFacebookShortLinks } from './facebook-short-links'

export async function getShortLinkReport(page: string) {
  const receipts = await prisma.setting.findMany({
    where: {
      key: { startsWith: receiptPrefix(page) + 'slot:' },
      value: { path: ['status'], equals: 'published' },
    },
    orderBy: { key: 'desc' },
    take: 50,
    select: { value: true },
  })
  const posts = receipts.flatMap(({ value }) => {
    const receipt = receiptSchema.safeParse(value)
    if (!receipt.success) return []
    const { slot, slug } = receipt.data
    return [{ slot, slug, code: facebookShortCode(page, slot, slug) }]
  })
  const links = await readFacebookShortLinks(posts.map(post => post.code))
  const tracked = posts.filter(post => links.has(post.code))
  if (!tracked.length) return []
  const attributions = await prisma.setting.findMany({
    where: {
      key: { startsWith: facebookOrderPrefix },
      OR: tracked.map(post => ({ value: { equals: post.slot } })),
    },
    select: { value: true },
  })
  const orders = new Map<string, number>()
  for (const { value } of attributions) {
    if (typeof value === 'string') orders.set(value, (orders.get(value) ?? 0) + 1)
  }
  return tracked.map(post => ({ ...post, clicks: links.get(post.code)!.clicks, orders: orders.get(post.slot) ?? 0 }))
}

const viewMetric = 'post_total_media_view_unique'
const clickMetric = 'post_clicks_by_type'
const insightsSchema = z.object({
  data: z.array(z.object({ name: z.string(), values: z.array(z.object({ value: z.unknown() })) })),
})
const count = z.number().int().nonnegative()
export function readCaptionMetrics(input: unknown) {
  const data = insightsSchema.safeParse(input)
  const values = data.success ? data.data.data : []
  const views = count.safeParse(values.find(m => m.name === viewMetric)?.values[0]?.value)
  const breakdown = values.find(m => m.name === clickMetric)?.values[0]?.value
  const clicks = z.record(z.string(), count).safeParse(breakdown)
  return { viewers: views.success ? views.data : null, clicks: clicks.success ? clicks.data['link clicks'] ?? 0 : null }
}

async function postMetrics(id: string | undefined, token: string | undefined) {
  if (id && token && /^\d+(?:_\d+)?$/.test(id)) {
    try {
      const url = new URL('https://graph.facebook.com/' + graphVersion() + '/' + id + '/insights')
      url.search = new URLSearchParams({ metric: viewMetric + ',' + clickMetric, period: 'lifetime' }).toString()
      const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store',
        signal: AbortSignal.timeout(3500) })
      if (res.ok) return readCaptionMetrics(await res.json())
    } catch { /* Report missing insights without interrupting order reporting. */ }
  }
  return readCaptionMetrics(null)
}

export async function getCaptionReport(page: string) {
  const prefix = receiptPrefix(page) + 'slot:'
  const receipts = await prisma.setting.findMany({
    where: { key: { in: trialSlots.map(slot => prefix + slot) } }, select: { value: true },
  })
  const posts = receipts.flatMap(row => {
    const receipt = receiptSchema.safeParse(row.value)
    if (!receipt.success || receipt.data.status !== 'published' || !receipt.data.captionTrial) return []
    const { captionTrial, slot, slug, postId } = receipt.data
    return [{ ...captionTrial, slot, slug, postId }]
  }).sort((a, b) => a.slot.localeCompare(b.slot))
  if (!posts.length) return []
  const attributions = await prisma.setting.findMany({
    where: { key: { startsWith: facebookOrderPrefix }, OR: posts.map(p => ({ value: { equals: p.slot } })) },
    select: { value: true },
  })
  const orders = new Map<string, number>()
  for (const row of attributions) if (typeof row.value === 'string')
    orders.set(row.value, (orders.get(row.value) ?? 0) + 1)
  const token = process.env.FACEBOOK_PAGE_ACCESS_TOKEN || process.env.FB_PAGE_ACCESS_TOKEN
  async function withMetrics(p: typeof posts[number]) {
    return { ...p, orders: orders.get(p.slot) ?? 0, ...await postMetrics(p.postId, token) }
  }
  const rows: Awaited<ReturnType<typeof withMetrics>>[] = []
  for (let i = 0; i < posts.length; i += 5)
    rows.push(...await Promise.all(posts.slice(i, i + 5).map(withMetrics)))
  return rows
}
