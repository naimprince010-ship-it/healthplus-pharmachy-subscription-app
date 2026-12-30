import { getAllTrackingSettingsServer } from '@/lib/settings/server'
import TrackingScripts from './TrackingScripts'
import CookieBanner from './CookieBanner'

export default async function TrackingProvider() {
  const { fbPixel, tiktokPixel, gtm, ga4, gdpr } = await getAllTrackingSettingsServer()

  const consentSettings = ga4.enabled
    ? {
      ...gdpr,
      cookieBannerEnabled: true,
      requireConsentForTracking: true,
      cookieBannerText: 'আপনার সম্মতিতে Halalzi সাইট ব্যবহার ও কেনাকাটার তথ্য মাপে।',
    } : gdpr

  return (
    <>
      <TrackingScripts
        fbPixel={fbPixel}
        tiktokPixel={tiktokPixel}
        gtm={gtm}
        ga4={ga4}
        gdpr={gdpr}
      />
      <CookieBanner settings={consentSettings} />
    </>
  )
}
