import { getUnionsByUpazilaSlug } from '@/lib/bd-locations'
import { notFound } from 'next/navigation'
import { deliveryLocation } from '@/lib/delivery-location'
import { DeliveryStorefront, deliveryMetadata } from '@/components/delivery/DeliveryStorefront'

export const revalidate = 120
// Keep location pages on demand instead of building thousands of pages per release.
export async function generateStaticParams() { return [] }

type Params = { district: string; thana: string; union: string }
type Props = { params: Promise<Params> }

function resolveLocation({ district, thana, union }: Params) {
  const area = getUnionsByUpazilaSlug(district, thana)?.find(u => u.slug === union)
  if (!area) return null
  return deliveryLocation(district, { id: area.upazilaId, name: area.upazilaName, slug: thana }, area)
}

export async function generateMetadata({ params }: Props) {
  return deliveryMetadata(resolveLocation(await params))
}

export default async function UnionDeliveryPage({ params }: Props) {
  const location = resolveLocation(await params)
  if (!location) notFound()
  return <DeliveryStorefront location={location} />
}
