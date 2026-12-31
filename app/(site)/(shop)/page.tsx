import { Suspense } from 'react'
import { HomeHeroDeferred, HomePageDeferred } from '@/components/HomePageDeferred'
import { HomeHeroSkeleton, HomePageSkeleton } from '@/components/HomePageSkeleton'

/** Database-backed home data is resolved per request; this avoids DB access during builds. */
export const dynamic = 'force-dynamic'

export default function HomePage() {
  return (
    <>
      <Suspense fallback={<HomeHeroSkeleton />}>
        <HomeHeroDeferred />
      </Suspense>
      <Suspense fallback={<HomePageSkeleton />}>
        <HomePageDeferred />
      </Suspense>
    </>
  )
}
