import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { isDeliveryAddressPart } from '@/lib/delivery-address'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const patchBody = z
  .object({
    fullName: z.string().min(1).max(120).optional(),
    phone: z.string().min(8).max(20).optional(),
    addressLine1: z.string().min(1).max(500).refine(isDeliveryAddressPart, 'Enter a complete delivery address').optional(),
    addressLine2: z.string().max(500).optional().nullable(),
    city: z.string().min(1).max(120).refine(isDeliveryAddressPart, 'Enter a city').optional(),
    zoneId: z.string().min(1).optional(),
    isDefault: z.boolean().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, { message: 'No fields to update' })

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await context.params
  const json = await request.json().catch(() => null)
  const parsed = patchBody.safeParse(json)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    )
  }

  const { isDefault, ...fields } = parsed.data
  const userId = session.user.id
  if (fields.zoneId && !(await prisma.zone.findFirst({ where: { id: fields.zoneId, isActive: true } }))) {
    return NextResponse.json({ error: 'Invalid zone' }, { status: 400 })
  }

  try {
    const address = await prisma.$transaction(async (tx) => {
      const existing = await tx.address.findFirst({ where: { id, userId, hiddenFromCheckout: false } })
      if (!existing) return null

      if (isDefault) {
        await tx.address.updateMany({ where: { userId, isDefault: true, NOT: { id } }, data: { isDefault: false } })
      }

      const include = { zone: { select: { id: true, name: true } } } as const
      const edited = Object.entries(fields).some(([key, value]) => existing[key as keyof typeof fields] !== value)
      if (!edited) {
        return tx.address.update({ where: { id }, data: { isDefault }, include })
      }

      // Orders reference this row, so keep its delivery fields intact.
      await tx.address.update({ where: { id }, data: { hiddenFromCheckout: true, isDefault: false } })
      const { fullName, phone, addressLine1, addressLine2, city, zoneId } = existing
      return tx.address.create({
        data: {
          userId, fullName, phone, addressLine1, addressLine2, city, zoneId,
          ...fields,
          isDefault: isDefault ?? existing.isDefault,
        },
        include,
      })
    }, { isolationLevel: 'Serializable' })

    if (!address) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json({ address })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      return NextResponse.json({ error: 'ঠিকানা বদলেছে। আবার চেষ্টা করুন।' }, { status: 409 })
    }
    throw error
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await context.params
  const existing = await prisma.address.findFirst({
    where: { id, userId: session.user.id },
  })
  if (!existing) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
  if (existing.hiddenFromCheckout) {
    return NextResponse.json({ ok: true })
  }

  await prisma.address.update({
    where: { id },
    data: { hiddenFromCheckout: true, isDefault: false },
  })
  return NextResponse.json({ ok: true, softRemoved: true })
}
