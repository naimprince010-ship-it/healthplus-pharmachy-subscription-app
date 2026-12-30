import { Prisma } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { isMembershipPaymentStorageReady } from '@/lib/membership-payment-storage'
import { DELIVERY_MEMBERSHIP, getMembershipBkashNumber } from '@/lib/delivery-membership'

const bodySchema = z.object({
  transactionId: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{8,16}$/),
})

export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'লগইন করুন।' }, { status: 401 })
  if (!getMembershipBkashNumber() || !(await isMembershipPaymentStorageReady())) {
    return NextResponse.json({ error: 'মেম্বারশিপের পেমেন্ট এখন চালু নেই।' }, { status: 503 })
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'সঠিক ট্রানজ্যাকশন আইডি লিখুন।' }, { status: 400 })
  const userId = session.user.id

  try {
    const submitted = await prisma.$transaction(async (tx) => {
      const pending = await tx.membershipPayment.findFirst({
        where: { userId, verifiedAt: null, rejectedAt: null },
        select: { id: true },
      })
      if (pending) return false
      await tx.membershipPayment.create({
        data: {
          userId,
          transactionId: parsed.data.transactionId,
          amount: DELIVERY_MEMBERSHIP.price,
          durationDays: DELIVERY_MEMBERSHIP.durationDays,
        },
      })
      return true
    }, { isolationLevel: 'Serializable' })
    if (!submitted) {
      return NextResponse.json({ error: 'আপনার একটি পেমেন্ট ইতিমধ্যে যাচাইয়ের অপেক্ষায় আছে।' }, { status: 409 })
    }
    return NextResponse.json({ success: true }, { status: 201 })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') return NextResponse.json({ error: 'এই আইডি আগে জমা দেওয়া হয়েছে।' }, { status: 409 })
      if (error.code === 'P2034') return NextResponse.json({ error: 'আবার চেষ্টা করুন।' }, { status: 409 })
    }
    throw error
  }
}
