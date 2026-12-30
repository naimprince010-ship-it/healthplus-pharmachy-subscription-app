import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DELETE, PATCH } from '@/app/api/user/addresses/[id]/route'

const mocks = vi.hoisted(() => {
  const address = { findFirst: vi.fn(), update: vi.fn(), updateMany: vi.fn(), create: vi.fn() }
  return { address, transaction: vi.fn(), auth: vi.fn() }
})

vi.mock('@/lib/auth', () => ({ auth: mocks.auth }))
vi.mock('@/lib/prisma', () => ({
  prisma: { address: mocks.address, $transaction: mocks.transaction },
}))

const context = { params: Promise.resolve({ id: 'previous-address' }) }
const existing = {
  id: 'previous-address', userId: 'shopper', fullName: 'আগের নাম',
  phone: '01700000000', addressLine1: 'বাড়ি ১২, রোড ৩, ধানমন্ডি',
  addressLine2: null, city: 'ঢাকা', zoneId: 'zone', isDefault: true,
  hiddenFromCheckout: false,
}

function request(method: string, body?: object) {
  return new NextRequest('http://localhost/api/user/addresses/previous-address', {
    method,
    ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  })
}

describe('saved address lifecycle', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.auth.mockResolvedValue({ user: { id: 'shopper' } })
    mocks.address.findFirst.mockResolvedValue(existing)
    mocks.transaction.mockImplementation((work) => work({ address: mocks.address }))
  })

  it('creates a new address for checkout without changing historical delivery fields', async () => {
    mocks.address.create.mockResolvedValue({ ...existing, id: 'new-address', fullName: 'নতুন নাম' })

    const response = await PATCH(request('PATCH', { fullName: 'নতুন নাম' }), context)

    expect(response.status).toBe(200)
    expect((await response.json()).address.id).toBe('new-address')
    expect(mocks.address.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: existing.id },
      data: { hiddenFromCheckout: true, isDefault: false },
    })
    expect(mocks.address.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        userId: 'shopper', fullName: 'নতুন নাম', addressLine1: existing.addressLine1, isDefault: true,
      }),
    }))
  })

  it('keeps the address ID when only the default flag changes', async () => {
    mocks.address.update.mockResolvedValue(existing)

    const response = await PATCH(request('PATCH', { isDefault: true }), context)

    expect(response.status).toBe(200)
    expect(mocks.address.create).not.toHaveBeenCalled()
    expect(mocks.address.updateMany).toHaveBeenCalledWith({
      where: { userId: 'shopper', isDefault: true, NOT: { id: existing.id } },
      data: { isDefault: false },
    })
  })

  it('hides a deleted address while retaining the historical record', async () => {
    const response = await DELETE(request('DELETE'), context)

    expect(response.status).toBe(200)
    expect(mocks.address.update).toHaveBeenCalledWith({
      where: { id: existing.id },
      data: { hiddenFromCheckout: true, isDefault: false },
    })
  })

  it('rejects edits to an address unavailable to the shopper', async () => {
    mocks.address.findFirst.mockResolvedValue(null)

    const response = await PATCH(request('PATCH', { fullName: 'নতুন নাম' }), context)

    expect(response.status).toBe(404)
    expect(mocks.address.update).not.toHaveBeenCalled()
    expect(mocks.address.create).not.toHaveBeenCalled()
  })
})
