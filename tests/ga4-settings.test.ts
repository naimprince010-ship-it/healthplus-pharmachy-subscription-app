import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolveGA4Settings } from '@/lib/settings/ga4'

afterEach(() => vi.unstubAllEnvs())

describe('Halalzi GA4 rollout settings', () => {
  it('enables the approved stream only in production when no stream is configured', () => {
    vi.stubEnv('VERCEL_ENV', 'production')
    expect(resolveGA4Settings({ enabled: false, measurementId: '' })).toEqual({
      enabled: true, measurementId: 'G-BY4S3DCLGX',
    })
    vi.stubEnv('VERCEL_ENV', 'preview')
    expect(resolveGA4Settings()).toEqual({ enabled: false, measurementId: '' })
  })

  it('preserves a saved administrator off choice and changes to the stream', () => {
    vi.stubEnv('VERCEL_ENV', 'production')
    const saved = { enabled: false, measurementId: 'G-ADMIN1234' }
    expect(resolveGA4Settings(saved)).toEqual(saved)
  })
})
