import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET, PATCH, POST } from '@/app/api/admin/products/content/route'
import { sourceHash } from '@/lib/catalog-content'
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
    expect(mocks.editDraft).toHaveBeenCalledWith({ where: { productId: 'p', revision: 1 }, data: { ...copy, revision: { increment: 1 } } })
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
