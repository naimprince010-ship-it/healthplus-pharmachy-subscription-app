import { DesktopHome, DesktopHomeHero } from '@/components/DesktopHome'
import { MobileHome, MobileHomeHero } from '@/components/MobileHome'
import { getCuratedHomeData, getHomeSections } from '@/lib/home-page-data'
import { getActiveBanners } from '@/lib/banners'
import { BANNER_LOCATIONS } from '@/lib/banner-constants'
import { getBasicSettings } from '@/lib/settings-server'
import { prisma } from '@/lib/prisma'

/** Stream the hero as soon as its own data is ready, independently of catalog queries. */
export async function HomeHeroDeferred() {
  const now = new Date()
  const [desktopBanners, mobileBanners, basicSettings, coupons] = await Promise.all([
    getActiveBanners(BANNER_LOCATIONS.HOME_HERO, 'desktop'),
    getActiveBanners(BANNER_LOCATIONS.HOME_HERO, 'mobile'),
    getBasicSettings(),
    prisma.coupon.findMany({
      where: {
        isActive: true,
        discountType: 'PERCENTAGE',
        startDate: { lte: now },
        endDate: { gte: now },
      },
      orderBy: [{ discountAmount: 'desc' }, { createdAt: 'asc' }],
      select: { code: true, discountAmount: true, usageLimit: true, usageCount: true },
    }),
  ])
  const coupon = coupons.find((item) => item.usageLimit === null || item.usageCount < item.usageLimit)
  const offer = coupon ? { code: coupon.code, percentage: Math.round(coupon.discountAmount) } : null
  const shared = {
    offer,
    hotline: basicSettings.storePhone.trim(),
    whatsappNumber: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.trim() ?? '',
  }

  return (
    <>
      <div className="hidden lg:block">
        <DesktopHomeHero
          {...shared}
          heroBanners={desktopBanners}
        />
      </div>
      <div className="block lg:hidden">
        <MobileHomeHero offer={offer} heroBanners={mobileBanners} />
      </div>
    </>
  )
}

export async function HomePageDeferred() {
  const [homeSections, curated, cartSettings] = await Promise.all([
    getHomeSections(),
    getCuratedHomeData(),
    prisma.cartPageSettings.findFirst({ select: { freeDeliveryThreshold: true } }),
  ])
  return (
    <>
      <div className="hidden lg:block">
        <DesktopHome homeSections={homeSections} curated={curated} />
      </div>
      <div className="lg:hidden">
        <MobileHome homeSections={homeSections} curated={curated} freeDeliveryThreshold={cartSettings?.freeDeliveryThreshold ?? null} />
      </div>
    </>
  )
}
