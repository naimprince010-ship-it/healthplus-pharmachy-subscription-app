import { addDays } from 'date-fns'
import { prisma } from '@/lib/prisma'
import { DELIVERY_MEMBERSHIP } from '@/lib/delivery-membership'

export async function reviewMembershipPayment(id: string, reviewer: string, decision: 'verify' | 'reject') {
  return prisma.$transaction(async (tx) => {
    const payment = await tx.membershipPayment.findUnique({ where: { id } })
    if (!payment || payment.verifiedAt || payment.rejectedAt) return false
    const now = new Date()
    const changed = await tx.membershipPayment.updateMany({
      where: { id, verifiedAt: null, rejectedAt: null },
      data: decision === 'verify' ? { verifiedAt: now, verifiedBy: reviewer } : { rejectedAt: now, verifiedBy: reviewer },
    })
    if (changed.count !== 1) return false
    if (decision === 'reject') return true

    const { name, price, durationDays } = DELIVERY_MEMBERSHIP
    const plan = await tx.membershipPlan.upsert({
      where: { name },
      create: { name, price, durationDays, discountPercent: 0 },
      update: {},
    })
    const active = await tx.userMembership.findFirst({
      where: { userId: payment.userId, planId: plan.id, isActive: true, startDate: { lte: now }, endDate: { gt: now } },
      orderBy: { endDate: 'desc' },
    })
    if (active) {
      await tx.userMembership.update({
        where: { id: active.id },
        data: { endDate: addDays(active.endDate, payment.durationDays) },
      })
    } else {
      await tx.userMembership.create({
        data: {
          userId: payment.userId, planId: plan.id, startDate: now,
          endDate: addDays(now, payment.durationDays), isActive: true,
        },
      })
    }
    return true
  }, { isolationLevel: 'Serializable' })
}
