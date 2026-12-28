import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { z } from 'zod'
import { invalidateSearchIndex } from '@/lib/search-index'
import { normalizeProductAlias } from '@/lib/search/product-aliases'
import { loadProductAliases, ProductAliasConflict, saveProductAliases } from '@/lib/search/product-alias-settings'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const updateProductSchema = z.object({
  name: z.string().min(1).optional(),
  slug: z.string().optional(),
  description: z.string().optional(),
  brandName: z.string().optional(),
  genericName: z.string().optional(),
  categoryId: z.string().optional(),
  manufacturerId: z.string().nullable().optional(),
  mrp: z.number().positive().optional(),
  sellingPrice: z.number().positive().optional(),
  purchasePrice: z.number().positive().optional(),
  discountPercentage: z.number().min(0).max(100).optional(),
  stockQuantity: z.number().int().min(0).optional(),
  minStockAlert: z.number().int().min(0).optional(),
  unit: z.string().optional(),
  imageUrl: z.string().trim().min(1).optional(),
  imagePath: z.string().optional(),
  seoTitle: z.string().optional(),
  seoDescription: z.string().optional(),
  seoKeywords: z.string().optional(),
  searchAliases: z.array(z.string().trim().min(2).max(160).refine(alias =>
    (normalizeProductAlias(alias).match(/\p{L}/gu)?.length ?? 0) >= 2,
    'বিকল্প সার্চ নামে অন্তত দুটি অক্ষর দিন।',
  )).max(20, 'সর্বোচ্চ ২০টি বিকল্প সার্চ নাম দেওয়া যাবে।').optional(),
  canonicalUrl: z.string().url().optional(),
  isFeatured: z.boolean().optional(),
  isActive: z.boolean().optional(),
  excludeFromMembershipDiscount: z.boolean().optional(),
  sizeLabel: z.string().optional(),
  variantLabel: z.string().optional(),
  keyFeatures: z.string().optional(),
  specSummary: z.string().optional(),
  ingredients: z.string().optional(),
  isFlashSale: z.boolean().optional(),
  flashSalePrice: z.number().positive().optional(),
  flashSaleStart: z.string().datetime().optional(),
  flashSaleEnd: z.string().datetime().optional(),
})

/**
 * GET /api/admin/products/[id]
 * Get a single product by ID
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session || session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
    }

    const { id } = await params

    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        category: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
        manufacturer: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
        medicine: true,
      },
    })

    if (!product) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 })
    }

    const searchAliases = await loadProductAliases(product.id, product.slug)
    return NextResponse.json({ product: { ...product, searchAliases } })
  } catch (error) {
    console.error('Fetch product error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch product' },
      { status: 500 }
    )
  }
}

/**
 * PATCH /api/admin/products/[id]
 * Update a product
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session || session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
    }

    const { id } = await params
    const body = await request.json()
    const validationResult = updateProductSchema.safeParse(body)

    if (!validationResult.success) {
      return NextResponse.json(
        {
          error: 'Validation failed',
          details: validationResult.error.flatten().fieldErrors,
        },
        { status: 400 }
      )
    }

    const { searchAliases, ...data } = validationResult.data

    const existingProduct = await prisma.product.findUnique({
      where: { id },
    })

    if (!existingProduct) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 })
    }

    if (data.slug && data.slug !== existingProduct.slug) {
      const slugExists = await prisma.product.findUnique({
        where: { slug: data.slug },
      })
      if (slugExists) {
        return NextResponse.json(
          { error: 'Slug already exists' },
          { status: 400 }
        )
      }
    }

    const updateData: any = { ...data }

    if (data.categoryId && data.categoryId !== existingProduct.categoryId) {
      const category = await prisma.category.findUnique({
        where: { id: data.categoryId },
        select: { isMedicineCategory: true },
      })

      if (!category) {
        return NextResponse.json(
          { error: 'Category not found' },
          { status: 400 }
        )
      }

      updateData.type = category.isMedicineCategory ? 'MEDICINE' : 'GENERAL'
    }
    if (data.stockQuantity !== undefined) {
      updateData.inStock = data.stockQuantity > 0
    }
    if (data.flashSaleStart !== undefined) {
      updateData.flashSaleStart = data.flashSaleStart ? new Date(data.flashSaleStart) : null
    }
    if (data.flashSaleEnd !== undefined) {
      updateData.flashSaleEnd = data.flashSaleEnd ? new Date(data.flashSaleEnd) : null
    }

    // Handle genericName update or creation
    if (data.genericName !== undefined) {
      const typeToCheck = updateData.type || existingProduct.type

      const medicineData = {
        genericName: data.genericName,
        name: updateData.name || existingProduct.name,
        slug: updateData.slug || existingProduct.slug,
        brandName: updateData.brandName || existingProduct.brandName,
        manufacturer: updateData.brandName || existingProduct.brandName || 'Unknown',
        mrp: updateData.mrp !== undefined ? updateData.mrp : existingProduct.mrp,
        sellingPrice: updateData.sellingPrice !== undefined ? updateData.sellingPrice : existingProduct.sellingPrice,
        price: updateData.sellingPrice !== undefined ? updateData.sellingPrice : existingProduct.sellingPrice,
        stockQuantity: updateData.stockQuantity !== undefined ? updateData.stockQuantity : existingProduct.stockQuantity,
        categoryId: updateData.categoryId || existingProduct.categoryId,
      }

      updateData.medicine = {
        upsert: {
          create: medicineData,
          update: { genericName: data.genericName }
        }
      }

      // Also ensure it exists in Generic master table
      if (data.genericName) {
        const genSlug = data.genericName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '')
        const existingGen = await prisma.generic.findFirst({
          where: {
            OR: [
              { name: { equals: data.genericName, mode: 'insensitive' } },
              { slug: genSlug }
            ]
          }
        })
        if (!existingGen) {
          await prisma.generic.create({
            data: { name: data.genericName, slug: genSlug }
          })
        }
      }
    }

    const product = await prisma.$transaction(async tx => {
      const updated = await tx.product.update({
        where: { id },
        data: updateData,
        include: {
          category: { select: { id: true, name: true, slug: true } },
        },
      })
      if (searchAliases !== undefined) await saveProductAliases(tx, updated.id, updated.slug, searchAliases)
      return updated
    })

    invalidateSearchIndex()

    return NextResponse.json({ success: true, product })
  } catch (error) {
    if (error instanceof ProductAliasConflict) {
      return NextResponse.json({ error: error.message }, { status: 409 })
    }
    console.error('Update product error:', error)
    return NextResponse.json(
      { error: 'Failed to update product' },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/admin/products/[id]
 * Soft delete a product
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session || session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
    }

    const { id } = await params

    const product = await prisma.product.findUnique({
      where: { id },
    })

    if (!product) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 })
    }

    await prisma.product.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        isActive: false,
      },
    })

    invalidateSearchIndex()

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Delete product error:', error)
    return NextResponse.json(
      { error: 'Failed to delete product' },
      { status: 500 }
    )
  }
}
