import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET, PATCH, POST } from '@/app/api/admin/products/content/route'
import { detailedSourceHash, sourceHash } from '@/lib/catalog-content'
import { POST as generateSingle } from '@/app/api/ai/product-helper/route'
import { NextRequest } from 'next/server'
import OpenAI from 'openai'
import { CatalogRequestError, requestCatalogDraft, shouldPauseDraftBatch } from '@/lib/catalog-draft-request'

const mocks = vi.hoisted(() => ({
  access: vi.fn(), findProduct: vi.fn(), query: vi.fn(), updateProduct: vi.fn(),
  createDraft: vi.fn(), deleteDraft: vi.fn(), editDraft: vi.fn(), complete: vi.fn(),
}))
vi.mock('@/lib/requireAdmin', () => ({ requireAdmin: mocks.access }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/search-index', () => ({ invalidateSearchIndex: vi.fn() }))
vi.mock('@/lib/openai', () => ({
  isOpenAIConfigured: () => true, defaultModel: 'test',
  getOpenAIClient: () => ({ chat: { completions: { create: mocks.complete } } }),
}))
vi.mock('@/lib/prisma', () => {
  const operations = {
    product: { findFirst: mocks.findProduct, update: mocks.updateProduct },
    productContentDraft: { deleteMany: mocks.deleteDraft, createMany: mocks.createDraft, updateMany: mocks.editDraft },
  }
  return { prisma: { ...operations, $queryRaw: mocks.query, $transaction: (fn: (tx: typeof operations) => unknown) => fn(operations) } }
})
const product = {
  name: 'Shower Gel 400ml', slug: 'shower-gel-400ml', type: 'GENERAL', supplierSku: '123', brandName: 'Example',
  sizeLabel: '400ml', variantLabel: null, ingredients: null, specSummary: null, keyFeatures: null,
  category: { name: 'Body Care' }, description: null, seoTitle: 'Existing title', seoDescription: null,
}
const copy = { description: 'গোসলের জেল।', seoTitle: 'Gel 400ml', seoDescription: 'বাংলা বিবরণ' }
const draft = { revision: 2, sourceHash: sourceHash(product) }
function request(body: object, method: string) {
  return new Request('http://localhost/api/admin/products/content', { method, body: JSON.stringify(body) })
}
const publish = () => PATCH(request({ id: 'p', revision: 2, action: 'publish', copy }, 'PATCH'))

beforeEach(() => {
  vi.resetAllMocks()
  mocks.access.mockResolvedValue({ authorized: true })
  mocks.deleteDraft.mockResolvedValue({ count: 1 })
  mocks.complete.mockResolvedValue({ choices: [{ message: { content: JSON.stringify(copy) } }] })
})

describe('catalog content', () => {
  it('requires admin access before listing, generating or publishing', async () => {
    mocks.access.mockResolvedValue({ authorized: false, response: new Response(null, { status: 403 }) })
    for (const handler of [GET, POST, PATCH]) expect((await handler(request({}, 'POST'))).status).toBe(403)
    expect(mocks.query).not.toHaveBeenCalled()
    expect(mocks.complete).not.toHaveBeenCalled()
  })
  it('generates a persistent draft without changing the live product', async () => {
    mocks.findProduct.mockResolvedValue(product)
    const response = await POST(request({ id: 'p', notes: '400ml label' }, 'POST'))
    expect(response.status).toBe(200)
    expect(mocks.createDraft).toHaveBeenCalledWith({ skipDuplicates: true, data: {
      ...copy, productId: 'p', sourceHash: sourceHash(product), sourceNotes: '400ml label',
    } })
    expect(mocks.updateProduct).not.toHaveBeenCalled()
  })
  it('reuses a completed draft on retry', async () => {
    mocks.findProduct.mockResolvedValue({ ...product, contentDraft: draft })
    expect((await POST(request({ id: 'p' }, 'POST'))).status).toBe(200)
    expect(mocks.complete).not.toHaveBeenCalled()
  })
  it.each(['{invalid json', JSON.stringify({ ...copy, description: product.name })])(
    'saves a factual Bangla review draft when model output is invalid', async content => {
      mocks.findProduct.mockResolvedValue(product)
      mocks.complete.mockResolvedValue({ choices: [{ message: { content } }] })
      expect((await POST(request({ id: 'p' }, 'POST'))).status).toBe(200)
      expect(mocks.createDraft).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ description: `পণ্যের নাম: ${product.name}।` }),
      }))
      expect(mocks.updateProduct).not.toHaveBeenCalled()
    },
  )
  it('leaves a failed generation available for retry', async () => {
    mocks.findProduct.mockResolvedValue(product)
    mocks.complete.mockRejectedValue(new Error('provider unavailable'))
    expect((await POST(request({ id: 'p' }, 'POST'))).status).toBe(502)
    expect(mocks.createDraft).not.toHaveBeenCalled()
  })
  it.each([
    [429, 'insufficient_quota', 429, null],
    [429, 'rate_limit_exceeded', 429, '4'],
    [401, 'invalid_api_key', 503, null],
    [404, 'model_not_found', 503, null],
  ] as const)('classifies provider %s %s for the batch', async (status, code, expected, retryAfter) => {
    mocks.findProduct.mockResolvedValue(product)
    mocks.complete.mockRejectedValue(new OpenAI.APIError(status, { code }, 'private provider details', new Headers({ 'retry-after': '4' })))
    const response = await POST(request({ id: 'p' }, 'POST'))
    expect(response.status).toBe(expected)
    expect(response.headers.get('retry-after')).toBe(retryAfter)
    expect(await response.text()).not.toContain('private provider details')
    expect(mocks.createDraft).not.toHaveBeenCalled()
  })
  it('does not turn a refused response into a completed draft', async () => {
    mocks.findProduct.mockResolvedValue(product)
    mocks.complete.mockResolvedValue({ choices: [{ message: { content: null, refusal: 'refused' } }] })
    expect((await POST(request({ id: 'p' }, 'POST'))).status).toBe(422)
    expect(mocks.createDraft).not.toHaveBeenCalled()
  })
  it('rejects a stale result when product facts change during generation', async () => {
    mocks.findProduct.mockResolvedValueOnce(product).mockResolvedValueOnce({ ...product, sizeLabel: '200ml' })
    expect((await POST(request({ id: 'p' }, 'POST'))).status).toBe(409)
    expect(mocks.createDraft).not.toHaveBeenCalled()
  })
  it('saves review edits against their revision only', async () => {
    mocks.editDraft.mockResolvedValue({ count: 0 })
    expect((await PATCH(request({ id: 'p', revision: 1, action: 'save', copy }, 'PATCH'))).status).toBe(409)
    expect(mocks.editDraft).toHaveBeenCalledWith({ where: { productId: 'p', revision: 1, keyFeatures: null }, data: { ...copy, revision: { increment: 1 } } })
    expect(mocks.updateProduct).not.toHaveBeenCalled()
  })
  it('publishes only missing copy on the matching existing item', async () => {
    mocks.findProduct.mockResolvedValue({ ...product, contentDraft: draft })
    expect((await publish()).status).toBe(200)
    expect(mocks.updateProduct).toHaveBeenCalledWith({ where: { id: 'p' }, data: {
      description: copy.description, seoDescription: copy.seoDescription,
    } })
  })
  it.each([{ description: 'Manual edit' }, { supplierSku: 'other' }, { contentDraft: { ...draft, revision: 3 } }])(
    'preserves concurrent edits', async change => {
      mocks.findProduct.mockResolvedValue({ ...product, contentDraft: draft, ...change })
      expect((await publish()).status).toBe(409)
      expect(mocks.updateProduct).not.toHaveBeenCalled()
    })
})

describe('detailed Bengali drafts', () => {
  const existing = { ...product, type: 'GENERAL' as const, unit: 'pcs', description: 'Previous description', seoKeywords: 'gel' }
  const modelCopy = { ...copy, keyFeatures: ['৪০০ মিলি প্যাক'], specsSummary: 'পরিমাণ ৪০০ মিলি।', seoKeywords: ['গোসলের জেল', 'shower gel'] }
  const full = { ...copy, keyFeatures: modelCopy.keyFeatures[0], specSummary: modelCopy.specsSummary, seoKeywords: modelCopy.seoKeywords.join(', ') }
  const fullDraft = { revision: 2, keyFeatures: full.keyFeatures, sourceHash: detailedSourceHash(existing) }
  const generate = (revision?: number) => POST(request({ id: 'p', mode: 'detailed', revision }, 'POST'))
  const publishFull = () => PATCH(request({ id: 'p', revision: 2, action: 'publish', copy: full }, 'PATCH'))
  beforeEach(() => {
    mocks.findProduct.mockResolvedValue(existing)
    mocks.createDraft.mockResolvedValue({ count: 1 })
    mocks.complete.mockResolvedValue({ choices: [{ message: { content: JSON.stringify(modelCopy) }, finish_reason: 'stop' }] })
  })
  it('uses the single Bengali editor generator and stores all six fields only on the draft', async () => {
    const single = await generateSingle(new NextRequest('http://localhost/api/ai/product-helper', { method: 'POST',
      body: JSON.stringify({ productName: existing.name, brandName: existing.brandName, language: 'bn',
        category: existing.category.name, unit: existing.unit, sizeLabel: existing.sizeLabel,
        productType: existing.type, existingDescription: existing.description }) }))
    expect(single.status).toBe(200)
    expect((await generate()).status).toBe(200)
    expect(mocks.complete.mock.calls[1]).toEqual(mocks.complete.mock.calls[0])
    expect(mocks.createDraft).toHaveBeenCalledWith({ skipDuplicates: true, data: {
      productId: 'p', sourceNotes: '', sourceHash: detailedSourceHash(existing), ...full,
    } })
    expect(mocks.updateProduct).not.toHaveBeenCalled()
  })
  it('upgrades only the chosen revision of an older draft and keeps its verified notes', async () => {
    const old = { ...draft, sourceNotes: 'Verified notes', keyFeatures: null }
    mocks.findProduct.mockResolvedValue({ ...existing, contentDraft: old })
    expect((await generate(1)).status).toBe(409)
    expect(mocks.complete).not.toHaveBeenCalled()
    mocks.editDraft.mockResolvedValue({ count: 1 })
    expect((await generate(2)).status).toBe(200)
    expect(mocks.editDraft).toHaveBeenCalledWith({ where: { productId: 'p', revision: 2, keyFeatures: null },
      data: { ...full, sourceNotes: old.sourceNotes, sourceHash: detailedSourceHash(existing), revision: { increment: 1 } } })
    expect(mocks.updateProduct).not.toHaveBeenCalled()
  })
  it('reuses the detailed draft on retry and publishes the six reviewed fields', async () => {
    mocks.findProduct.mockResolvedValue({ ...existing, contentDraft: fullDraft })
    expect((await generate()).status).toBe(200)
    expect(mocks.complete).not.toHaveBeenCalled()
    expect((await publishFull()).status).toBe(200)
    expect(mocks.updateProduct).toHaveBeenCalledWith({ where: { id: 'p' }, data: full })
  })
  it('rejects an old three-field publish request and preserves product edits made during review', async () => {
    mocks.findProduct.mockResolvedValue({ ...existing, contentDraft: fullDraft })
    expect((await publish()).status).toBe(409)
    mocks.findProduct.mockResolvedValue({ ...existing, seoKeywords: 'manually revised', contentDraft: fullDraft })
    expect((await publishFull()).status).toBe(409)
    expect(mocks.updateProduct).not.toHaveBeenCalled()
  })
  it('keeps incomplete or English-only responses available for retry', async () => {
    mocks.complete.mockResolvedValue({ choices: [{ message: { content: JSON.stringify({ ...modelCopy, description: 'English only' }) } }] })
    expect((await generate()).status).toBe(422)
    expect(mocks.createDraft).not.toHaveBeenCalled()
  })
})

describe('catalog draft batch', () => {
  it('waits for the rate limit and retries the same draft only once', async () => {
    vi.useFakeTimers()
    try {
      const busy = new CatalogRequestError('busy', 429, '4')
      const send = vi.fn().mockRejectedValue(busy)
      const onWait = vi.fn()
      const result = expect(requestCatalogDraft(send, onWait)).rejects.toBe(busy)
      await vi.advanceTimersByTimeAsync(3999)
      expect(send).toHaveBeenCalledTimes(1)
      expect(onWait).toHaveBeenCalledWith(4)
      await vi.advanceTimersByTimeAsync(1)
      await result
      expect(send).toHaveBeenCalledTimes(2)
    } finally { vi.useRealTimers() }
  })
  it.each([[429, null, true], [429, '120', true], [503, null, true], [409, null, false], [422, null, false]] as const)(
    'handles a %i error with retry-after %s', async (status, retryAfter, pause) => {
      const error = new CatalogRequestError('failed', status, retryAfter)
      const send = vi.fn().mockRejectedValue(error)
      await expect(requestCatalogDraft(send, vi.fn())).rejects.toBe(error)
      expect(send).toHaveBeenCalledTimes(1)
      expect(shouldPauseDraftBatch(error)).toBe(pause)
    })
})
