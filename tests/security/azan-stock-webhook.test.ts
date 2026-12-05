import { afterEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST } from '@/app/api/update-stock/route'
import { applyAzanInboundProductUpdate } from '@/lib/integrations/azan-inbound-update'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/integrations/azan-inbound-update', () => ({
  isValidAzanInboundRequest: () => false,
  applyAzanInboundProductUpdate: vi.fn(async () => ({ ok: true, product: {} })),
}))

afterEach(() => {
  vi.clearAllMocks()
  vi.unstubAllEnvs()
})

describe('Azan stock webhook headers', () => {
  function send(appId: string, key: string) {
    return POST(new NextRequest('https://halalzi.com/api/update-stock', {
      method: 'POST',
      headers: { 'App-ID': appId, 'Secret-Key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sku: '12345678', supplier: 'AzanWholeSale', stock: 0 }),
    }))
  }

  it('accepts the documented credential pair and responds with the supplier acknowledgement', async () => {
    vi.stubEnv('AZAN_WHOLESALE_APP_ID', 'store-id')
    vi.stubEnv('AZAN_WHOLESALE_SECRET_KEY', 'fixture-key')
    const response = await send('store-id', 'fixture-key')
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: true, message: 'Stock updated successfully' })
    expect(applyAzanInboundProductUpdate).toHaveBeenCalledWith('stock', expect.objectContaining({ sku: '12345678', stock: 0 }))
  })

  it.each([['wrong-store', 'fixture-key'], ['store-id', 'invalid-key']])('rejects a mismatched credential pair', async (appId, key) => {
    vi.stubEnv('AZAN_WHOLESALE_APP_ID', 'store-id')
    vi.stubEnv('AZAN_WHOLESALE_SECRET_KEY', 'fixture-key')
    expect((await send(appId, key)).status).toBe(401)
    expect(applyAzanInboundProductUpdate).not.toHaveBeenCalled()
  })
})
