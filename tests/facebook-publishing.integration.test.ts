import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { runFacebookMarketingJob } from '@/lib/facebook-marketing'
import { facebookSlot } from '@/lib/facebook-rotation'
import { facebookShortCode } from '@/lib/facebook-short-links'
import { GET } from '@/app/go/[code]/route'
import sharp from 'sharp'

// Opt-in test on an isolated loopback database provisioned with prisma db push.
const fixture = vi.hoisted(() => ({ db: undefined as PrismaClient | undefined }))
vi.mock('@/lib/prisma', () => ({
  get prisma() {
    return fixture.db
  },
}))
vi.mock('@/lib/facebook-story-image', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/facebook-story-image')>(),
  productStoryPhoto: async () => Buffer.from('test story photo'),
}))
const dbUrl = process.env.FB_TEST_DATABASE_URL
describe.skipIf(!dbUrl)('Facebook publishing with PostgreSQL claims and mocked external services', () => {
  const fakePage = '108000000000001'
  const site = 'https://shop.example'
  const history = [
    {
      id: fakePage + '_1',
      message: site + '/products/lip',
      created_time: '2026-12-08T14:58:00Z',
      permalink_url: 'https://www.facebook.com/test/posts/1',
    },
  ]
  const sent: string[] = []
  const stories: string[] = []
  const feedPhotos: Blob[] = []
  let simulatedFailure = false
  let stockChange = false
  beforeAll(async () => {
    const url = new URL(dbUrl!)
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) || !/^\/facebook_rotation_test_\d+$/.test(url.pathname))
      throw Error('Test needs its own loopback database')
    fixture.db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) })
    vi.stubEnv('FACEBOOK_PAGE_ID', fakePage)
    vi.stubEnv('FACEBOOK_PAGE_ACCESS_TOKEN', 'test-only')
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', site)
    vi.stubEnv('OPENAI_API_KEY', '')
    for (const [i, slug] of ['lip', 'powder', 'soap', 'shampoo', 'inactive', 'empty', 'medicine'].entries()) {
      const categoryId = i < 2 ? 'makeup' : slug
      await fixture.db.category.upsert({
        where: { id: categoryId },
        update: {},
        create: { id: categoryId, slug: categoryId, name: categoryId },
      })
      await fixture.db.product.create({
        data: {
          id: slug,
          categoryId,
          slug,
          name: slug,
          type: slug === 'medicine' ? 'MEDICINE' : 'GENERAL',
          sellingPrice: 550,
          imageUrl: 'https://img.example/test.jpg',
          stockQuantity: slug === 'empty' ? 0 : 2,
          isActive: slug !== 'inactive',
          createdAt: new Date(2025, 0, i + 1),
        },
      })
    }
    vi.stubGlobal('fetch', async (input: URL | string, init: RequestInit) => {
      const url = new URL(input)
      if (url.origin === site && url.pathname === '/_next/image') {
        const image = await sharp({ create: { width: 800, height: 900, channels: 3, background: '#ded2be' } })
          .png().toBuffer()
        return new Response(Uint8Array.from(image), { headers: { 'content-type': 'image/png' } })
      }
      if (url.hostname === 'graph.facebook.com' && url.pathname.endsWith('/published_posts'))
        return Response.json({ data: history })
      if (url.origin === site && init.method === 'HEAD') {
        if (stockChange)
          await fixture.db!.product.update({
            where: { slug: url.pathname.split('/').pop()! },
            data: { stockQuantity: 0 },
          })
        return new Response(null, { status: 200 })
      }
      if (url.hostname === 'graph.facebook.com' && url.pathname.endsWith('/photo_stories')) {
        stories.push(String((init.body as URLSearchParams).get('photo_id')))
        return Response.json({ success: true, post_id: 'story-' + stories.length })
      }
      if (url.hostname === 'graph.facebook.com' && url.pathname.endsWith('/photos') && init.method === 'POST') {
        if ((init.body as FormData).get('published') === 'false') return Response.json({ id: 'staged-' + sent.length })
        const message = String((init.body as FormData).get('message'))
        const photo = (init.body as FormData).get('source')
        if (photo instanceof Blob) feedPhotos.push(photo)
        sent.push(message)
        if (simulatedFailure) throw new Error('lost response')
        return Response.json({ id: 'photo2', post_id: fakePage + '_2' })
      }
      throw new Error('Unexpected network request in fixture')
    })
  })
  afterAll(async () => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    await fixture.db?.$disconnect()
  })
  it('imports prior posts, survives overlapping runs and reconciles an unknown Facebook response', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-09T03:00:00Z'))
    const run = () => runFacebookMarketingJob({ mode: 'rotation' })
    const preview = await runFacebookMarketingJob({ mode: 'rotation', dryRun: true })
    expect(preview).toHaveProperty('dryRun', true)
    expect(await fixture.db!.setting.count()).toBe(0)
    await Promise.all([run(), run()])
    expect(sent).toHaveLength(1)
    expect(feedPhotos).toHaveLength(1)
    expect(feedPhotos[0].type).toBe('image/jpeg')
    const photoMetadata = await sharp(Buffer.from(await feedPhotos[0].arrayBuffer())).metadata()
    expect(photoMetadata).toMatchObject({ format: 'jpeg', width: 1080, height: 1350 })
    expect(stories).toEqual(['staged-1'])
    expect(sent[0]).toContain('দাম: ৳৫৫০')
    const links = sent[0].match(/https?:\/\/\S+/g) ?? []
    expect(links).toHaveLength(1)
    const [productUrl] = links
    if (!productUrl) throw new Error('Published caption needs a product URL')
    const link = new URL(productUrl)
    const code = facebookShortCode(fakePage, '2026-12-09:am', 'soap')
    expect(link.href).toBe(site + '/go/' + code)
    const response = await GET(new Request(link), { params: Promise.resolve({ code }) })
    expect(response.status).toBe(302)
    const destination = new URL(response.headers.get('location')!, site)
    expect(destination.pathname).toBe('/products/soap')
    expect(destination.searchParams.get('utm_content')).toBe('2026-12-09:am')
    const shortLink = await fixture.db!.setting.findUnique({ where: { key: 'facebook-short-link:' + code } })
    expect(shortLink?.value).toMatchObject({ clicks: 1 })
    const first = await fixture.db!.setting.findUnique({
      where: { key: 'facebook-publication:' + fakePage + ':slot:2026-12-09:am' },
    })
    expect(first?.value).toMatchObject({ status: 'published', productId: 'soap', postId: fakePage + '_2' })
    vi.setSystemTime(new Date('2026-12-09T14:00:00Z'))
    simulatedFailure = true
    await expect(run()).rejects.toThrow('lost response')
    expect(sent).toHaveLength(2)
    expect(sent[1]).toContain('/go/' + facebookShortCode(fakePage, '2026-12-09:pm', 'shampoo'))
    await run()
    expect(sent).toHaveLength(2)
    history.unshift({
      id: fakePage + '_3',
      message: sent[1],
      permalink_url: 'https://www.facebook.com/test/posts/3',
      created_time: new Date().toISOString(),
    })
    await run()
    const recovered = await fixture.db!.setting.findUnique({
      where: { key: 'facebook-publication:' + fakePage + ':slot:' + facebookSlot(new Date()).key },
    })
    expect(recovered?.value).toMatchObject({ status: 'published', postId: fakePage + '_3' })
    expect(stories).toEqual(['staged-1', 'staged-2'])
    vi.setSystemTime(new Date('2026-12-10T03:00:00Z'))
    stockChange = true
    await expect(run()).rejects.toThrow('Product changed')
    expect(sent).toHaveLength(2)
  })
})
