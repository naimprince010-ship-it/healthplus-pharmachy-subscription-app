import { Prisma } from '@prisma/client'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireAdmin } from '@/lib/requireAdmin'
import { prisma } from '@/lib/prisma'
import { invalidateSearchIndex } from '@/lib/search-index'
import { publishedItems, restoreInput, restorePublication } from '@/lib/catalog-publication-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const access = await requireAdmin()
  if (!access.authorized) return access.response
  const page = z.coerce.number().int().min(1).max(100000).safeParse(new URL(request.url).searchParams.get('page') || 1)
  if (!page.success) return Response.json({ error: 'পৃষ্ঠা ঠিক নেই।' }, { status: 400 })
  const items = await publishedItems(prisma, (page.data - 1) * 10)
  return Response.json({ items: items.slice(0, 10), more: items.length > 10 }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  const access = await requireAdmin()
  if (!access.authorized) return access.response
  const input = restoreInput.safeParse(await request.json().catch(() => null))
  if (!input.success) return Response.json({ error: 'প্রকাশনার তথ্য ঠিক নেই।' }, { status: 400 })
  const conflict = () => Response.json({ error: 'পণ্যের তথ্য, নাম বা খসড়া বদলেছে। কিছুই মোছা হয়নি।' }, { status: 409 })
  try {
    const product = await prisma.$transaction(tx => restorePublication(tx, input.data), { isolationLevel: 'Serializable', timeout: 15000 })
    if (!product) return conflict()
    revalidatePath('/products/' + product.slug)
    invalidateSearchIndex()
    return Response.json({ restored: true })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') return conflict()
    throw error
  }
}
