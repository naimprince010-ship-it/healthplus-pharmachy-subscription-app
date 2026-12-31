import { beforeEach, expect, it, vi } from 'vitest'
import { GET, HEAD } from '@/app/go/[code]/route'
import { facebookShortCode, facebookShortCodeIn, saveFacebookShortLink } from '@/lib/facebook-short-links'

const db = vi.hoisted(() => ({ upsert: vi.fn(), findMany: vi.fn(), execute: vi.fn() }))
vi.mock('@/lib/prisma', () => ({
  prisma: { setting: { upsert: db.upsert, findMany: db.findMany }, $executeRaw: db.execute },
}))

const site = 'https://halalzi.com'
const slot = '2026-12-09:am'
const slug = 'boots-vitamin-c'
const code = facebookShortCode('page', slot, slug)
const url = site + '/go/' + code
const target = '/products/' + slug + '?utm_source=facebook&utm_medium=organic_social&utm_campaign=product_rotation&utm_content=2026-12-09%3Aam'
const row = { key: 'facebook-short-link:' + code, value: { page: 'page', slot, slug, destination: target, clicks: 3 } }
const params = Promise.resolve({ code })

beforeEach(() => {
  vi.resetAllMocks()
  db.upsert.mockResolvedValue(row)
  db.findMany.mockResolvedValue([row])
  db.execute.mockResolvedValue(1)
})

it('creates a stable branded link without replacing existing click counts', async () => {
  expect(await saveFacebookShortLink(site, 'page', slot, slug, site + target)).toBe(url)
  expect(db.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: {} }))
  expect(facebookShortCode('page', '2026-12-09:pm', slug)).not.toBe(code)
  expect(facebookShortCodeIn('Shop here: ' + url, site)).toBe(code)
  expect(facebookShortCodeIn('https://other.example/go/' + code, site)).toBeUndefined()
})

it('redirects with the stored UTMs and counts the visit once', async () => {
  const response = await GET(new Request(url + '?utm_source=other'), { params })
  expect(response.status).toBe(302)
  expect(response.headers.get('location')).toBe(target)
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(db.execute).toHaveBeenCalledTimes(1)
})

it('redirects previews and HEAD requests without counting them', async () => {
  expect((await HEAD(new Request(url, { method: 'HEAD' }), { params })).status).toBe(302)
  expect((await GET(new Request(url, { headers: { 'user-agent': 'facebookexternalhit/1.1' } }), { params })).status).toBe(302)
  expect((await GET(new Request(url, { headers: { 'sec-purpose': 'prefetch' } }), { params })).status).toBe(302)
  expect(db.execute).not.toHaveBeenCalled()
})

it('does not redirect to an external URL stored in the database', async () => {
  db.findMany.mockResolvedValue([{ ...row, value: { ...row.value, destination: '//other.example/' } }])
  const response = await GET(new Request(url), { params })
  expect(response.status).toBe(404)
  expect(response.headers.has('location')).toBe(false)
  expect(db.execute).not.toHaveBeenCalled()
})
