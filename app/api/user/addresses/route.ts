import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { isDeliveryAddressPart } from '@/lib/delivery-address'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const createBody = z.object({
  fullName: z.string().min(1).max(120),
  phone: z.string().min(8).max(20),
  addressLine1: z.string().min(1).max(500).refine(isDeliveryAddressPart, 'Enter a complete delivery address'),
  addressLine2: z.string().max(500).optional().nullable(),
  city: z.string().min(1).max(120).refine(isDeliveryAddressPart, 'Enter a city'),
  zoneId: z.string().min(1),
  isDefault: z.boolean().optional(),
})

export async function GET() {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const addresses = await prisma.address.findMany({
    where: { userId: session.user.id, hiddenFromCheckout: false },
    orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
    include: { zone: { select: { id: true, name: true } } },
  })

  return NextResponse.json({ addresses })
}

export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const json = await request.json().catch(() => null)
  const parsed = createBody.safeParse(json)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    )
  }

  const { fullName, phone, addressLine1, addressLine2, city, zoneId, isDefault } =
    parsed.data

  const zone = await prisma.zone.findFirst({ where: { id: zoneId, isActive: true } })
  if (!zone) {
    return NextResponse.json({ error: 'Invalid zone' }, { status: 400 })
  }

  try {
    const address = await prisma.$transaction(async (tx) => {
      if (isDefault) {
        await tx.address.updateMany({
          where: { userId: session.user.id },
          data: { isDefault: false },
        })
      }

      return tx.address.create({
        data: {
          userId: session.user.id,
          fullName,
          phone,
          addressLine1,
          addressLine2: addressLine2 || null,
          city,
          zoneId,
          isDefault: Boolean(isDefault),
        },
        include: { zone: { select: { id: true, name: true } } },
      })
    }, { isolationLevel: 'Serializable' })
    return NextResponse.json({ address }, { status: 201 })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      return NextResponse.json({ error: 'ঠিকানা বদলেছে। আবার চেষ্টা করুন।' }, { status: 409 })
    }
    throw error
  }
}
