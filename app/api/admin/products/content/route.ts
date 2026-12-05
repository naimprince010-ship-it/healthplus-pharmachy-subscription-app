import { Prisma } from '@prisma/client'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { requireAdmin } from '@/lib/requireAdmin'
import { isOpenAIConfigured } from '@/lib/openai'
import { invalidateSearchIndex } from '@/lib/search-index'
import { contentSelect, copySchema, generateCatalogCopy, sourceHash } from '@/lib/catalog-content'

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
  const scope = Prisma.sql`FROM "Product" p JOIN "Category" c ON c.id = p."categoryId"
    LEFT JOIN "ProductContentDraft" d ON d."productId" = p.id
    WHERE p."deletedAt" IS NULL
    ${category ? Prisma.sql`AND c.slug = ${category}` : Prisma.empty}
    ${params.get('stock') === '1' ? Prisma.sql`AND p."isActive" AND p."stockQuantity" > 0` : Prisma.empty}
    AND ${review ? Prisma.sql`d."productId" IS NOT NULL` : Prisma.sql`d."productId" IS NULL AND COALESCE(p.description, '') ~ '^[[:space:]]*$'`}`
  const counts = await prisma.$queryRaw<{ total: number }[]>(Prisma.sql`SELECT COUNT(*)::int AS total ${scope}`)
  const total = counts[0].total
  const current = Math.min(page.data, Math.max(1, Math.ceil(total / 50)))
  const rows = await prisma.$queryRaw(Prisma.sql`SELECT p.id, p.name, p.slug, p.type, p."supplierSku",
    p."sizeLabel", p."keyFeatures", p.ingredients, p."specSummary", p."brandName", p."stockQuantity", c.name AS category,
    p."seoTitle" AS "existingTitle", p."seoDescription" AS "existingMeta",
    d.description, d."seoTitle", d."seoDescription", d.revision, d."sourceNotes"
    ${scope} ORDER BY p."popularityScore" DESC, p.id LIMIT 50 OFFSET ${(current - 1) * 50}`)
  return Response.json({ rows, total, page: current })
}

const generateInput = z.object({ id: z.string().min(1), notes: z.string().trim().max(3000).default('') })
const reviewInput = z.object({
  id: z.string().min(1), revision: z.number().int().positive(),
  action: z.enum(['save', 'publish', 'discard']), copy: copySchema.optional(),
})

export async function POST(request: Request) {
  const access = await requireAdmin()
  if (!access.authorized) return access.response
  const input = generateInput.safeParse(await request.json().catch(() => null))
  if (!input.success) return fail('পণ্য বা উৎসের তথ্য ঠিক নেই।', 400)
  const { id, notes } = input.data
  const product = await prisma.product.findFirst({ where: { id, deletedAt: null },
    select: { ...contentSelect, description: true, contentDraft: { select: { productId: true } } } })
  if (!product || product.description?.trim()) return conflict()
  if (product.contentDraft) return Response.json({ ready: true })
  if (!isOpenAIConfigured()) return fail('AI সেবার API key কনফিগার করা নেই।', 503)
  let copy
  try {
    copy = await generateCatalogCopy(product, notes)
  } catch {
    return fail('AI খসড়া তৈরি করতে পারেনি। আবার চেষ্টা করুন।', 502)
  }
  const hash = sourceHash(product)
  try {
    // Re-read after the model call: import, edit and publish can run concurrently.
    const ready = await prisma.$transaction(async tx => {
      const latest = await tx.product.findFirst({ where: { id, deletedAt: null }, select: { ...contentSelect, description: true } })
      if (!latest || latest.description?.trim() || sourceHash(latest) !== hash) return false
      await tx.productContentDraft.createMany({ skipDuplicates: true, data: {
        productId: id, sourceHash: hash, sourceNotes: notes, ...copy,
      } })
      return true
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
  const version = { productId: id, revision }
  if (action === 'discard') {
    const result = await prisma.productContentDraft.deleteMany({ where: version })
    return result.count ? Response.json({ discarded: true }) : conflict()
  }
  if (!copy) return fail('বিবরণ ও SEO লেখা দিন।', 400)
  if (action === 'save') {
    const result = await prisma.productContentDraft.updateMany({ where: version, data: { ...copy, revision: { increment: 1 } } })
    return result.count ? Response.json({ revision: revision + 1 }) : conflict()
  }
  try {
    const updated = await prisma.$transaction(async tx => {
      const product = await tx.product.findFirst({ where: { id, deletedAt: null },
        select: { ...contentSelect, description: true, seoTitle: true, seoDescription: true, contentDraft: true } })
      if (!product || product.description?.trim() || product.contentDraft?.revision !== revision ||
        product.contentDraft.sourceHash !== sourceHash(product)) return null
      const claimed = await tx.productContentDraft.deleteMany({ where: version })
      if (!claimed.count) return null
      await tx.product.update({ where: { id }, data: {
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
