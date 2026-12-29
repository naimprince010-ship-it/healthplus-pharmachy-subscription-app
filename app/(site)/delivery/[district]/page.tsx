import { getAllThanasWithDistrictSlug, getAllUnionsWithUpazilaSlug } from '@/lib/bd-locations'
import { getDistrictBySlug } from '@/lib/districts'
import { notFound } from 'next/navigation'
import { deliveryLocation, localizedAreaName } from '@/lib/delivery-location'
import { DeliveryStorefront, AreaLinks, deliveryMetadata } from '@/components/delivery/DeliveryStorefront'

export const revalidate = 120
// Keep location pages on demand instead of building thousands of pages per release.
export async function generateStaticParams() { return [] }

const dhakaAddressExamples = [
  { name: 'বারিধারা (Baridhara)', details: 'পার্ক রোড, ইউএন রোড, এম্বাসি রোড, সোহরাওয়ার্দী অ্যাভিনিউ, কে ব্লকের ৮–১৪ নম্বর রোড ও জে ব্লকের ২০ নম্বর রোড।' },
  { name: 'বসুন্ধরা আবাসিক এলাকা (Bashundhara R/A)', details: 'ঠিকানায় ব্লক ও রোড নম্বর দিন। নর্থ সাউথ ইউনিভার্সিটির আশপাশের ঠিকানার জন্য ব্লক বি একটি পরিচিত ল্যান্ডমার্ক।' },
  { name: 'নিকেতন (Niketan)', details: 'ঠিকানায় নিকেতন, ব্লক, রোড ও বাড়ি নম্বর দিন। প্রবেশের জন্য নিকটতম গেট বা ল্যান্ডমার্কও লিখতে পারেন।' },
]

type Props = { params: Promise<{ district: string }> }

export async function generateMetadata({ params }: Props) {
  return deliveryMetadata(deliveryLocation((await params).district))
}

export default async function DistrictDeliveryPage({ params }: Props) {
  const { district } = await params
  if (!getDistrictBySlug(district)) notFound()
  const location = deliveryLocation(district)
  if (!location) notFound()
  const links = getAllThanasWithDistrictSlug().filter(t => t.districtSlug === location.areaSlug)
    .map(t => ({ path: `/delivery/${t.districtSlug}/${t.slug}`, name: localizedAreaName('thana', t) }))
  if (district === 'dhaka') {
    for (const area of getAllUnionsWithUpazilaSlug()) {
      if (area.districtSlug === district) {
        links.push({ path: `/delivery/dhaka/${area.upazilaSlug}/${area.slug}`, name: `${area.name}, ${area.upazilaName}` })
      }
    }
  }
  return (
    <DeliveryStorefront location={location}>
      {district === 'dhaka' && (
        <section aria-labelledby="dhaka-delivery-areas" className="mb-5 rounded-2xl bg-purchase-soft p-5 sm:p-7">
          <h2 id="dhaka-delivery-areas" className="mb-3 text-2xl font-bold">ঢাকার ডেলিভারি এলাকা</h2>
          <p className="mb-6">ঢাকার যেকোনো রোড বা গলিতে অর্ডার দিতে চেকআউটে এলাকা, রোড, বাড়ি ও ফ্ল্যাট নম্বর লিখুন। প্রযোজ্য হলে ব্লক, সেক্টর ও নিকটতম ল্যান্ডমার্ক যোগ করুন।</p>
          <dl className="grid gap-5 md:grid-cols-3">
            {dhakaAddressExamples.map(({ name, details }) => (
              <div key={name}><dt className="mb-1 font-bold">{name}</dt><dd>{details}</dd></div>
            ))}
          </dl>
        </section>
      )}
      <AreaLinks title={location.label + ' জেলার ডেলিভারি এলাকা'} links={links} />
    </DeliveryStorefront>
  )
}
