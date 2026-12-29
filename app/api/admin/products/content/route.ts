import { Prisma } from '@prisma/client'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { requireAdmin } from '@/lib/requireAdmin'
import { isOpenAIConfigured } from '@/lib/openai'
import { invalidateSearchIndex } from '@/lib/search-index'
import { CatalogDraftOutputError, copySchema, detailedCopySchema, detailedSourceHash, draftSourceSelect,
  generateCatalogCopy, generateDetailedCopy, sourceHash } from '@/lib/catalog-content'
import { ProductContentOutputError } from '@/lib/ai/generate-product-content'
import { AliasLimitError, reviewAutomaticDraft } from '@/lib/catalog-automation-store'
import { ProductAliasConflict, productAliasesSchema } from '@/lib/search/product-alias-settings'
import OpenAI from 'openai'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const fail = (error: string, status: number) => Response.json({ error }, { status })
const conflict = () => fail('পণ্য বা খসড়া বদলেছে। তালিকা আবার খুলে দেখুন।', 409)

export async function GET(request: Request) {
  const access = await requireAdmin()
  if (!access.authorized) return access.response
  const params = new URL(request.url).searchParams
  const page = z.coerce.number().int().min(1).max(1000000).safeParse(params.get('page') || 1)
  if (!page.success) return fail('পৃষ্ঠা নম্বর ঠিক নেই।', 400)
  const category = params.get('category')
  const review = params.get('view') === 'review'
  const detailed = params.get('view') === 'detailed'
  const incomplete = Prisma.sql`EXISTS (SELECT 1 FROM unnest(ARRAY[p.description, p."keyFeatures", p."specSummary",
    p."seoTitle", p."seoDescription", p."seoKeywords"]) AS fields(value) WHERE COALESCE(value, '') ~ '^[[:space:]]*$')`
  const scope = Prisma.sql`FROM "Product" p JOIN "Category" c ON c.id = p."categoryId"
    LEFT JOIN "ProductContentDraft" d ON d."productId" = p.id
    LEFT JOIN "Setting" j ON d."sourceHash" LIKE 'auto:%' AND j.key = 'catalog-automation:item:' || p.id
    WHERE p."deletedAt" IS NULL
    ${review && params.get('auto') === '1' ? Prisma.sql`AND d."sourceHash" LIKE 'auto:%'` : Prisma.empty}
    ${category ? Prisma.sql`AND c.slug = ${category}` : Prisma.empty}
    ${params.get('stock') === '1' ? Prisma.sql`AND p."isActive" AND p."stockQuantity" > 0` : Prisma.empty}
    AND ${review ? Prisma.sql`d."productId" IS NOT NULL` : detailed ? Prisma.sql`d."keyFeatures" IS NULL`
      : Prisma.sql`d."productId" IS NULL AND COALESCE(p.description, '') ~ '^[[:space:]]*$'`}
    ${detailed && params.get('incomplete') === '1' ? Prisma.sql`AND ${incomplete}` : Prisma.empty}`
  const counts = await prisma.$queryRaw<{ total: number }[]>(Prisma.sql`SELECT COUNT(*)::int AS total ${scope}`)
  const total = counts[0].total
  const current = Math.min(page.data, Math.max(1, Math.ceil(total / 50)))
  const rows = await prisma.$queryRaw(Prisma.sql`SELECT p.id, p.name, p.slug, p.type, p."supplierSku",
    p."sizeLabel", p."keyFeatures", p.ingredients, p."specSummary", p."brandName", p."stockQuantity", c.name AS category,
    p."seoTitle" AS "existingTitle", p."seoDescription" AS "existingMeta",
    CASE WHEN d."sourceHash" LIKE 'auto:%' THEN d."sourceHash" END AS "autoHash",
    j.value->'suggestions' AS suggestions, j.value->'existing' AS "savedAliases",
    CASE WHEN d."sourceHash" LIKE 'auto:%' THEN p.description END AS "existingDescription",
    d.description, d."seoTitle", d."seoDescription", d.revision, d."sourceNotes",
    d."keyFeatures" AS "draftFeatures", d."specSummary" AS "draftSpecs", d."seoKeywords" AS "draftKeywords"
    ${scope} ORDER BY p."popularityScore" DESC, p.id LIMIT 50 OFFSET ${(current - 1) * 50}`)
  return Response.json({ rows, total, page: current })
}

const generateInput = z.object({ id: z.string().min(1), notes: z.string().trim().max(3000).optional(),
  mode: z.enum(['simple', 'detailed']).default('simple'), revision: z.number().int().positive().nullable().optional() })
const reviewInput = z.object({
  id: z.string().min(1), revision: z.number().int().positive(),
  autoHash: z.string().regex(/^auto:[a-f0-9]{32}$/).optional(), suggestions: productAliasesSchema.optional(),
  action: z.enum(['save', 'publish', 'discard']), copy: z.union([detailedCopySchema, copySchema.strict()]).optional(),
})

export async function POST(request: Request) {
  const access = await requireAdmin()
  if (!access.authorized) return access.response
  const input = generateInput.safeParse(await request.json().catch(() => null))
  if (!input.success) return fail('পণ্য বা উৎসের তথ্য ঠিক নেই।', 400)
  const { id, mode, revision } = input.data
  const detailed = mode === 'detailed'
  const product = await prisma.product.findFirst({ where: { id, deletedAt: null },
    select: { ...draftSourceSelect, contentDraft: { select: { revision: true, keyFeatures: true, sourceNotes: true, sourceHash: true } } } })
  if (!product || (!detailed && product.description?.trim())) return conflict()
  const prior = product.contentDraft
  const hashFor = detailed ? detailedSourceHash : sourceHash
  const hash = hashFor(product)
  if (prior && (!detailed || prior.keyFeatures != null)) {
    return detailed && prior.sourceHash !== hash ? conflict() : Response.json({ ready: true })
  }
  if (detailed && (prior?.revision ?? null) !== (revision ?? null)) return conflict()
  const notes = input.data.notes ?? prior?.sourceNotes ?? ''
  if (!isOpenAIConfigured()) return fail('AI সেবার API key কনফিগার করা নেই।', 503)
  let copy
  try {
    copy = detailed ? await generateDetailedCopy(product, notes) : await generateCatalogCopy(product, notes)
  } catch (error) {
    if (error instanceof CatalogDraftOutputError || error instanceof ProductContentOutputError) {
      console.warn('Catalog draft has no usable model output', { productId: id })
      return fail('এই পণ্যের জন্য AI ব্যবহারযোগ্য লেখা দেয়নি। পণ্যের যাচাই করা তথ্য যোগ করে আবার চেষ্টা করুন।', 422)
    }
    const provider = error instanceof OpenAI.APIError ? error : undefined
    const status = provider?.status
    const code = provider?.code
    console.error('Catalog draft generation failed', { productId: id, status, code, requestId: provider?.requestID })
    if (status === 429) {
      if (code === 'insufficient_quota' || code === 'billing_hard_limit_reached') {
        return fail('AI সেবার কোটা শেষ হয়েছে। OpenAI অ্যাকাউন্টের বিলিং ও ব্যবহারসীমা দেখুন।', 429)
      }
      const retryAfter = provider?.headers?.get('retry-after') || '20'
      return Response.json({ error: 'AI সেবায় সাময়িক অনুরোধসীমা পৌঁছেছে। কিছুক্ষণ পর আবার চেষ্টা করুন।' },
        { status: 429, headers: { 'Retry-After': retryAfter } })
    }
    if (status === 401 || status === 403 || code === 'model_not_found') {
      return fail('AI সেবায় অ্যাক্সেস পাওয়া যায়নি। API key ও মডেলের অনুমতি দেখুন।', 503)
    }
    return fail('AI সেবা থেকে খসড়া পাওয়া যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।', 502)
  }
  try {
    // Re-read after the model call: import, edit and publish can run concurrently.
    const ready = await prisma.$transaction(async tx => {
      const latest = await tx.product.findFirst({ where: { id, deletedAt: null }, select: draftSourceSelect })
      if (!latest || (!detailed && latest.description?.trim()) || hashFor(latest) !== hash) return false
      const data = { sourceHash: hash, sourceNotes: notes, ...copy }
      if (prior) {
        const updated = await tx.productContentDraft.updateMany({
          where: { productId: id, revision: prior.revision, keyFeatures: null },
          data: { ...data, revision: { increment: 1 } },
        })
        return updated.count === 1
      }
      const created = await tx.productContentDraft.createMany({ skipDuplicates: true, data: { productId: id, ...data } })
      return !detailed || created.count === 1
    }, { isolationLevel: 'Serializable' })
    return ready ? Response.json({ ready: true }) : conflict()
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') return conflict()
    throw error
  }
}

export async function PATCH(request: Request) {
  const access = await requireAdmin()
  if (!access.authorized) return access.response
  const input = reviewInput.safeParse(await request.json().catch(() => null))
  if (!input.success) return fail('খসড়ার তথ্য অসম্পূর্ণ।', 400)
  const { id, revision, action, copy } = input.data
  const { autoHash, suggestions } = input.data
  if (autoHash) {
    const full = copy && 'keyFeatures' in copy ? copy : undefined
    if (action !== 'discard' && (!full || !suggestions)) return fail('বিস্তারিত বিবরণ ও বিকল্প নাম যাচাই করুন।', 400)
    try {
      const result = await prisma.$transaction(tx => reviewAutomaticDraft(tx,
        { id, revision, autoHash, action, suggestions, copy: full }), { isolationLevel: 'Serializable' })
      if (!result) return fail('পণ্য বা খসড়া বদলেছে। তালিকা আবার দেখুন। পণ্যের তথ্য বদলে থাকলে পুরোনো অটো খসড়া বাতিল করুন। নতুন তথ্য দিয়ে আবার খসড়া তৈরি হবে।', 409)
      if (action === 'discard') return Response.json({ discarded: true })
      if (action === 'save') return Response.json({ revision: revision + 1, suggestions: 'suggestions' in result ? result.suggestions : [] })
      revalidatePath('/products/' + result.slug)
      if (result.type === 'MEDICINE') revalidatePath('/medicines/' + result.slug)
      invalidateSearchIndex()
      return Response.json({ published: true })
    } catch (error) {
      if (error instanceof AliasLimitError) return fail('আগের নামসহ সর্বোচ্চ ২০টি বিকল্প নাম রাখা যাবে।', 400)
      if (error instanceof ProductAliasConflict) return fail(error.message, 409)
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') return conflict()
      throw error
    }
  }
  if (suggestions) return conflict()
  const version = { productId: id, revision }
  if (action === 'discard') {
    const result = await prisma.productContentDraft.deleteMany({ where: version })
    return result.count ? Response.json({ discarded: true }) : conflict()
  }
  if (!copy) return fail('বিবরণ ও SEO লেখা দিন।', 400)
  const detailed = 'keyFeatures' in copy
  if (action === 'save') {
    const result = await prisma.productContentDraft.updateMany({
      where: { ...version, keyFeatures: detailed ? { not: null } : null }, data: { ...copy, revision: { increment: 1 } },
    })
    return result.count ? Response.json({ revision: revision + 1 }) : conflict()
  }
  try {
    const updated = await prisma.$transaction(async tx => {
      const product = await tx.product.findFirst({ where: { id, deletedAt: null },
        select: { ...draftSourceSelect, contentDraft: true } })
      if (!product || product.contentDraft?.revision !== revision ||
        (product.contentDraft.keyFeatures != null) !== detailed || (!detailed && product.description?.trim()) ||
        product.contentDraft.sourceHash !== (detailed ? detailedSourceHash(product) : sourceHash(product))) return null
      const claimed = await tx.productContentDraft.deleteMany({ where: version })
      if (!claimed.count) return null
      await tx.product.update({ where: { id }, data: detailed ? copy : {
        description: copy.description,
        ...(!product.seoTitle?.trim() && { seoTitle: copy.seoTitle }),
        ...(!product.seoDescription?.trim() && { seoDescription: copy.seoDescription }),
      } })
      return product
    }, { isolationLevel: 'Serializable' })
    if (!updated) return conflict()
    revalidatePath('/products/' + updated.slug)
    if (updated.type === 'MEDICINE') revalidatePath('/medicines/' + updated.slug)
    invalidateSearchIndex()
    return Response.json({ published: true })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') return conflict()
    throw error
  }
}
