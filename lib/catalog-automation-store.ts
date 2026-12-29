import { Prisma } from '@prisma/client'
import { normalizeProductAlias } from '@/lib/search/product-aliases'
import { aliasLimit, loadProductAliases, saveProductAliases } from '@/lib/search/product-alias-settings'
import type { AutomatedCopy } from '@/lib/ai/catalog-automation-copy'

type Tx = Prisma.TransactionClient
export const jobKey = (id: string) => 'catalog-automation:item:' + id
export const autoPrefix = 'auto:'
export const maxAttempts = 3

// Only fields used for writing or identifying a SKU belong in this checksum.
// Frequent stock/price syncs must not restart completed content work.
const fingerprint = Prisma.sql`md5(jsonb_build_array(p.name, p.slug, p.type, p."supplierSku",
  p."brandName", p."sizeLabel", p."variantLabel", p.unit, c.name, p.ingredients, p.description,
  p."keyFeatures", p."specSummary", p."seoTitle", p."seoDescription", p."seoKeywords", a.value)::text)`
const source = Prisma.sql`FROM "Product" p JOIN "Category" c ON c.id = p."categoryId"
  LEFT JOIN "Setting" a ON a.key = 'product-search-aliases:' || p.id`

export async function sourceVersion(tx: Tx, id: string) {
  const [row] = await tx.$queryRaw<{ version: string }[]>`SELECT ${fingerprint} AS version
    ${source} WHERE p.id = ${id} AND p."deletedAt" IS NULL`
  return row?.version
}

export async function nextCandidate(tx: Tx, now: number, direct = false) {
  const [row] = await tx.$queryRaw<{ id: string; version: string; attempts: number }[]>`
    SELECT p.id, ${fingerprint} AS version,
      CASE WHEN j.value->>'version' = ${fingerprint} THEN (j.value->>'attempts')::int ELSE 0 END AS attempts
    ${source}
    LEFT JOIN "Setting" j ON j.key = 'catalog-automation:item:' || p.id
    LEFT JOIN "ProductContentDraft" d ON d."productId" = p.id
    WHERE p."deletedAt" IS NULL AND d."productId" IS NULL
    ${direct ? Prisma.sql`AND p."isActive" AND p.type = 'GENERAL' AND NOT c."isMedicineCategory"
      AND NOT EXISTS (SELECT 1 FROM "Medicine" m WHERE m."productId" = p.id)` : Prisma.empty}
    AND NOT EXISTS (SELECT 1 FROM "Setting" u WHERE u.key = 'catalog-automation:undo:' || p.id)
    AND (
      j.id IS NULL OR j.value->>'version' IS DISTINCT FROM ${fingerprint} OR
      (j.value->>'state' IN ('working', 'retry') AND (j.value->>'attempts')::int < ${maxAttempts}
        AND (j.value->>'retryAt')::bigint <= ${now}))
    ORDER BY (p."isActive" AND p."stockQuantity" > 0) DESC,
      (NULLIF(trim(p.description), '') IS NULL OR NULLIF(trim(p."seoTitle"), '') IS NULL
       OR NULLIF(trim(p."seoDescription"), '') IS NULL) DESC,
      p."popularityScore" DESC, p.id LIMIT 1`
  return row
}

export async function writeJob(tx: Tx, id: string, value: Prisma.InputJsonObject) {
  const key = jobKey(id)
  await tx.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
}

export class AliasLimitError extends Error {}

// Only called by an authenticated admin, in the same transaction as the draft
// revision check. Review never replaces names already associated with the product.
export async function reviewAutomaticDraft(tx: Tx, input: {
  id: string; revision: number; autoHash: string; action: 'publish' | 'discard' | 'save'
  copy?: Omit<AutomatedCopy, 'searchAliases'>; suggestions?: string[]
}) {
  const { id, revision, autoHash, action, copy, suggestions } = input
  const where = { productId: id, revision, sourceHash: autoHash }
  const product = await tx.product.findFirst({ where: { id, deletedAt: null }, select: { slug: true, type: true } })
  if (!product) return null
  if (action === 'discard') {
    const removed = await tx.productContentDraft.deleteMany({ where })
    if (!removed.count) return null
    // Suppress recreation of a rejected draft unless the source itself changes.
    await writeJob(tx, id, { state: 'discarded', version: autoHash.slice(autoPrefix.length) })
    return product
  }
  const version = await sourceVersion(tx, id)
  if (!copy || !suggestions || !version || autoPrefix + version !== autoHash) return null
  const existing = await loadProductAliases(id, product.slug, tx)
  const seen = new Set(existing.map(normalizeProductAlias))
  const added = suggestions.filter(name => {
    const normalized = normalizeProductAlias(name)
    if (seen.has(normalized)) return false
    seen.add(normalized)
    return true
  })
  if (existing.length + added.length > aliasLimit) throw new AliasLimitError()
  if (action === 'save') {
    const updated = await tx.productContentDraft.updateMany({ where, data: { ...copy, revision: { increment: 1 } } })
    if (!updated.count) return null
    await writeJob(tx, id, { state: 'review', version, suggestions: added, existing })
    return { ...product, suggestions: added }
  }
  const claimed = await tx.productContentDraft.deleteMany({ where })
  if (!claimed.count) return null
  await tx.product.update({ where: { id }, data: copy })
  if (added.length) await saveProductAliases(tx, id, product.slug, [...existing, ...added])
  await writeJob(tx, id, { state: 'published', version: await sourceVersion(tx, id) })
  return product
}
