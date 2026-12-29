import { districts_bn, upazilas_bn, unions_bn, type LocationMap } from 'bangladesh-location-data/bangla'
import { districts_en } from 'bangladesh-location-data'
import { getDistrictBySlug } from './districts'
import { slugify } from './slugify'
import { resolveDeliveryChargeForZone } from './delivery-charge'

function names(map: LocationMap) {
  return new Map(
    Object.values(map)
      .flat()
      .map((row) => [String(row.value), row.title]),
  )
}
const districtNames = names(districts_bn)
const thanaNames = names(upazilas_bn)
const unionNames = names(unions_bn)
const districtRows = Object.values(districts_en).flat()

// The district directory predates the spelling used by the address selector.
const districtSlugs: Record<string, string> = {
  barisal: 'barishal',
  jhalakathi: 'jhalokati',
  coxsbazar: 'coxs-bazar',
  khagrachhari: 'khagrachari',
  chapainawabganj: 'nawabganj',
  sirajganj: 'sirajgonj',
  moulvibazar: 'maulvibazar',
}

type Area = { id: string; name: string; slug: string }

export function deliveryLocation(districtSlug: string, thana?: Area, union?: Area) {
  const district = getDistrictBySlug(districtSlugs[districtSlug] ?? districtSlug)
  if (!district) return null
  const row = districtRows.find((d) => {
    const slug = slugify(d.title)
    return (districtSlugs[slug] ?? slug) === district.slug
  })
  const districtName = row?.title ?? district.name
  const districtBn = districtNames.get(String(row?.value)) ?? district.name
  const thanaBn = thana && (thanaNames.get(thana.id) ?? thana.name)
  const unionBn = union && (unionNames.get(union.id) ?? union.name)
  const label = [unionBn, thanaBn, districtBn].filter(Boolean).join(', ')
  const english = [union?.name, thana?.name, districtName].filter(Boolean).join(', ')
  const path =
    '/delivery/' + (thana ? [districtSlug, thana.slug, union?.slug].filter(Boolean).join('/') : district.slug)
  const crumbs = [
    { name: 'ডেলিভারি', path: '/delivery' },
    { name: districtBn, path: '/delivery/' + district.slug },
    ...(thana && thanaBn ? [{ name: thanaBn, path: '/delivery/' + districtSlug + '/' + thana.slug }] : []),
    ...(union && unionBn ? [{ name: unionBn, path }] : []),
  ]
  return {
    label,
    english,
    path,
    crumbs,
    districtName,
    districtBn,
    thanaName: thana?.name,
    areaSlug: row ? slugify(row.title) : districtSlug,
    title:
      district.slug === 'dhaka' && !thana
        ? 'পুরো ঢাকায় কসমেটিকস ও স্কিনকেয়ার ডেলিভারি | Halalzi'
        : `${label} | কসমেটিকস ও স্কিনকেয়ার হোম ডেলিভারি | Halalzi`,
    description: `${label} (${english}) এলাকায় Halalzi থেকে স্কিনকেয়ার, মেকআপ ও হেয়ার কেয়ার পণ্য অর্ডার করুন। দাম, চলতি অফার ও ডেলিভারির তথ্য দেখুন।`,
  }
}

export type DeliveryLocation = NonNullable<ReturnType<typeof deliveryLocation>>

type Zone = { name: string; deliveryFee: number | null; deliveryCharge: number; deliveryDays: string }

export function deliveryEstimate(location: DeliveryLocation, zones: Zone[]) {
  const match = (name: string) => zones.find((zone) => zone.name.trim().toLowerCase() === name.toLowerCase())
  // Checkout only offers zones containing the selected district name.
  const zone =
    (location.thanaName?.startsWith(location.districtName + ' ') && match(location.thanaName)) ||
    match(location.districtName)
  if (!zone) return null
  const days = zone.deliveryDays
    .trim()
    .replace(/days?$/i, 'দিন')
    .replace(/-/g, '–')
    .replace(/\d/g, (digit) => '০১২৩৪৫৬৭৮৯'[Number(digit)])
  return { fee: resolveDeliveryChargeForZone(zone), days, zone: zone.name }
}

export function localizedAreaName(kind: 'thana' | 'union', area: Area) {
  return (kind === 'thana' ? thanaNames : unionNames).get(area.id) ?? area.name
}
