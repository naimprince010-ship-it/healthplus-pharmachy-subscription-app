import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { syncFacebookHistory } from '@/lib/facebook-history'

const db = vi.hoisted(() => {
  const tx = {
    setting: { findUnique: vi.fn().mockResolvedValue(null), upsert: vi.fn() },
    $queryRaw: vi.fn(),
  }
  return { ...tx, $transaction: vi.fn((work: (client: typeof tx) => unknown) => work(tx)) }
})
vi.mock('@/lib/prisma', () => ({ prisma: db }))

describe('Facebook history verification before publishing', () => {
  const now = new Date('2026-12-10T03:00:00Z')
  const read = () => syncFacebookHistory({ pageId: '123', token: 'test' }, 'https://shop.example', now)
  const fetchPage = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.clearAllMocks()
    fetchPage.mockReset()
    vi.useFakeTimers()
    vi.setSystemTime(now)
    vi.stubGlobal('fetch', fetchPage)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('recovers from a 500 and a network failure before advancing the checkpoint once', async () => {
    fetchPage.mockResolvedValueOnce(Response.json({}, { status: 500 }))
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(Response.json({ data: [] }))
    const done = expect(read()).resolves.toMatchObject({ complete: true })
    await vi.runAllTimersAsync()
    await done
    expect(fetchPage).toHaveBeenCalledTimes(3)
    expect(new Set(fetchPage.mock.calls.map(([url]) => String(url))).size).toBe(1)
    expect(db.setting.upsert).toHaveBeenCalledTimes(1)
  })

  it.each([
    { status: 500, calls: 3, retryAfter: '' },
    { status: 403, calls: 1, retryAfter: '' },
    { status: 429, calls: 1, retryAfter: '120' },
  ])('stops safely on HTTP $status without advancing the history', async ({ status, calls, retryAfter }) => {
    fetchPage.mockImplementation(async () => Response.json({ error: { code: 42 } }, {
      status, headers: retryAfter ? { 'Retry-After': retryAfter } : {},
    }))
    const done = expect(read()).rejects.toThrow('HTTP ' + status + ', Graph code 42')
    await vi.runAllTimersAsync()
    await done
    expect(fetchPage).toHaveBeenCalledTimes(calls)
    expect(db.$transaction).not.toHaveBeenCalled()
  })
})
