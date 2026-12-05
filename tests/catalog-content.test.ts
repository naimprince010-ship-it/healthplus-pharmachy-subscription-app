import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET, PATCH, POST } from '@/app/api/admin/products/content/route'
import { sourceHash } from '@/lib/catalog-content'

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
  it('leaves a failed generation available for retry', async () => {
    mocks.findProduct.mockResolvedValue(product)
    mocks.complete.mockRejectedValue(new Error('provider unavailable'))
    expect((await POST(request({ id: 'p' }, 'POST'))).status).toBe(502)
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
