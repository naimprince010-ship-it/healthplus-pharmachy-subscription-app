import type { Prisma } from '@prisma/client'
import { describe, expect, it, vi } from 'vitest'
import { ProductAliasConflict, saveProductAliases } from '@/lib/search/product-alias-settings'

function mockTransaction() {
  const setting = {
    findUnique: vi.fn(),
    findMany: vi.fn().mockResolvedValue([]),
    createMany: vi.fn(),
    deleteMany: vi.fn(),
    upsert: vi.fn(),
  }
  return { setting, tx: { setting } as unknown as Prisma.TransactionClient }
}

describe('product search alias settings', () => {
  it('replaces indexed alias keys and deduplicates equivalent spellings', async () => {
    const { tx, setting } = mockTransaction()
    setting.findUnique.mockResolvedValue({ value: ['Previous name'] })
    setting.createMany.mockResolvedValue({ count: 1 })
    await saveProductAliases(tx, 'p1', 'product', ['Name 50ml', 'Name 50 ml'])
    expect(setting.createMany).toHaveBeenCalledWith({
      data: [{ key: 'product-search-alias:name 50ml', value: 'p1' }],
      skipDuplicates: true,
    })
    expect(setting.deleteMany).toHaveBeenCalledWith({
      where: { key: { in: ['product-search-alias:previous name'] }, value: { equals: 'p1' } },
    })
    expect(setting.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: { value: ['Name 50 ml'] } }))
  })

  it('records an empty override so removed pilot names stay removed', async () => {
    const { tx, setting } = mockTransaction()
    await saveProductAliases(tx, 'p1', 'vaseline-8901030913013', [])
    expect(setting.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: { value: [] } }))
  })

  it('rejects a concurrent claim before removing any aliases', async () => {
    const { tx, setting } = mockTransaction()
    setting.createMany.mockResolvedValue({ count: 0 })
    await expect(saveProductAliases(tx, 'p1', 'product', ['Name 50ml'])).rejects.toBeInstanceOf(ProductAliasConflict)
    expect(setting.deleteMany).not.toHaveBeenCalled()
    expect(setting.upsert).not.toHaveBeenCalled()
  })
})
