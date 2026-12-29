'use client'

import { useEffect, useState, createContext, useContext, ReactNode } from 'react'
import { useHydrated } from '@/lib/use-hydrated'

interface PWAContextType {
  isInstalled: boolean
  isInstallable: boolean
  isIOS: boolean
  isStandalone: boolean
  promptInstall: () => Promise<void>
  dismissInstallPrompt: () => void
  showInstallPrompt: boolean
  hasUpdate: boolean
  applyUpdate: () => Promise<void>
}

const PWAContext = createContext<PWAContextType | null>(null)

export function usePWA() {
  const context = useContext(PWAContext)
  if (!context) {
    throw new Error('usePWA must be used within a PWAProvider')
  }
  return context
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function PWAProvider({ children }: { children: ReactNode }) {
  const [isInstalled, setIsInstalled] = useState(false)
  const [isInstallable, setIsInstallable] = useState(false)
  const mounted = useHydrated()
  const isIOS = mounted && /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as Window & { MSStream?: unknown }).MSStream
  const isStandalone = mounted && (window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true)
  const [showInstallPrompt, setShowInstallPrompt] = useState(false)
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [hasUpdate, setHasUpdate] = useState(false)
  const [swRegistration, setSwRegistration] = useState<ServiceWorkerRegistration | null>(null)

  useEffect(() => {
    if (!mounted) return

    let alreadyControlled = Boolean(navigator.serviceWorker?.controller)
    const onControllerChange = () => {
      if (alreadyControlled) window.location.reload()
      alreadyControlled = true
    }

        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.register('/sw.js').then((registration) => {
            console.log('Service Worker registered:', registration.scope)
            setSwRegistration(registration)

            // Check if there's already a waiting SW
            if (registration.waiting) {
              setHasUpdate(true)
            }

            // Listen for new SW updates
            registration.addEventListener('updatefound', () => {
              const newWorker = registration.installing
              if (!newWorker) return

              newWorker.addEventListener('statechange', () => {
                if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                  setHasUpdate(true)
                }
              })
            })
          }).catch((error) => {
            console.error('Service Worker registration failed:', error)
          })

          navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)
        }

    const isFacebookBrowser = /FBAN\/|FBAV\/|FB_IAB\//i.test(navigator.userAgent)
    let promptTimer: ReturnType<typeof setTimeout>
    const schedulePrompt = (delay: number) => {
      if (isStandalone || isFacebookBrowser || isIOS || window.matchMedia('(max-width: 1023px)').matches) return
      try {
        const dismissed = Number(localStorage.getItem('pwa-install-dismissed') || 0)
        if (Date.now() - dismissed <= 7 * 24 * 60 * 60 * 1000) return
      } catch {
        return
      }
      clearTimeout(promptTimer)
      promptTimer = setTimeout(() => setShowInstallPrompt(true), delay)
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
      setIsInstallable(true)
      
      schedulePrompt(3000)
    }

    const handleAppInstalled = () => {
      clearTimeout(promptTimer)
      setIsInstalled(true)
      setIsInstallable(false)
      setShowInstallPrompt(false)
      setDeferredPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)

    return () => {
      clearTimeout(promptTimer)
      navigator.serviceWorker?.removeEventListener('controllerchange', onControllerChange)
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [mounted, isIOS, isStandalone])

  const promptInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt()
      const { outcome } = await deferredPrompt.userChoice
      if (outcome === 'accepted') {
        setIsInstalled(true)
      }
      setDeferredPrompt(null)
      setShowInstallPrompt(false)
    }
  }

  const dismissInstallPrompt = () => {
    setShowInstallPrompt(false)
    try {
      localStorage.setItem('pwa-install-dismissed', Date.now().toString())
    } catch {
      // The prompt stays dismissed for this visit when storage is restricted.
    }
  }

    const applyUpdate = async () => {
      if (swRegistration?.waiting) {
        swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' })
      }
    }

  return (
        <PWAContext.Provider
          value={{
            isInstalled: isInstalled || isStandalone,
            isInstallable,
            isIOS,
            isStandalone,
            promptInstall,
            dismissInstallPrompt,
            showInstallPrompt,
            hasUpdate,
            applyUpdate,
          }}
        >
      {children}
    </PWAContext.Provider>
  )
}
