import { afterEach, describe, expect, it, vi } from 'vitest'
import sharp from 'sharp'
import { publishProductStory } from '@/lib/facebook-stories'
import { productStoryPhoto } from '@/lib/facebook-story-image'
import type { Receipt } from '@/lib/facebook-rotation'

const db = vi.hoisted(() => ({ updateMany: vi.fn() }))
vi.mock('@/lib/prisma', () => ({ prisma: { setting: db } }))
const credentials = { pageId: '1234', token: 'test-only' }
const receipt: Receipt = { productId: 'cream', categoryId: 'skin', slug: 'cream', slot: '2026-12-10:am',
  round: 1, time: '2026-12-10T03:00:00.000Z', status: 'published', story: { status: 'pending' } }

function scenario() {
  let saved: Receipt = structuredClone(receipt)
  db.updateMany.mockImplementation(async ({ where, data }) => {
    if (JSON.stringify(where.value.equals) !== JSON.stringify(saved)) return { count: 0 }
    saved = structuredClone(data.value)
    return { count: 1 }
  })
  const fetcher = vi.fn()
  vi.stubGlobal('fetch', fetcher)
  const photo = vi.fn(async (): Promise<Buffer | null> => Buffer.from('Photo'))
  const run = (r: Receipt = saved) => publishProductStory(credentials, 'test-slot', r, photo)
  return { run, photo, fetcher, saved: () => saved }
}
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks() })

describe('Facebook product Stories', () => {
  it('claims one Story, uploads private media, and publishes only its new photo ID', async () => {
    const s = scenario()
    s.fetcher.mockResolvedValueOnce(Response.json({ id: '321' }))
      .mockResolvedValueOnce(Response.json({ success: true, post_id: 'story-1' }))
    await Promise.all([s.run(), s.run()])
    await s.run()
    expect(s.fetcher).toHaveBeenCalledTimes(2)
    const [[uploadUrl, upload], [publishUrl, publish]] = s.fetcher.mock.calls
    expect(uploadUrl).toMatch(/\/1234\/photos$/)
    expect(upload.body.get('source').type).toBe('image/jpeg')
    expect(upload.body.get('published')).toBe('false')
    expect(publishUrl).toMatch(/\/1234\/photo_stories$/)
    expect(publish.body.get('photo_id')).toBe('321')
    expect(s.saved().story).toEqual({ status: 'published', postId: 'story-1' })
  })
  it('recovers a lost response by checking Meta without repeating the public write', async () => {
    const s = scenario()
    s.fetcher.mockResolvedValueOnce(Response.json({ id: '321' })).mockRejectedValueOnce(Error('timeout'))
    expect(await s.run()).toBe('unconfirmed')
    s.fetcher.mockResolvedValueOnce(Response.json({ data: [] }))
    expect(await s.run()).toBe('unconfirmed')
    s.fetcher.mockResolvedValueOnce(Response.json({ data: [{ media_id: '321', post_id: '777', status: 'PUBLISHED' }] }))
    expect(await s.run()).toBe('published')
    expect(s.photo).toHaveBeenCalledTimes(1)
    expect(s.fetcher.mock.calls.filter(([url]) => url.endsWith('/photo_stories'))).toHaveLength(1)
  })
  it('keeps the feed published after a definite rejection and allows a same-slot retry', async () => {
    const s = scenario()
    s.fetcher.mockResolvedValueOnce(Response.json({ id: '321' }))
      .mockResolvedValueOnce(Response.json({ error: { code: 200 } }, { status: 403 }))
    expect(await s.run()).toBe('failed')
    expect(s.saved()).toMatchObject({ status: 'published', story: { status: 'failed' } })
    s.fetcher.mockResolvedValueOnce(Response.json({ id: '322' }))
      .mockResolvedValueOnce(Response.json({ success: true, post_id: '778' }))
    expect(await s.run()).toBe('published')
  })
  it('ignores pre-rollout and unconfirmed feed posts and skips unavailable photo products', async () => {
    const s = scenario()
    await s.run({ ...receipt, story: undefined })
    await s.run({ ...receipt, status: 'sending' })
    expect(s.photo).not.toHaveBeenCalled()
    s.photo.mockResolvedValueOnce(null)
    expect(await s.run()).toBe('skipped')
    await s.run()
    expect(s.photo).toHaveBeenCalledTimes(1)
    expect(s.fetcher).not.toHaveBeenCalled()
  })
  it('makes a portrait JPEG with the real product photo and uses the storefront image service', async () => {
    const input = await sharp({ create: { width: 100, height: 100, channels: 3, background: '#d62010' } }).png().toBuffer()
    const read = vi.fn().mockResolvedValue(new Response(new Uint8Array(input), {headers: {'Content-Type':'image/png'}}))
    vi.stubGlobal('fetch', read)
    const card = await productStoryPhoto('https://shop.example', '/images/cream.png', 'Gel & Cream 50ml', 750)
    expect(read.mock.calls[0][0].origin).toBe('https://shop.example')
    expect(read.mock.calls[0][0].searchParams.get('url')).toBe('/images/cream.png')
    expect(await sharp(card).metadata()).toMatchObject({ width: 1080, height: 1920, format: 'jpeg' })
    const center = await sharp(card).extract({ left: 540, top: 800, width: 1, height: 1 }).raw().toBuffer()
    expect(center[0]).toBeGreaterThan(180)
    expect(center[1]).toBeLessThan(70)
  })
})
