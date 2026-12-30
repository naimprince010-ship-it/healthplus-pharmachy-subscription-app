import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { flashAdjustedPrice } from '@/lib/pricing'
import { resolveMediaUrlAbsolute } from '@/lib/media-url'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const wishlistItems = await prisma.wishlistItem.findMany({
      where: { userId: session.user.id },
      include: {
        product: {
          include: {
            category: true,
            variants: { where: { isActive: true }, select: { id: true }, take: 1 },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    const items = wishlistItems.map((item) => {
      const product = item.product
      const requiresVariant = product.variants.length > 0
      const price = product.type === 'GENERAL' && !requiresVariant
        ? flashAdjustedPrice(product)
        : product.sellingPrice
      return {
        id: item.id,
        productId: item.product.id,
        name: item.product.name,
        slug: item.product.slug,
        price,
        requiresVariant,
        available: item.product.isActive && item.product.deletedAt === null,
        mrp: product.mrp ?? product.sellingPrice,
        imageUrl: resolveMediaUrlAbsolute(item.product.imageUrl, request.url),
        stockQuantity: item.product.stockQuantity,
        discountPercentage: product.discountPercentage,
        category: item.product.category,
        type: item.product.type,
        createdAt: item.createdAt,
      }
    })

    const productIds = items.map((item) => item.productId)

    return NextResponse.json({ items, productIds })
  } catch (error) {
    console.error('Fetch wishlist error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch wishlist' },
      { status: 500 }
    )
  }
}
