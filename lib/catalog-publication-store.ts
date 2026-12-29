import { randomUUID } from 'node:crypto'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import type { AutomatedCopy } from '@/lib/ai/catalog-automation-copy'
import { draftSourceSelect } from '@/lib/catalog-content'
import { sourceVersion, writeJob } from '@/lib/catalog-automation-store'
import { aliasLimit, loadProductAliases, productAliasesSchema, saveProductAliases } from '@/lib/search/product-alias-settings'
import { productAliasesKey, searchAliasKey } from '@/lib/search/product-aliases'

type Tx = Prisma.TransactionClient
const undoKey = (id: string) => 'catalog-automation:undo:' + id
const columns = ['description', 'keyFeatures', 'specSummary', 'seoTitle', 'seoDescription', 'seoKeywords'] as const
const previousFields = z.partialRecord(z.enum(columns), z.string().nullable())
const receiptSchema = z.object({
  token: z.string().uuid(), version: z.string(), before: previousFields,
  aliasesBefore: z.array(z.string()).nullable(), createdKeys: z.array(z.string()), added: z.array(z.string()),
  time: z.number(),
})
export const restoreInput = z.object({ id: z.string().min(1).max(128), token: z.string().uuid() }).strict()

export async function publishedItems(tx: Tx, offset: number) {
  return tx.$queryRaw<{ id: string; name: string; slug: string; token: string; created: Date; added: number }[]>`
    SELECT p.id, p.name, p.slug, s.value->>'token' AS token, s."updatedAt" AS created,
      jsonb_array_length(s.value->'added') AS added
    FROM "Setting" s JOIN "Product" p ON s.key = 'catalog-automation:undo:' || p.id
    WHERE p."deletedAt" IS NULL ORDER BY s."updatedAt" DESC, p.id LIMIT 11 OFFSET ${offset}`
}

// The worker checks the source fingerprint before calling this in a serializable
// transaction. Re-read visibility and draft ownership, which are not part of it.
export async function publishVerified(tx: Tx, id: string, version: string, result: AutomatedCopy | null) {
  const product = await tx.product.findFirst({ where: { id, deletedAt: null, isActive: true, type: 'GENERAL',
    category: { isMedicineCategory: false }, medicine: null, contentDraft: null },
    select: draftSourceSelect })
  if (!product || await tx.setting.findUnique({ where: { key: undoKey(id) } })) return 'changed'
  if (!result) {
    await writeJob(tx, id, { state: 'skipped', version })
    return 'skipped'
  }
  const before: z.infer<typeof previousFields> = {}
  const patch: Partial<Record<typeof columns[number], string>> = {}
  for (const field of columns) {
    if (!product[field]?.trim()) {
      before[field] = product[field]
      patch[field] = result[field]
    }
  }
  const existing = await loadProductAliases(id, product.slug, tx)
  const prior = await tx.setting.findUnique({ where: { key: productAliasesKey(id) } })
  const keys = [...existing, ...result.searchAliases].map(searchAliasKey)
  const owned = await tx.setting.findMany({ where: { key: { in: keys } }, select: { key: true } })
  const blocked = new Set(owned.map(row => row.key))
  const added = result.searchAliases.filter(alias => !blocked.has(searchAliasKey(alias))).slice(0, Math.max(0, aliasLimit - existing.length))
  if (!Object.keys(patch).length && !added.length) {
    await writeJob(tx, id, { state: 'unchanged', version })
    return 'unchanged'
  }
  if (Object.keys(patch).length) await tx.product.update({ where: { id }, data: patch })
  const createdKeys: string[] = []
  if (added.length) {
    const combined = productAliasesSchema.parse([...existing, ...added])
    await saveProductAliases(tx, id, product.slug, combined)
    createdKeys.push(...combined.map(searchAliasKey).filter(key => !blocked.has(key)))
  }
  const receipt = receiptSchema.parse({ before, aliasesBefore: prior?.value ?? null, added, createdKeys,
    time: Date.now(), token: randomUUID(), version: await sourceVersion(tx, id) })
  await tx.setting.create({ data: { key: undoKey(id), value: receipt } })
  await writeJob(tx, id, { state: 'autoPublished', version: receipt.version })
  return 'autoPublished'
}

export async function restorePublication(tx: Tx, { id, token }: z.infer<typeof restoreInput>) {
  const key = undoKey(id)
  const saved = await tx.setting.findUnique({ where: { key } })
  const receipt = receiptSchema.safeParse(saved?.value)
  if (!receipt.success || receipt.data.token !== token) return null
  const { before, aliasesBefore, added, createdKeys, version } = receipt.data
  const product = await tx.product.findFirst({ where: { id, deletedAt: null, contentDraft: null }, select: { slug: true } })
  if (!product || await sourceVersion(tx, id) !== version) return null
  if (added.length) {
    const owners = await tx.setting.findMany({ where: { key: { in: createdKeys } }, select: { value: true } })
    if (owners.length !== createdKeys.length || owners.some(row => row.value !== id)) return null
    await tx.setting.deleteMany({ where: { key: { in: createdKeys }, value: { equals: id } } })
    const where = { key: productAliasesKey(id) }
    if (aliasesBefore === null) await tx.setting.delete({ where })
    else await tx.setting.update({ where, data: { value: aliasesBefore } })
  }
  if (Object.keys(before).length) await tx.product.update({ where: { id }, data: before })
  await tx.setting.delete({ where: { key } })
  await writeJob(tx, id, { state: 'restored', version: await sourceVersion(tx, id) })
  return product
}
