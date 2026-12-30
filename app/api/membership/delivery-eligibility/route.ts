import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { getCheckoutPricingQuote } from '@/lib/order-pricing-quote'

const bodySchema = z.object({
  items: z.array(z.object({
    medicineId: z.string().optional(),
    productId: z.string().optional(),
    variantId: z.string().optional(),
    membershipPlanId: z.string().optional(),
    price: z.number().nonnegative().optional(),
    quantity: z.number().int().positive(),
  }).refine(item => [item.medicineId, item.productId, item.membershipPlanId].filter(Boolean).length === 1)).min(1).max(100),
})

export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = bodySchema.safeParse(await request.json().catch(() => null))
  if (!body.success) return NextResponse.json({ error: 'Invalid cart' }, { status: 400 })
  const quote = await getCheckoutPricingQuote({ userId: session.user.id, items: body.data.items })
  return NextResponse.json({ eligible: quote.ok && quote.membershipFreeDelivery })
}
