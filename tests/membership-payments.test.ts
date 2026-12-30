import { beforeEach, describe, expect, it, vi } from 'vitest'
import { isMembershipPaymentStorageReady } from '@/lib/membership-payment-storage'
import { reviewMembershipPayment } from '@/lib/review-membership-payment'

const tx = vi.hoisted(() => ({
  membershipPayment: { findUnique: vi.fn(), updateMany: vi.fn() },
  membershipPlan: { upsert: vi.fn() },
  userMembership: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
}))

const queryRaw = vi.hoisted(() => vi.fn())
vi.mock('server-only', () => ({}))
vi.mock('@/lib/prisma', () => ({
  prisma: { $queryRaw: queryRaw, $transaction: (work: (db: typeof tx) => unknown) => work(tx) },
}))

describe('manual membership payment approval', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    tx.membershipPayment.findUnique.mockResolvedValue({
      userId: 'shopper', durationDays: 30, verifiedAt: null, rejectedAt: null,
    })
    tx.membershipPayment.updateMany.mockResolvedValue({ count: 1 })
    tx.membershipPlan.upsert.mockResolvedValue({ id: 'delivery-plan' })
    tx.userMembership.findFirst.mockResolvedValue(null)
  })

  it('activates 30 days only when the pending payment is claimed successfully', async () => {
    expect(await reviewMembershipPayment('payment', 'admin', 'verify')).toBe(true)
    const { data } = tx.userMembership.create.mock.calls[0][0]
    expect(data).toMatchObject({ userId: 'shopper', planId: 'delivery-plan', isActive: true })
    expect((data.endDate.getTime() - data.startDate.getTime()) / 86_400_000).toBeCloseTo(30, 0)
  })

  it('extends the current expiry by 30 days on renewal', async () => {
    const endDate = new Date('2040-01-10T12:00:00Z')
    tx.userMembership.findFirst.mockResolvedValue({ id: 'active', endDate })
    expect(await reviewMembershipPayment('payment', 'admin', 'verify')).toBe(true)
    expect(tx.userMembership.update).toHaveBeenCalledWith({
      where: { id: 'active' },
      data: { endDate: new Date('2040-02-09T12:00:00Z') },
    })
    expect(tx.userMembership.create).not.toHaveBeenCalled()
  })

  it('does not activate rejected or already processed payments', async () => {
    expect(await reviewMembershipPayment('payment', 'admin', 'reject')).toBe(true)
    tx.membershipPayment.updateMany.mockResolvedValue({ count: 0 })
    expect(await reviewMembershipPayment('payment', 'admin', 'verify')).toBe(false)
    expect(tx.membershipPlan.upsert).not.toHaveBeenCalled()
    expect(tx.userMembership.create).not.toHaveBeenCalled()
  })
})

describe('membership rollout readiness', () => {
  it('reports payment storage unavailable before migration and ready after migration', async () => {
    queryRaw.mockResolvedValueOnce([{ ready: false }]).mockResolvedValueOnce([{ ready: true }])
    await expect(isMembershipPaymentStorageReady()).resolves.toBe(false)
    await expect(isMembershipPaymentStorageReady()).resolves.toBe(true)
  })
})
