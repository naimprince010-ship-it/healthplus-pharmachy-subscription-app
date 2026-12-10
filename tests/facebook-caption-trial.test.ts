import { afterEach, describe, expect, it, vi } from 'vitest'
import { buyerNeed, comparablePrice, patternForSlot, trialSlots } from '@/lib/facebook-caption-trial'
import { chooseFacebookProduct, type Receipt } from '@/lib/facebook-rotation'
import { composeFacebookCaption, productLink, runFacebookMarketingJob } from '@/lib/facebook-marketing'
import { readCaptionMetrics } from '@/lib/facebook-caption-report'
import { validPostSlot } from '@/lib/facebook-attribution'
const database = vi.hoisted(() => ({ product: { findFirst: vi.fn() }, $transaction: vi.fn() }))
vi.mock('@/lib/prisma', () => ({ prisma: database }))
vi.mock('@/lib/facebook-story-image', () => ({ productStoryPhoto: vi.fn() }))
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.clearAllMocks() })

describe('Bangladesh Facebook caption trial', () => {
  it('allocates both formats seven mornings and seven evenings and stops after 14 days', () => {
    expect(trialSlots).toHaveLength(28)
    for (const time of ['am', 'pm'])
      for (const pattern of ['product_price', 'skin_need'])
        expect(trialSlots.filter(s => s.endsWith(time) && patternForSlot(s) === pattern)).toHaveLength(7)
    for (const am of trialSlots.filter(s => s.endsWith('am')))
      expect(patternForSlot(am)).not.toBe(patternForSlot(am.replace('am', 'pm')))
    expect(patternForSlot('2026-12-10:pm')).toBeUndefined()
    expect(patternForSlot('2026-12-25:am')).toBeUndefined()
  })

  it('uses verified product text, the same price and one tagged URL for each format', () => {
    const item = { name: 'CeraVe Moisturising Cream Dry very Dry Skin 340g', brandName: 'CeraVe', sizeLabel: '340g' }
    for (const pattern of ['product_price', 'skin_need'] as const) {
      const slot = '2026-12-11:am'
      const url = productLink('https://halalzi.com', 'cream', slot, pattern)
      const caption = composeFacebookCaption(item, '', 3000, url, pattern)
      expect(caption.match(/https:\/\//g)).toHaveLength(1)
      expect(caption.match(/340g/g)).toHaveLength(1)
      expect(caption.split('\n')[0]).toBe(pattern === 'product_price'
        ? item.name + ' — ৳৩,০০০' : buyerNeed(item.name) + ' ' + item.name)
      const query = new URL(url).searchParams
      expect(query.get('hz_pattern')).toBe(pattern)
      expect(query.get('utm_term')).toBe(pattern)
      expect(validPostSlot(query.get('utm_content'), Date.UTC(2026, 11, 12))).toBe(true)
    }
    const plain = productLink('https://halalzi.com', 'cream', '2026-12-25:am')
    expect(plain).not.toContain('hz_pattern')
    expect(composeFacebookCaption(item, 'আগের সূচনা', 3000, plain)).toMatch(/^আগের সূচনা/)
    expect(() => composeFacebookCaption({ ...item, name: 'https://elsewhere.test/lipstick' }, '', 500, plain, 'skin_need')).toThrow()
  })

  it('prefers comparable available stock without advancing a global round or reusing posted products', () => {
    const now = new Date('2026-12-11T14:00:00Z')
    const items = ['first','far','other','close'].map((id, i) => ({
      id, categoryId: i === 2 ? 'hair' : 'skin', price: [1000, 1250, 1000, 800][i], createdAt: new Date(i),
    }))
    const receipts: Receipt[] = [{ slot:'2026-12-11:am', slug:'first', productId:'first', categoryId:'skin',
      round:1, status:'published', time:'2026-12-11T03:00:00Z', captionTrial:{pattern:'product_price',price:1000} }]
    const prefer = (p: typeof items[number]) => p.categoryId === 'skin' && comparablePrice(p.price, 1000)
    expect(chooseFacebookProduct(items, receipts, now, 'rotation', prefer)?.id).toBe('close')
    expect(chooseFacebookProduct(items.slice(0,3), receipts, now, 'rotation', prefer)?.id).toBe('other')
    expect(comparablePrice(1201,1000)).toBe(false)
    expect(buyerNeed('Nail Polish Remover')).toBeUndefined()
    expect(buyerNeed('Premium Basmati Rice')).toBeUndefined()
  })

  it('previews both slots and falls back without tagging a mismatched evening product', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://store.example')
    vi.stubEnv('OPENAI_API_KEY', '')
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 200 })))
    const catalog = ['Cream A', 'Cream B', 'Shampoo'].map((title, i) => ({
      id: String(i), slug: 'product-' + i, name: i < 2 ? 'Moisturising ' + title : title,
      brandName: null, sizeLabel: null, imageUrl: null, categoryId: i < 2 ? 'face' : 'hair',
      sellingPrice: i === 1 ? 1100 : 1000, createdAt: new Date(i + 1),
    }))
    const history: {key: string; value: Receipt}[] = []
    const find = async (args: {where: {id: string}}) => catalog.find(p => p.id === args.where.id)
    database.product.findFirst.mockImplementation(find)
    database.$transaction.mockImplementation(async callback => callback({
      setting: { findMany: async () => history },
      product: { findMany: async () => catalog, findFirst: find },
    }))
    const run = () => runFacebookMarketingJob({ mode: 'rotation', dryRun: true })
    vi.setSystemTime('2026-12-11T03:00:00Z')
    expect(await run()).toMatchObject({product:{id:'0',productUrl:expect.stringContaining('hz_pattern=product_price')}})
    history.push({key:'record', value:{status:'published', productId:'0', slug:'product-0', categoryId:'face', round:1,
      slot:'2026-12-11:am', time:new Date().toISOString(),captionTrial:{pattern:'product_price',price:1000}}})
    vi.setSystemTime('2026-12-11T14:00:00Z')
    expect(await run()).toMatchObject({product:{id:'1',productUrl:expect.stringContaining('hz_pattern=skin_need')}})
    catalog[1].sellingPrice = 2000
    expect(await run()).toMatchObject({product:{id:'2',productUrl:expect.not.stringContaining('hz_pattern')}})
  })

  it('separates link clicks from photo clicks and missing Meta insights from zero', () => {
    expect(readCaptionMetrics({ data:[
      {name:'post_total_media_view_unique',values:[{value:120}]},
      {name:'post_clicks_by_type',values:[{value:{'link clicks':3,'photo view':7}}]},
    ] })).toEqual({viewers:120,clicks:3})
    expect(readCaptionMetrics({data:[{name:'post_clicks_by_type',values:[{value:{'photo view':9}}]}]})).toEqual({viewers:null,clicks:0})
    expect(readCaptionMetrics({error:{code:200}})).toEqual({viewers:null,clicks:null})
  })
})
