import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET as cron } from '@/app/api/cron/catalog-content/route'
import { GET as adminStatus, PATCH as configure } from '@/app/api/admin/products/content/automation/route'
import { PATCH as review } from '@/app/api/admin/products/content/route'
import { configureAutomation, runCatalogAutomation } from '@/lib/catalog-automation'
import { proposeAliases } from '@/lib/ai/catalog-automation-copy'
import { jobKey } from '@/lib/catalog-automation-store'
import { productAliasesKey } from '@/lib/search/product-aliases'

const mock = vi.hoisted(() => ({
  generate: vi.fn(), admin: vi.fn(), configured: vi.fn(), raw: vi.fn(), product: vi.fn(), update: vi.fn(),
  createDraft: vi.fn(), deleteDraft: vi.fn(), editDraft: vi.fn(), settings: new Map<string, unknown>(),
  transaction: vi.fn(), owners: vi.fn(),
}))
vi.mock('@/lib/requireAdmin', () => ({ requireAdmin: mock.admin }))
vi.mock('@/lib/openai', () => ({
  defaultModel: 'test', isOpenAIConfigured: mock.configured,
  getOpenAIClient: () => ({ chat: { completions: { create: mock.generate } } }),
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/search-index', () => ({ invalidateSearchIndex: vi.fn() }))
vi.mock('@/lib/prisma', () => {
  const tx = {
    $queryRaw: mock.raw,
    product: { findFirst: mock.product, update: mock.update },
    productContentDraft: { createMany: mock.createDraft, updateMany: mock.editDraft, deleteMany: mock.deleteDraft },
    setting: {
      createMany: vi.fn(),
      findUnique: async ({ where }: { where: { key: string } }) => ({ value: mock.settings.get(where.key) }),
      findMany: mock.owners,
      upsert: async ({ create }: { create: { key: string; value: unknown } }) => mock.settings.set(create.key, create.value),
      update: async ({ where, data }: { where: { key: string }; data: { value: unknown } }) => mock.settings.set(where.key, data.value),
      delete: async ({ where }: { where: { key: string } }) => mock.settings.delete(where.key),
    },
  }
  return { prisma: { ...tx, $transaction: mock.transaction.mockImplementation(fn => fn(tx)) } }
})

const product = { id: 'sku', name: 'Demo Bright Serum 50ml', brandName: 'Demo', sizeLabel: '50ml', variantLabel: null,
  slug: 'demo-serum-50ml', category: { name: 'Skin' }, type: 'GENERAL', purchasePrice: 345, stockQuantity: 12 }
const copy = { description: 'ডেমো সিরাম পঞ্চাশ মিলি।', keyFeatures: 'একটি টিউব', specSummary: '৫০ মিলি',
  seoTitle: 'Demo Bright Serum 50ml', seoDescription: 'ডেমো সিরাম', seoKeywords: 'Demo, demo, Serum' }
const suggestion = 'Demo Glow Serum 50ml'
const version = 'a'.repeat(32)
const control = () => mock.settings.get('catalog-automation:control')
const response = (content: unknown) => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(content) } }] })
const request = (body: unknown) => new Request('http://localhost', { method: 'PATCH', body: JSON.stringify(body) })
const start = (dailyLimit = 288) => configureAutomation({ enabled: true, dailyLimit })
let fingerprint: string
beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-01T17:56:00Z'))
  vi.stubEnv('CRON_SECRET', 'fake-authorization')
  mock.settings.clear()
  mock.admin.mockResolvedValue({ authorized: true })
  mock.configured.mockReturnValue(true)
  mock.owners.mockResolvedValue([])
  mock.product.mockResolvedValue(product)
  mock.createDraft.mockResolvedValue({ count: 1 })
  mock.generate.mockResolvedValue(response({ ...copy, searchAliases: [suggestion] }))
  fingerprint = version
  mock.raw.mockImplementation(async (sql: TemplateStringsArray) => {
    const query = sql.join(' ')
    if (query.includes('FOR UPDATE')) return [{ value: control() }]
    if (query.includes('SELECT p.id,')) return [{ id: 'sku', version, attempts: 0 }]
    if (query.includes('AS version')) return [{ version: fingerprint }]
    throw new Error('Unexpected SQL')
  })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs() })

describe('catalog automation', () => {
  it('fails closed without a valid cron token or authenticated admin', async () => {
    expect((await cron(new Request('https://example.test?secret=fake-authorization'))).status).toBe(401)
    vi.stubEnv('CRON_SECRET', '')
    expect((await cron(new Request('https://example.test'))).status).toBe(503)
    expect((await configure(request({ enabled: true, dailyLimit: 96 }))).status).toBe(503)
    mock.admin.mockResolvedValue({ authorized: false, response: new Response(null, { status: 403 }) })
    expect((await adminStatus()).status).toBe(403)
    expect((await configure(request({ enabled: true, dailyLimit: 96 }))).status).toBe(403)
    expect(mock.transaction).not.toHaveBeenCalled()
  })
  it('rejects invalid limits, defaults off and does not call AI without configuration', async () => {
    for (const dailyLimit of [0, 1.5, 289]) {
      expect((await configure(request({ enabled: true, dailyLimit }))).status).toBe(400)
    }
    expect(await runCatalogAutomation()).toBe('disabled')
    await start()
    mock.configured.mockReturnValue(false)
    expect(await runCatalogAutomation()).toBe('unconfigured')
    expect(mock.generate).not.toHaveBeenCalled()
  })
  it('drops wrong sizes, duplicates, bare brand and invalid names, preserving all 20 slots', () => {
    const existing = Array.from({ length: 19 }, (_, i) => 'Demo option ' + i + ' 50ml')
    expect(proposeAliases(product, existing, ['demo option 1 ৫০ মিলি', product.name, 'Demo', '50ml', 'Demo ৫০ মিলি',
      'Demo Glow Serum 5ml', 'Demo serum', suggestion, 'Demo 2 50ml'])).toEqual([suggestion])
    expect(proposeAliases(product, [...existing, 'another'], [suggestion])).toEqual([])
  })
  it('makes one bounded request and only writes a review draft, with no private stock or cost in the prompt', async () => {
    await start()
    const res = await cron(new Request('https://example.test', { headers: { Authorization: 'Bearer fake-authorization' } }))
    expect(await res.json()).toEqual({ outcome: 'review' })
    expect(await runCatalogAutomation()).toBe('scheduled')
    expect(mock.generate).toHaveBeenCalledTimes(1)
    expect(mock.generate.mock.calls[0][1]).toMatchObject({ maxRetries: 0, timeout: 40000 })
    const format = mock.generate.mock.calls[0][0].response_format
    expect(format).toMatchObject({ type: 'json_schema', json_schema: { strict: true, schema: { additionalProperties: false } } })
    expect(format.json_schema.schema.required.sort()).toEqual([...Object.keys(copy), 'searchAliases'].sort())
    expect(Object.keys(format.json_schema.schema.properties).sort()).toEqual(format.json_schema.schema.required)
    expect(mock.generate.mock.calls[0][0].messages[1].content).not.toMatch(/purchasePrice|stockQuantity/)
    expect(mock.createDraft.mock.calls[0][0]).toMatchObject({ skipDuplicates: true,
      data: { sourceHash: 'auto:' + version, seoKeywords: 'Demo, Serum', description: copy.description } })
    expect(mock.settings.get(jobKey('sku'))).toMatchObject({ state: 'review', suggestions: [suggestion] })
    expect(mock.update).not.toHaveBeenCalled()
    expect(mock.settings.has(productAliasesKey('sku'))).toBe(false)
  })
  it('normalizes lists from product content models without an extra request', async () => {
    await start()
    mock.generate.mockResolvedValueOnce(response({ ...copy, keyFeatures: ['ফেসওয়াশ', '50ml'],
      seoKeywords: ['Demo', 'Serum', 'demo'], searchAliases: [suggestion] }))
    expect(await runCatalogAutomation()).toBe('review')
    expect(mock.generate).toHaveBeenCalledTimes(1)
    expect(mock.createDraft.mock.calls[0][0].data).toMatchObject({ keyFeatures: 'ফেসওয়াশ\n50ml', seoKeywords: 'Demo, Serum' })
  })
  it('rejects an incomplete listing and only reports the names of invalid fields', async () => {
    await start()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      mock.generate.mockResolvedValueOnce(response({ ...copy, specSummary: '', searchAliases: [] }))
      expect(await runCatalogAutomation()).toBe('invalid')
      expect(warn).toHaveBeenCalledWith('Catalog draft rejected', { reason: 'invalid_fields', fields: ['specSummary'] })
      expect(mock.createDraft).not.toHaveBeenCalled()
    } finally { warn.mockRestore() }
  })
  it('retains metering through pause/resume and resets at midnight in Bangladesh', async () => {
    await start(1)
    await runCatalogAutomation()
    await configureAutomation({ enabled: false, dailyLimit: 1 })
    await start(1)
    expect(await runCatalogAutomation()).toBe('limit')
    vi.setSystemTime(new Date('2026-12-01T18:00:00Z'))
    expect(await runCatalogAutomation()).toBe('review')
    expect(mock.generate).toHaveBeenCalledTimes(2)
  })
  it('drops results if a product changed during generation', async () => {
    await start()
    mock.generate.mockImplementationOnce(async () => {
      fingerprint = 'b'.repeat(32)
      return response({ ...copy, searchAliases: [] })
    })
    expect(await runCatalogAutomation()).toBe('changed')
    expect(mock.createDraft).not.toHaveBeenCalled()
  })
  it('honors a pause while the model was working', async () => {
    await start()
    mock.generate.mockImplementationOnce(async () => {
      await configureAutomation({ enabled: false, dailyLimit: 288 })
      return response({ ...copy, searchAliases: [] })
    })
    expect(await runCatalogAutomation()).toBe('paused')
    expect(mock.createDraft).not.toHaveBeenCalled()
  })
  it('does not replace a draft added concurrently', async () => {
    await start()
    mock.createDraft.mockResolvedValueOnce({ count: 0 })
    expect(await runCatalogAutomation()).toBe('changed')
    expect(mock.settings.has(jobKey('sku'))).toBe(false)
    expect(mock.editDraft).not.toHaveBeenCalled()
  })
  it('backs off invalid responses and pauses after three consecutive errors', async () => {
    await start()
    mock.generate.mockResolvedValue(response({ ...copy, description: 'English only', searchAliases: [] }))
    for (let i = 0; i < 3; i++) {
      expect(await runCatalogAutomation()).toBe('invalid')
      expect(mock.settings.get(jobKey('sku'))).toMatchObject({ state: 'retry', reason: 'invalid' })
      vi.setSystemTime(Date.now() + 3600000)
    }
    expect(control()).toMatchObject({ enabled: false, used: 2, failures: 3 })
    expect(mock.createDraft).not.toHaveBeenCalled()
  })
  it('stops for a billing error without exposing provider details', async () => {
    await start()
    mock.generate.mockRejectedValueOnce({ code: 'insufficient_quota', message: 'private' })
    expect(await runCatalogAutomation()).toBe('quota')
    expect(await runCatalogAutomation()).toBe('disabled')
    expect(JSON.stringify([...mock.settings])).not.toContain('private')
  })
  it('checks version and total alias capacity before any publication', async () => {
    const body = { id: 'sku', revision: 10000, autoHash: 'auto:' + version, action: 'publish', copy, suggestions: [suggestion] }
    mock.settings.set(productAliasesKey('sku'), Array.from({ length: 20 }, (_, i) => 'name ' + i))
    expect((await review(request(body))).status).toBe(400)
    fingerprint = 'b'.repeat(32)
    expect((await review(request(body))).status).toBe(409)
    expect(mock.deleteDraft).not.toHaveBeenCalled()
    expect(mock.update).not.toHaveBeenCalled()
  })
})
