import { getAllThanasWithDistrictSlug, getUnionsByUpazilaSlug } from '@/lib/bd-locations'
import { notFound } from 'next/navigation'
import { deliveryLocation, localizedAreaName } from '@/lib/delivery-location'
import { DeliveryStorefront, AreaLinks, deliveryMetadata } from '@/components/delivery/DeliveryStorefront'

export const revalidate = 120
// Keep location pages on demand instead of building thousands of pages per release.
export async function generateStaticParams() { return [] }

type Params = { district: string; thana: string }
type Props = { params: Promise<Params> }

function resolveLocation({ district, thana }: Params) {
  const area = getAllThanasWithDistrictSlug().find(t => t.slug === thana && t.districtSlug === district)
  return area ? deliveryLocation(district, area) : null
}

export async function generateMetadata({ params }: Props) {
  return deliveryMetadata(resolveLocation(await params))
}

export default async function ThanaDeliveryPage({ params }: Props) {
  const { district, thana } = await params
  const location = resolveLocation({ district, thana })
  if (!location) notFound()
  const unions = getUnionsByUpazilaSlug(district, thana) ?? []
  return (
    <DeliveryStorefront location={location}>
      <AreaLinks title={location.crumbs[2].name + ' • ইউনিয়ন ও এলাকা'} links={unions.map(u => ({
        path: `${location.path}/${u.slug}`, name: localizedAreaName('union', u),
      }))} />
    </DeliveryStorefront>
  )
}
