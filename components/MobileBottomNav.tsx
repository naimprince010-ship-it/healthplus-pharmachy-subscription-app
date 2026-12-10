'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { useCart } from '@/contexts/CartContext'
import { Gift } from 'lucide-react'

/** Eagerly prefetch RSC payload for all tab targets so navigation feels instant after first paint. */
const BOTTOM_TAB_HREFS = ['/', '/products', '/flash-sale', '/cart', '/dashboard'] as const

export function MobileBottomNav() {
  const pathname = usePathname()
  const router = useRouter()
  const { itemCount } = useCart()

  useEffect(() => {
    BOTTOM_TAB_HREFS.forEach((href) => {
      router.prefetch(href)
    })
  }, [router])

  const navItems = [
    { href: '/', label: 'হোম', iconType: 'home' },
    { href: '/products', label: 'ক্যাটাগরি', iconType: 'shop' },
    { href: '/flash-sale', label: 'অফার', iconType: 'offers' },
    { href: '/cart', label: 'কার্ট', iconType: 'cart', badge: itemCount },
    { href: '/dashboard', label: 'অ্যাকাউন্ট', iconType: 'profile' },
  ]

  const renderIcon = (iconType: string, isActive: boolean) => {
    const color = isActive ? '#0d9488' : '#6b7280'
    
    switch (iconType) {
      case 'home':
        return (
          <svg className="h-6 w-6" viewBox="0 0 24 24" fill={isActive ? color : 'none'} stroke={color} strokeWidth="2">
            <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" strokeLinecap="round" strokeLinejoin="round" />
            <polyline points="9 22 9 12 15 12 15 22" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )
      case 'shop':
        return (
          <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2">
            <rect x="3" y="3" width="7" height="7" rx="1" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="14" y="3" width="7" height="7" rx="1" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="14" y="14" width="7" height="7" rx="1" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="3" y="14" width="7" height="7" rx="1" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )
      case 'offers':
        return (
          <Gift className="h-6 w-6" />
        )
      case 'cart':
        return (
          <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2">
            <circle cx="9" cy="21" r="1" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="20" cy="21" r="1" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M1 1h4l2.68 13.39a2 2 0 002 1.61h9.72a2 2 0 002-1.61L23 6H6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )
      case 'profile':
        return (
          <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2">
            <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="12" cy="7" r="4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )
      default:
        return null
    }
  }

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-gray-200 bg-white shadow-lg lg:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="flex h-16 items-center justify-around">
        {navItems.map((item) => {
          const isActive = pathname === item.href || 
            (item.href !== '/' && pathname.startsWith(item.href))

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={pathname === item.href ? "page" : undefined}
              prefetch
              aria-label={item.href === '/cart' && itemCount > 0 ? `${item.label}, ${itemCount} items` : item.label}
              className={`relative flex min-h-[48px] min-w-0 flex-1 touch-manipulation flex-col items-center justify-center py-2 text-xs transition-transform duration-75 will-change-transform active:scale-95 active:opacity-80 ${
                isActive
                  ? 'text-purchase'
                  : 'text-purchase-muted hover:text-purchase'
              }`}
            >
              <div className="relative">
                {renderIcon(item.iconType, isActive)}
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-cart-badge px-1 text-[10px] font-bold text-white">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </div>
              <span className={`mt-1 ${isActive ? 'font-semibold' : 'font-medium'}`}>{item.label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
