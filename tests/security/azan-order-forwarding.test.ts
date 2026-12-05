import { afterEach, expect, it, vi } from 'vitest'
import { forwardOrderToAzanById } from '@/lib/integrations/forward-order-to-azan'

const db = vi.hoisted(() => ({ findUnique: vi.fn(), update: vi.fn() }))
vi.mock('@/lib/prisma', () => ({ prisma: { order: db } }))

afterEach(() => {
  vi.clearAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('forwards a leading-zero barcode and saves the Azan order ID from the response data', async () => {
  vi.stubEnv('AZAN_WHOLESALE_FORWARD_ORDERS', 'true')
  vi.stubEnv('AZAN_WHOLESALE_APP_ID', 'fixture-id')
  vi.stubEnv('AZAN_WHOLESALE_SECRET_KEY', 'fixture-secret')
  vi.stubEnv('AZAN_WHOLESALE_BASE_URL', 'https://betaapi.azanwholesale.com')
  const send = vi.fn(async (_url: string, _options: RequestInit) => Response.json(
    { success: true, status: 201, data: { id: 228074, order_status: 'Pending' } }, { status: 201 },
  ))
  vi.stubGlobal('fetch', send)
  db.findUnique.mockResolvedValue({
    id: 'order-1', orderNumber: 'ORD-123', userId: 'user-1', user: { phone: '' },
    address: { fullName: 'Sandbox Test', addressLine1: 'Fixture address', city: 'Dhaka', zone: { name: 'Dhaka' } },
    items: [{ quantity: 2, price: 1450, product: {
      id: 'product-cuid', name: 'Fixture product', supplierSku: '077043001776',
      supplierProductId: 1102, cost: 1100, purchasePrice: 1100, sellingPrice: 1450, mrp: 1450,
      category: { name: 'Azan Wholesale' },
    } }],
  })
  expect(await forwardOrderToAzanById('order-1')).toEqual({ ok: true, lineCount: 1 })
  const [url, options] = send.mock.calls[0]
  expect(url).toBe('https://betaapi.azanwholesale.com/api/orders/store')
  const payload = JSON.parse(String(options.body))
  expect(payload.order_details[0]).toMatchObject({ sku: '077043001776', supplier_product_id: 1102, quantity: 2 })
  expect(payload.order_details[0]).not.toHaveProperty('product_id')
  expect(payload.shipping_address).toMatchObject({ name: 'Sandbox Test', address: 'Fixture address, Dhaka, Dhaka' })
  expect(db.update).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ azanOrderId: '228074', azanStatus: 'Pending' }),
  }))
})
