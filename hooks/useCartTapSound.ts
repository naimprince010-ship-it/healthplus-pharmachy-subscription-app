'use client'

import { useEffect, useRef, useState } from 'react'

const storageKey = 'halalzi_cart_tap_sound'

export function useCartTapSound() {
  const [enabled, setEnabled] = useState(false)
  const enabledRef = useRef(false)
  const audio = useRef<HTMLAudioElement | null>(null)
  const tapInThisEvent = useRef(false)

  useEffect(() => {
    function readPreference() {
      try {
        enabledRef.current = localStorage.getItem(storageKey) === 'on'
        if (!enabledRef.current) audio.current?.pause()
        setEnabled(enabledRef.current)
      } catch {
        // Keep the current tab's preference when browser storage is unavailable.
      }
    }
    function onStorage(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) readPreference()
    }
    readPreference()
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('storage', onStorage)
      audio.current?.pause()
      audio.current = null
    }
  }, [])

  function setTapSoundEnabled(value: boolean) {
    enabledRef.current = value
    if (!value) audio.current?.pause()
    setEnabled(value)
    try {
      localStorage.setItem(storageKey, value ? 'on' : 'off')
    } catch {
      // Muting and unmuting still work for this visit.
    }
  }

  function playTap() {
    if (!enabledRef.current || tapInThisEvent.current) return
    // A bundle can add several lines from one tap.
    tapInThisEvent.current = true
    queueMicrotask(() => { tapInThisEvent.current = false })
    try {
      const clip = audio.current ??= new Audio('/sounds/cart-tap.wav')
      if (clip.currentTime) clip.currentTime = 0
      void clip.play().catch(() => {})
    } catch {
      // Audio is optional when the browser or device blocks playback.
    }
  }

  return { tapSoundEnabled: enabled, setTapSoundEnabled, playTap }
}
