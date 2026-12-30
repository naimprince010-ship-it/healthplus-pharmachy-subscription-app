import { DEFAULT_GA4_SETTINGS, type GA4Settings } from '@/lib/admin/settings'

const HALALZI_MEASUREMENT_ID = 'G-BY4S3DCLGX'

export function resolveGA4Settings(saved?: Partial<GA4Settings>): GA4Settings {
  const settings = { ...DEFAULT_GA4_SETTINGS, ...saved }
  if (process.env.VERCEL_ENV === 'production' && !settings.measurementId?.trim()) {
    return { enabled: true, measurementId: HALALZI_MEASUREMENT_ID }
  }
  return settings
}
