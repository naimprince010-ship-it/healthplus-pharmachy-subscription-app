import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { defaultProductAliases, findProductAliasSku, normalizeProductAlias, productAliasesKey, searchAliasKey } from './product-aliases'

export const productAliasSchema = z.string().trim().min(2).max(160).refine(alias =>
  (normalizeProductAlias(alias).match(/\p{L}/gu)?.length ?? 0) >= 2,
  'বিকল্প সার্চ নামে অন্তত দুটি অক্ষর দিন।',
)
export const aliasLimit = 20
export const productAliasesSchema = z.array(productAliasSchema).max(aliasLimit, 'সর্বোচ্চ ২০টি বিকল্প সার্চ নাম দেওয়া যাবে।')

export class ProductAliasConflict extends Error {
  constructor() {
    super('এই বিকল্প সার্চ নামটি অন্য একটি পণ্যে ব্যবহৃত হচ্ছে।')
  }
}

export async function loadProductAliases(id: string, slug: string, db: Prisma.TransactionClient = prisma) {
  const saved = await db.setting.findUnique({
    where: { key: productAliasesKey(id) },
    select: { value: true },
  })
  return Array.isArray(saved?.value)
    ? saved.value.filter((alias): alias is string => typeof alias === 'string')
    : defaultProductAliases(slug)
}

// Called after updating the product row, in the same transaction. Concurrent edits
// to one product serialize on that row, and the unique Setting key protects aliases.
export async function saveProductAliases(tx: Prisma.TransactionClient, id: string, slug: string, aliases: string[]) {
  const productKey = productAliasesKey(id)
  const previous = await tx.setting.findUnique({ where: { key: productKey }, select: { value: true } })
  const previousKeys = Array.isArray(previous?.value)
    ? previous.value.filter((alias): alias is string => typeof alias === 'string').map(searchAliasKey)
    : []
  const next = new Map(aliases.map(alias => [searchAliasKey(alias), alias]))
  const existing = await tx.setting.findMany({ where: { key: { in: [...next.keys()] } }, select: { key: true, value: true } })
  if (existing.some(entry => entry.value !== id) || aliases.some(alias => {
    const sku = findProductAliasSku(alias)
    return sku && !slug.endsWith('-' + sku)
  })) {
    throw new ProductAliasConflict()
  }

  const ownedKeys = new Set(existing.map(entry => entry.key))
  const newKeys = [...next.keys()].filter(key => !ownedKeys.has(key)).sort()
  if (newKeys.length) {
    const result = await tx.setting.createMany({
      data: newKeys.map(key => ({ key, value: id })),
      skipDuplicates: true,
    })
    if (result.count !== newKeys.length) throw new ProductAliasConflict()
  }
  const removedKeys = previousKeys.filter(key => !next.has(key))
  if (removedKeys.length) {
    await tx.setting.deleteMany({ where: { key: { in: removedKeys }, value: { equals: id } } })
  }
  const value = [...next.values()]
  await tx.setting.upsert({
    where: { key: productKey },
    create: { key: productKey, value },
    update: { value },
  })
}
