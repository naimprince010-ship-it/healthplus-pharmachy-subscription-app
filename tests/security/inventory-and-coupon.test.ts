import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { reserveOrderInventory, restoreOrderInventory } from '@/lib/order-inventory'
import { generateOrderNumber } from '@/lib/utils'
import { lockCouponUsageForUser } from '@/lib/coupon-usage-lock'

describe('atomic inventory reservation', () => {
  it('claims and restores only the selected variant', async () => {
    const a = { stock: 3, inStock: true }
    const b = { stock: 2, inStock: true }
    const variantDelegate = {
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const line = where.id === 'variant-a' ? a : b
        const mutation = data.stockQuantity as { decrement?: number; increment?: number } | undefined
        if (mutation?.decrement) {
          if (!line.inStock || line.stock < mutation.decrement) return { count: 0 }
          line.stock -= mutation.decrement
          if (line.stock === 0) line.inStock = false
          return { count: 1 }
        }
        if (mutation?.increment) {
          line.stock += mutation.increment
          line.inStock = true
          return { count: 1 }
        }
        return { count: 0 }
      },
    }
    const productDelegate = { updateMany: vi.fn(async () => ({ count: 1 })) }
    const tx = { medicine: productDelegate, product: productDelegate, productVariant: variantDelegate }

    await reserveOrderInventory(tx, [{ productId: 'product-1', variantId: 'variant-a', quantity: 2 }])
    expect(a.stock).toBe(1)
    expect(b.stock).toBe(2)

    await restoreOrderInventory(tx, [{ productId: 'product-1', variantId: 'variant-a', quantity: 2 }])
    expect(a.stock).toBe(3)
    expect(b.stock).toBe(2)
    expect(productDelegate.updateMany).not.toHaveBeenCalled()
  })
  it('allows exactly one of ten concurrent claims when stock is one', async () => {
    let stock = 1
    let inStock = true

    const delegate = {
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const mutation = data.stockQuantity as { decrement?: number } | undefined
        if (mutation?.decrement) {
          const required = mutation.decrement
          const canClaim = inStock && stock >= required
          if (!canClaim) return { count: 0 }
          stock -= required
          return { count: 1 }
        }

        if (where.stockQuantity === 0 && stock === 0) {
          inStock = false
          return { count: 1 }
        }
        return { count: 0 }
      },
    }

    const tx = { medicine: delegate, product: delegate }
    const attempts = await Promise.allSettled(
      Array.from({ length: 10 }, () =>
        reserveOrderInventory(tx, [{ productId: 'prod_1', quantity: 1 }]),
      ),
    )

    expect(attempts.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    expect(attempts.filter((result) => result.status === 'rejected')).toHaveLength(9)
    expect(stock).toBe(0)
    expect(inStock).toBe(false)
  })
})

describe('coupon and order-number race guards', () => {
  it('takes a transaction-scoped per-user lock before counting coupon usage', async () => {
    const executeRaw = vi.fn(async () => 1)
    await lockCouponUsageForUser(
      { $executeRaw: executeRaw },
      'coupon_1',
      'user_1',
    )
    expect(executeRaw).toHaveBeenCalledOnce()

    const source = fs.readFileSync(
      path.resolve(__dirname, '..', '..', 'app', 'api', 'orders', 'route.ts'),
      'utf8',
    )
    expect(source.indexOf('await lockCouponUsageForUser')).toBeLessThan(
      source.indexOf('const userUses = await tx.couponUsage.count'),
    )
  })

  it('claims a limited coupon with guarded updateMany before recording usage', () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, '..', '..', 'app', 'api', 'orders', 'route.ts'),
      'utf8',
    )
    expect(source).toContain('tx.coupon.updateMany')
    expect(source).toContain('usageCount: { lt: c.usageLimit }')
    expect(source).toContain("throw new Error('COUPON_EXHAUSTED')")
  })

  it('persists a unique checkout request id for retry-safe order creation', () => {
    const schema = fs.readFileSync(
      path.resolve(__dirname, '..', '..', 'prisma', 'schema.prisma'),
      'utf8',
    )
    const route = fs.readFileSync(
      path.resolve(__dirname, '..', '..', 'app', 'api', 'orders', 'route.ts'),
      'utf8',
    )
    expect(schema).toContain('checkoutRequestId        String?')
    expect(schema).toContain('@@unique([userId, checkoutRequestId])')
    expect(route).toContain("request.headers.get('idempotency-key')")
    expect(route).toContain('checkoutRequestId,')
    expect(route).toContain("err.code === 'P2002'")
  })

  it('generates unique opaque order numbers under a tight loop', () => {
    const numbers = Array.from({ length: 10_000 }, generateOrderNumber)
    expect(new Set(numbers).size).toBe(numbers.length)
    expect(numbers.every((value) => /^ORD-[A-Z0-9]+-[A-F0-9]{8}$/.test(value))).toBe(true)
  })

  it('uses and snapshots variant-specific price and variant id', () => {
    const quoteSource = fs.readFileSync(
      path.resolve(__dirname, '..', '..', 'lib', 'order-pricing-quote.ts'),
      'utf8',
    )
    const orderSource = fs.readFileSync(
      path.resolve(__dirname, '..', '..', 'app', 'api', 'orders', 'route.ts'),
      'utf8',
    )
    expect(quoteSource).toContain('variant.sellingPrice')
    expect(orderSource).toContain('variant?.sellingPrice')
    expect(orderSource).toContain('variantId: item.variantId')
  })
})
