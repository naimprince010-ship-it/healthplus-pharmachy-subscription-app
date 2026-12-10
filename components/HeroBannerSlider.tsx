'use client'

import { useState, useEffect, useCallback, useRef, type CSSProperties, type ReactNode } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { resolveMediaUrl } from '@/lib/media-url'

export interface HeroBanner {
  id: string
  title: string
  subtitle?: string | null
  description?: string | null
  imageUrl: string
  imageDesktopUrl?: string | null
  ctaLabel?: string | null
  ctaUrl?: string | null
  bgColor?: string | null
  textColor?: string | null
  link?: string | null
}

interface HeroBannerSliderProps {
  banners: HeroBanner[]
  /** Auto-slide interval in ms (default 4500) */
  interval?: number
  /** Rendered if a CMS banner image cannot load. */
  fallback?: ReactNode
}

function getImageUrl(banner: HeroBanner): string {
  return resolveMediaUrl(banner.imageDesktopUrl || banner.imageUrl) || ''
}

function getCtaUrl(banner: HeroBanner): string | null {
  return banner.ctaUrl || banner.link || null
}

function BannerImage({ banner, priority, onReady, onFailure }: { banner: HeroBanner; priority: boolean; onReady: () => void; onFailure: () => void }) {
  const imageRef = useRef<HTMLImageElement | null>(null)
  const src = getImageUrl(banner)

  useEffect(() => {
    const image = imageRef.current
    if (!src || (image?.complete && image.naturalWidth === 0)) onFailure()
  }, [src, onFailure])

  if (!src) return null

  return <Image
    ref={imageRef}
    src={src}
    alt={banner.title}
    fill
    sizes="(max-width: 1400px) 100vw, 1400px"
    className="object-cover"
    priority={priority}
    loading={priority ? undefined : 'lazy'}
    draggable={false}
    onLoad={(event) => event.currentTarget.naturalWidth > 0 ? onReady() : onFailure()}
    onError={onFailure}
  />
}

export function HeroBannerSlider({ banners, interval = 4500, fallback = null }: HeroBannerSliderProps) {
  const [current, setCurrent] = useState(0)
  const [isAnimating, setIsAnimating] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [failedBannerIds, setFailedBannerIds] = useState<Set<string>>(() => new Set())
  const [loadedBannerIds, setLoadedBannerIds] = useState<Set<string>>(() => new Set())
  const [reduceMotion, setReduceMotion] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const availableBanners = banners.filter((banner) => !failedBannerIds.has(banner.id))
  const total = availableBanners.length

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduceMotion(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  const markBannerFailed = useCallback((id: string) => {
    setFailedBannerIds((ids) => {
      if (ids.has(id)) return ids
      const nextIds = new Set(ids)
      nextIds.add(id)
      return nextIds
    })
  }, [])

  const markBannerReady = useCallback((id: string) => {
    setLoadedBannerIds((ids) => {
      if (ids.has(id)) return ids
      const nextIds = new Set(ids)
      nextIds.add(id)
      return nextIds
    })
  }, [])

  useEffect(() => {
    setCurrent((index) => total > 0 ? Math.min(index, total - 1) : 0)
  }, [total])

  const goTo = useCallback(
    (index: number) => {
      if (isAnimating || index === current) return
      setIsAnimating(true)
      setCurrent((index + total) % total)
      setTimeout(() => setIsAnimating(false), 600)
    },
    [current, isAnimating, total]
  )

  const next = useCallback(() => goTo(current + 1), [current, goTo])
  const prev = useCallback(() => goTo(current - 1), [current, goTo])

  // Auto-play
  useEffect(() => {
    if (total <= 1 || isPaused || reduceMotion) return
    timerRef.current = setTimeout(next, interval)
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [current, isPaused, next, interval, reduceMotion, total])

  if (total === 0) return fallback

  return (
    <div
      className="relative min-h-[340px] w-full overflow-hidden rounded-[20px] lg:rounded-[22px]"
      style={{ minHeight: '340px' }}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      {/* Slides */}
      <div className="relative w-full h-full" style={{ minHeight: '340px' }}>
        {availableBanners.map((b, i) => {
          const bCta = getCtaUrl(b)
          const isActive = i === current
          const isLoaded = loadedBannerIds.has(b.id)
          return (
            <div
              key={b.id}
              aria-hidden={!isActive}
              className="absolute inset-0 transition-opacity duration-500"
              style={{
                opacity: isActive ? 1 : 0,
                zIndex: isActive ? 10 : 0,
                pointerEvents: isActive ? 'auto' : 'none',
              }}
            >
              {/* Background */}
              <div
                className="absolute inset-0"
                style={{
                  backgroundColor: isLoaded ? (b.bgColor || '#0d4a3a') : '#ffffff',
                }}
              >
                <BannerImage banner={b} priority={i === 0} onReady={() => markBannerReady(b.id)} onFailure={() => markBannerFailed(b.id)} />
                {/* Overlay gradient */}
                {isLoaded && <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/40 to-black/10" />}
              </div>

              {/* Content */}
              {isLoaded && <div
                className="relative z-10 flex h-full flex-col justify-center px-10 py-10"
                style={{ minHeight: '340px' }}
              >
                <div
                  className="banner-copy w-fit max-w-[520px] rounded-xl p-4"
                  data-custom-ink={b.textColor && b.textColor.toLowerCase() !== '#ffffff' ? true : undefined}
                  style={{ '--banner-ink': b.textColor || '#fff' } as CSSProperties}
                >
                  {b.subtitle && (
                    <p className="mb-2 text-xs font-semibold uppercase tracking-widest">
                      {b.subtitle}
                    </p>
                  )}
                  <h2
                    className="font-extrabold leading-tight"
                    style={{ fontSize: '2rem', lineHeight: 1.25 }}
                  >
                    {b.title}
                  </h2>
                  {b.description && (
                    <p className="mt-3 text-sm leading-relaxed max-w-sm">
                      {b.description}
                    </p>
                  )}
                  {bCta && b.ctaLabel && (
                    <Link
                      href={bCta}
                      className="mt-6 inline-flex items-center gap-2 rounded-xl bg-offer px-6 py-3 text-sm font-bold text-white shadow-lg transition-all hover:-translate-y-0.5 hover:bg-orange-800 hover:shadow-xl"
                    >
                      {b.ctaLabel}
                      <ChevronRight className="h-4 w-4" />
                    </Link>
                  )}
                </div>
              </div>}
            </div>
          )
        })}
      </div>

      {/* Prev / Next arrows — only if > 1 banner */}
      {total > 1 && (
        <>
          <button
            onClick={prev}
            aria-label="Previous banner"
            className="absolute left-3 top-1/2 z-20 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full bg-black/70 text-white backdrop-blur-sm transition-all hover:bg-black/85 hover:scale-110"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            onClick={next}
            aria-label="Next banner"
            className="absolute right-3 top-1/2 z-20 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full bg-black/70 text-white backdrop-blur-sm transition-all hover:bg-black/85 hover:scale-110"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </>
      )}

      {/* Dot indicators */}
      {total > 1 && (
        <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/70">
          {availableBanners.map((_, i) => (
            <button
              key={i}
              onClick={() => goTo(i)}
              aria-label={`Go to slide ${i + 1}`}
              className="flex h-11 w-11 items-center justify-center rounded-full"
            >
              <span className="h-2 rounded-full transition-all duration-300" style={{ width: i === current ? '24px' : '8px', backgroundColor: i === current ? '#ffffff' : 'rgba(255,255,255,0.72)' }} />
            </button>
          ))}
        </div>
      )}

      {/* Progress bar */}
      {total > 1 && !isPaused && !reduceMotion && (
        <div className="absolute bottom-0 left-0 right-0 z-20 h-0.5 bg-white/20">
          <div
            key={current}
            className="h-full bg-orange-400"
            style={{
              animation: `slider-progress ${interval}ms linear forwards`,
            }}
          />
          <style>{`
            @keyframes slider-progress {
              from { width: 0%; }
              to   { width: 100%; }
            }
          `}</style>
        </div>
      )}
    </div>
  )
}
