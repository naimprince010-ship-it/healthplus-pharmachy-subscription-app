import { createHash } from 'node:crypto'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'

const prefix = 'facebook-short-link:'
const codePattern = /^[a-zA-Z0-9_-]{8}$/
const linkSchema = z.object({
  page: z.string(),
  slot: z.string(),
  slug: z.string(),
  destination: z.string().startsWith('/products/').refine(value => {
    const url = URL.parse(value, 'https://halalzi.com')
    return url !== null && url.origin === 'https://halalzi.com' && /^\/products\/[^/]+$/.test(url.pathname)
  }),
  clicks: z.number().int().nonnegative(),
})

export function facebookShortCode(page: string, slot: string, slug: string) {
  return createHash('sha256').update(JSON.stringify([page, slot, slug])).digest('base64url').slice(0, 8)
}

export async function saveFacebookShortLink(site: string, page: string, slot: string, slug: string, url: string) {
  const target = new URL(url)
  const link = linkSchema.parse({ page, slot, slug, destination: target.pathname + target.search, clicks: 0 })
  const code = facebookShortCode(page, slot, slug)
  const row = await prisma.setting.upsert({
    where: { key: prefix + code },
    create: { key: prefix + code, value: link },
    update: {},
  })
  const saved = linkSchema.parse(row.value)
  if (saved.page !== page || saved.slot !== slot || saved.slug !== slug || saved.destination !== link.destination) {
    throw new Error('Facebook short link conflicts with an existing destination')
  }
  return new URL('/go/' + code, site).href
}

export async function readFacebookShortLinks(codes: string[]) {
  const keys = [...new Set(codes.filter(code => codePattern.test(code)))].map(code => prefix + code)
  if (!keys.length) return new Map<string, z.infer<typeof linkSchema>>()
  const rows = await prisma.setting.findMany({
    where: { key: { in: keys } },
    select: { key: true, value: true },
  })
  const links = new Map<string, z.infer<typeof linkSchema>>()
  for (const row of rows) {
    const parsed = linkSchema.safeParse(row.value)
    if (parsed.success) links.set(row.key.slice(prefix.length), parsed.data)
  }
  return links
}

export function facebookShortCodeIn(text: string, site: string) {
  const host = new URL(site).hostname.replace(/^www\./i, '')
  for (const match of text.matchAll(/https?:\/\/[^\s<>()[\]]+/gi)) {
    const url = URL.parse(match[0])
    if (url?.hostname.replace(/^www\./i, '') !== host) continue
    const code = /^\/go\/([a-zA-Z0-9_-]{8})\/?$/.exec(url.pathname)?.[1]
    if (code) return code
  }
}

export function isFacebookShortLinkClick(request: Request) {
  return request.method === 'GET'
    && !/bot|crawler|spider|preview|facebookexternalhit|meta-external/i.test(request.headers.get('user-agent') ?? '')
    && !/prefetch|prerender|preview/i.test(
      [request.headers.get('purpose'), request.headers.get('sec-purpose'), request.headers.get('x-purpose')].join(' '),
    )
}

export async function recordFacebookShortLinkClick(code: string) {
  await prisma.$executeRaw`
    UPDATE "Setting"
    SET "value" = jsonb_set("value", '{clicks}', to_jsonb(("value"->>'clicks')::bigint + 1))
    WHERE "key" = ${prefix + code}
  `
}
