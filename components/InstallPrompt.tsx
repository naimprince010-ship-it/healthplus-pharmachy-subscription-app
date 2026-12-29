'use client'

import { usePWA } from './PWAProvider'
import { X, Share, Plus, Download, RefreshCw } from 'lucide-react'

export function UpdatePrompt() {
  const { hasUpdate, applyUpdate, isStandalone } = usePWA()

  if (!hasUpdate || !isStandalone) {
    return null
  }

  return (
    <div className="fixed top-0 left-0 right-0 z-50 p-3 bg-teal-600 text-white shadow-lg animate-slide-up">
      <div className="flex items-center justify-between max-w-screen-xl mx-auto px-4">
        <div className="flex items-center gap-3">
          <RefreshCw className="w-5 h-5" />
          <span className="text-sm font-medium">নতুন ভার্সন আছে</span>
        </div>
        <button
          onClick={applyUpdate}
          className="px-4 py-1.5 bg-white text-teal-600 text-sm font-medium rounded-full hover:bg-teal-50 transition-colors"
        >
          আপডেট করুন
        </button>
      </div>
    </div>
  )
}

export function HomeScreenOption() {
  const { isIOS, isStandalone, isInstallable, promptInstall } = usePWA()
  if (isStandalone || (!isIOS && !isInstallable) || /FBAN\/|FBAV\/|FB_IAB\//i.test(navigator.userAgent)) return null
  if (!isIOS) return (
    <button type="button" onClick={promptInstall} className="flex min-h-11 items-center gap-2">
      <Download size={17} /> Halalzi অ্যাপ ইনস্টল করুন
    </button>
  )
  return (
    <details className="text-sm">
      <summary className="cursor-pointer py-3 font-semibold">হোম স্ক্রিনে Halalzi যোগ করুন</summary>
      <ol className="space-y-2 pb-4">
        <li>১। Safari-তে <Share aria-hidden className="inline size-4" /> শেয়ার বাটনে চাপুন।</li>
        <li>২। <Plus aria-hidden className="inline size-4" /> Add to Home Screen বেছে নিয়ে Add চাপুন।</li>
      </ol>
    </details>
  )
}

export function InstallPrompt() {
  const { showInstallPrompt, isIOS, isInstallable, promptInstall, dismissInstallPrompt, isStandalone } = usePWA()

  if (!showInstallPrompt || isStandalone) {
    return null
  }

  if (isIOS) return null

  if (!isInstallable) {
    return null
  }

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 p-4 bg-white border-t border-gray-200 shadow-lg animate-slide-up md:bottom-4 md:left-4 md:right-auto md:w-80 md:rounded-lg md:border">
      <button
        onClick={dismissInstallPrompt}
        className="absolute top-2 right-2 p-1 text-gray-400 hover:text-gray-600"
        aria-label="Close"
      >
        <X className="w-5 h-5" />
      </button>
      
      <div className="flex items-start gap-3 pr-6">
        <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-teal-700 flex items-center justify-center">
          <span className="text-white font-bold text-lg">H+</span>
        </div>
        
        <div className="flex-1">
          <h3 className="font-semibold text-gray-900 text-sm">Install Halalzi App</h3>
          <p className="text-xs text-gray-500 mt-1">
            Get quick access from your home screen
          </p>
        </div>
      </div>
      
      <div className="mt-4 flex gap-2">
        <button
          onClick={promptInstall}
          className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-teal-700 text-white text-sm font-medium rounded-lg hover:bg-teal-800 transition-colors"
        >
          <Download className="w-4 h-4" />
          Install App
        </button>
        <button
          onClick={dismissInstallPrompt}
          className="py-2.5 px-4 text-sm text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
        >
          Not now
        </button>
      </div>
    </div>
  )
}
