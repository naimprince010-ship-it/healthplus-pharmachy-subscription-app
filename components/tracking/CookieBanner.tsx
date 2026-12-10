'use client'

import { useState } from 'react'
import { useHydrated } from '@/lib/use-hydrated'
import type { GdprSettings } from '@/lib/admin/settings'

interface CookieBannerProps {
  settings: GdprSettings
}

const COOKIE_CONSENT_KEY = 'cookieConsent'
const COOKIE_MAX_AGE = 365 * 24 * 60 * 60 // 1 year in seconds

function getCookieConsent(): string | null {
  if (typeof window === 'undefined') return null
  const consent = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${COOKIE_CONSENT_KEY}=`))
  return consent?.split('=')[1] || null
}

function setCookieConsent(value: 'accepted' | 'declined') {
  document.cookie = `${COOKIE_CONSENT_KEY}=${value}; path=/; max-age=${COOKIE_MAX_AGE}; SameSite=Lax`
  // Dispatch event so TrackingScripts can react
  window.dispatchEvent(new Event('cookieConsentChanged'))
}

export default function CookieBanner({ settings }: CookieBannerProps) {
  const mounted = useHydrated()
  const [dismissed, setDismissed] = useState(false)

  const handleAccept = () => {
    setCookieConsent('accepted')
    setDismissed(true)
  }

  const handleDecline = () => {
    setCookieConsent('declined')
    setDismissed(true)
  }

  if (!mounted || !settings.cookieBannerEnabled || dismissed || getCookieConsent()) return null

  return (
    <div data-cookie-banner className="fixed bottom-0 left-0 right-0 z-[60] bg-white border-t border-gray-200 shadow-lg p-4 md:p-6">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex-1 text-center md:text-left">
          <p className="text-sm text-gray-700">
            {settings.cookieBannerText}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {settings.requireConsentForTracking && (
            <button
              onClick={handleDecline}
              className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-800 border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
            >
              প্রত্যাখ্যান করুন
            </button>
          )}
          <button
            onClick={handleAccept}
            className="px-4 py-2 text-sm font-medium text-white bg-purchase rounded-md hover:bg-purchase-hover transition-colors"
          >
            গ্রহণ করুন
          </button>
        </div>
      </div>
    </div>
  )
}
