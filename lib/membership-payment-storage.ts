import 'server-only'
import { prisma } from '@/lib/prisma'

export async function isMembershipPaymentStorageReady() {
  try {
    const [status] = await prisma.$queryRaw<Array<{ ready: boolean }>>`
      SELECT to_regclass('public."MembershipPayment"') IS NOT NULL AS ready
    `
    return status?.ready === true
  } catch (error) {
    console.error('Membership payment storage readiness check failed', error)
    return false
  }
}
