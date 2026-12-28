import { NextResponse } from 'next/server'
import { districts } from '@/lib/districts'
import { getAllThanasWithDistrictSlug, getAllUnionsWithUpazilaSlug } from '@/lib/bd-locations'

export async function GET() {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://halalzi.com'

  const locations = new Map<string, string>([['/delivery', '0.9']])
  for (const district of districts) {
    locations.set(`/delivery/${district.slug}`, '0.8')
  }
  for (const thana of getAllThanasWithDistrictSlug()) {
    locations.set(`/delivery/${thana.districtSlug}/${thana.slug}`, '0.7')
  }
  for (const union of getAllUnionsWithUpazilaSlug()) {
    locations.set(`/delivery/${union.districtSlug}/${union.upazilaSlug}/${union.slug}`, '0.6')
  }
  const entries = Array.from(locations, ([path, priority]) => `  <url>
    <loc>${baseUrl}${path}</loc>
    <changefreq>weekly</changefreq>
    <priority>${priority}</priority>
  </url>`).join('\n')

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>`

  return new NextResponse(sitemap, {
    headers: {
      'Content-Type': 'application/xml',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  })
}
