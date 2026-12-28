import { notFound } from 'next/navigation'
import Link from 'next/link'
import { Metadata } from 'next'
import { MapPin, Truck, ShieldCheck, Clock } from 'lucide-react'
import { MAIN_CONTAINER } from '@/lib/layout'
import { serializeJsonLd } from '@/lib/serialize-json-ld'
import { getDistrictBySlug } from '@/lib/districts'
import { getAllThanasWithDistrictSlug, getAllUnionsWithUpazilaSlug } from '@/lib/bd-locations'

const dhakaAddressExamples = [
  { name: 'বারিধারা (Baridhara)', details: 'পার্ক রোড, ইউএন রোড, এম্বাসি রোড, সোহরাওয়ার্দী অ্যাভিনিউ, কে ব্লকের ৮–১৪ নম্বর রোড ও জে ব্লকের ২০ নম্বর রোড।' },
  { name: 'বসুন্ধরা আবাসিক এলাকা (Bashundhara R/A)', details: 'ঠিকানায় ব্লক ও রোড নম্বর দিন। নর্থ সাউথ ইউনিভার্সিটির আশপাশের ঠিকানার জন্য ব্লক বি একটি পরিচিত ল্যান্ডমার্ক।' },
  { name: 'নিকেতন (Niketan)', details: 'ঠিকানায় নিকেতন, ব্লক, রোড ও বাড়ি নম্বর দিন। প্রবেশের জন্য নিকটতম গেট বা ল্যান্ডমার্কও লিখতে পারেন।' },
]

export const revalidate = 86400 // Revalidate once a day

interface DistrictPageProps {
  params: Promise<{
    district: string
  }>
}

export async function generateStaticParams() {
  // Return empty array to use On-Demand ISR.
  // This prevents generating all district pages during the Vercel build.
  // Pages will be generated and cached on the first user request.
  return []
}

export async function generateMetadata({ params }: DistrictPageProps): Promise<Metadata> {
  const { district: slug } = await params
  const district = getDistrictBySlug(slug)

  if (!district) {
    return {}
  }

  const isDhaka = district.slug === 'dhaka'
  const title = isDhaka
    ? 'পুরো ঢাকায় কসমেটিকস ও স্কিনকেয়ার ডেলিভারি | Halalzi'
    : `Top E-commerce & Online Shopping in ${district.name} | Halalzi`
  const description = isDhaka
    ? 'ঢাকার সব এলাকায় Halalzi থেকে কসমেটিকস ও স্কিনকেয়ার অর্ডার করুন। গুলশান, বনানী, বারিধারা, বসুন্ধরা, নিকেতনসহ ঢাকার ডেলিভারি এলাকা ও ঠিকানা দেওয়ার নিয়ম দেখুন।'
    : `Looking for the best online shopping experience in ${district.name}? Halalzi offers fast home delivery for authentic medicines, cosmetics, groceries, and baby care products in ${district.name}, Bangladesh.`

  return {
    title,
    description,
    keywords: `online shopping ${district.name}, ecommerce ${district.name}, medicine delivery ${district.name}, cosmetics shop ${district.name}, online pharmacy ${district.name}, grocery delivery ${district.name}, অনলাইনে কেনাকাটা ${district.name}, ঔষধ ডেলিভারি ${district.name}, কসমেটিকস ${district.name}`,
    alternates: {
      canonical: `/delivery/${district.slug}`,
    },
    openGraph: {
      title,
      description,
      type: 'website',
      url: `https://halalzi.com/delivery/${district.slug}`,
    },
  }
}

export default async function DistrictDeliveryPage({ params }: DistrictPageProps) {
  const { district: slug } = await params
  const district = getDistrictBySlug(slug)

  if (!district) {
    notFound()
  }

  // Generate structured data for local business/service area
  const isDhaka = district.slug === 'dhaka'
  const dhakaAreas = new Map<string, string>()
  if (isDhaka) {
    for (const thana of getAllThanasWithDistrictSlug()) {
      if (thana.districtSlug === slug) dhakaAreas.set(`/delivery/dhaka/${thana.slug}`, thana.name)
    }
    for (const area of getAllUnionsWithUpazilaSlug()) {
      if (area.districtSlug === slug) {
        dhakaAreas.set(`/delivery/dhaka/${area.upazilaSlug}/${area.slug}`, `${area.name}, ${area.upazilaName}`)
      }
    }
  }
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: `Halalzi Home Delivery in ${district.name}`,
    provider: {
      '@type': 'Organization',
      name: 'Halalzi',
      url: 'https://halalzi.com',
    },
    areaServed: {
      '@type': 'City',
      name: district.name,
      addressCountry: 'BD'
    },
    description: `Fast and reliable home delivery of medicines, cosmetics, and groceries in ${district.name}.`
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <div className="bg-gray-50/50">
        {/* Premium Hero Section */}
        <div className="relative overflow-hidden bg-gradient-to-br from-primary via-primary-dark to-[#042f2e] py-20 px-4 sm:px-6 lg:px-8 text-center text-white">
          {/* Animated Background Blob */}
          <div className="absolute -top-24 -left-24 w-96 h-96 bg-primary-light/20 rounded-full mix-blend-multiply filter blur-3xl opacity-70 animate-blob"></div>
          <div className="absolute top-10 -right-10 w-72 h-72 bg-cta/20 rounded-full mix-blend-multiply filter blur-3xl opacity-70 animate-blob animation-delay-2000"></div>
          
          <div className="relative max-w-3xl mx-auto z-10">
            <div className="flex justify-center mb-8 animate-fade-in-up">
              <div className="bg-white/10 p-5 rounded-2xl backdrop-blur-md shadow-[0_8px_30px_rgb(0,0,0,0.12)] border border-white/20">
                <MapPin className="h-10 w-10 text-white" />
              </div>
            </div>
            <h1 className="text-4xl md:text-6xl font-black tracking-tight mb-6 animate-fade-in-up animation-delay-200">
              {isDhaka ? 'পুরো ঢাকায় হোম ডেলিভারি' : <>Fast Delivery in <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-200 to-cta-light">{district.name}</span></>}
            </h1>
            <p className="text-lg md:text-xl text-primary-50 max-w-2xl mx-auto mb-10 animate-fade-in-up animation-delay-400 font-medium leading-relaxed opacity-90">
              {isDhaka
                ? 'ঢাকার সব এলাকায় স্কিনকেয়ার, মেকআপ ও কসমেটিকস অর্ডার করুন। চেকআউটে আপনার ঠিকানা অনুযায়ী ডেলিভারি চার্জ দেখুন।'
                : `Your premium online shopping destination in ${district.name}. Get authentic medicines, branded cosmetics, and daily essentials delivered right to your doorstep.`}
            </p>
            <div className="flex justify-center gap-4 flex-wrap animate-fade-in-up animation-delay-600">
              <Link
                href="/products"
                className="group relative bg-white text-primary-dark hover:bg-gray-50 font-bold py-3.5 px-8 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.12)] transition-all duration-300 hover:-translate-y-1 overflow-hidden"
              >
                <span className="relative z-10">Start Shopping</span>
              </Link>
              <Link
                href="/medicines"
                className="group relative bg-gradient-to-r from-cta to-cta-dark text-white font-bold py-3.5 px-8 rounded-xl shadow-[0_8px_30px_rgb(249,115,22,0.3)] transition-all duration-300 hover:-translate-y-1 overflow-hidden border border-cta-light/30"
              >
                <span className="relative z-10">Order Medicines</span>
              </Link>
            </div>
          </div>
        </div>

        <div className={MAIN_CONTAINER}>
          <div className="py-16">
            {isDhaka && (
              <section aria-labelledby="dhaka-delivery-areas" className="mb-16 rounded-2xl border border-gray-100 bg-white p-6 sm:p-8">
                <h2 id="dhaka-delivery-areas" className="mb-3 text-2xl font-bold">ঢাকার ডেলিভারি এলাকা</h2>
                <p className="mb-6">ঢাকার যেকোনো রোড বা গলিতে অর্ডার দিতে চেকআউটে এলাকা, রোড, বাড়ি ও ফ্ল্যাট নম্বর লিখুন। প্রযোজ্য হলে ব্লক, সেক্টর ও নিকটতম ল্যান্ডমার্ক যোগ করুন।</p>
                <dl className="mb-8 grid gap-5 md:grid-cols-3">
                  {dhakaAddressExamples.map(({ name, details }) => (
                    <div key={name}>
                      <dt className="mb-1 font-bold">{name}</dt>
                      <dd>{details}</dd>
                    </div>
                  ))}
                </dl>
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {[...dhakaAreas].map(([href, name]) => (
                    <li key={href}><Link href={href} className="text-primary underline underline-offset-4">{name}</Link></li>
                  ))}
                </ul>
              </section>
            )}
            {/* Features Section */}
            <div className="grid gap-6 md:grid-cols-3 mb-20">
              <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 text-center transition-transform hover:-translate-y-1 duration-300">
                <div className="mx-auto bg-primary/10 w-16 h-16 rounded-2xl flex items-center justify-center mb-6 transform -rotate-3">
                  <Truck className="h-8 w-8 text-primary" />
                </div>
                <h3 className="text-xl font-extrabold text-gray-900 mb-3">Home Delivery</h3>
                <p className="text-gray-500 font-medium leading-relaxed">
                  Reliable shipping across all areas in {district.name}. We ensure your products reach you safely and on time.
                </p>
              </div>
              <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 text-center transition-transform hover:-translate-y-1 duration-300">
                <div className="mx-auto bg-cta/10 w-16 h-16 rounded-2xl flex items-center justify-center mb-6 transform rotate-3">
                  <ShieldCheck className="h-8 w-8 text-cta" />
                </div>
                <h3 className="text-xl font-extrabold text-gray-900 mb-3">100% Authentic</h3>
                <p className="text-gray-500 font-medium leading-relaxed">
                  Every product we deliver to {district.name} is genuine and sourced directly from verified manufacturers.
                </p>
              </div>
              <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 text-center transition-transform hover:-translate-y-1 duration-300">
                <div className="mx-auto bg-primary/10 w-16 h-16 rounded-2xl flex items-center justify-center mb-6 transform -rotate-3">
                  <Clock className="h-8 w-8 text-primary" />
                </div>
                <h3 className="text-xl font-extrabold text-gray-900 mb-3">Fast Service</h3>
                <p className="text-gray-500 font-medium leading-relaxed">
                  Quick processing and dispatch. Need essential medicines in {district.name}? Count on us.
                </p>
              </div>
            </div>

            {/* Popular Categories in this District */}
            <div className="mb-16">
              <h2 className="text-2xl font-black text-gray-900 mb-8 text-center">
                Popular Categories in {district.name}
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Link href="/medicines" className="group relative rounded-2xl overflow-hidden shadow-sm bg-white border border-gray-100 hover:border-primary transition-all duration-300 hover:shadow-md p-6 text-center">
                  <h3 className="font-bold text-lg text-gray-900 group-hover:text-primary">Pharmacy & Medicines</h3>
                  <p className="text-sm text-gray-500 mt-2">Prescription & OTC items</p>
                </Link>
                <Link href="/category/cosmetics" className="group relative rounded-2xl overflow-hidden shadow-sm bg-white border border-gray-100 hover:border-primary transition-all duration-300 hover:shadow-md p-6 text-center">
                  <h3 className="font-bold text-lg text-gray-900 group-hover:text-primary">Premium Cosmetics</h3>
                  <p className="text-sm text-gray-500 mt-2">Skincare & beauty</p>
                </Link>
                <Link href="/category/baby-care" className="group relative rounded-2xl overflow-hidden shadow-sm bg-white border border-gray-100 hover:border-primary transition-all duration-300 hover:shadow-md p-6 text-center">
                  <h3 className="font-bold text-lg text-gray-900 group-hover:text-primary">Baby Care</h3>
                  <p className="text-sm text-gray-500 mt-2">Diapers & baby food</p>
                </Link>
                <Link href="/category/grocery" className="group relative rounded-2xl overflow-hidden shadow-sm bg-white border border-gray-100 hover:border-primary transition-all duration-300 hover:shadow-md p-6 text-center">
                  <h3 className="font-bold text-lg text-gray-900 group-hover:text-primary">Daily Groceries</h3>
                  <p className="text-sm text-gray-500 mt-2">Essentials for your home</p>
                </Link>
              </div>
            </div>

            {/* SEO Text Section */}
            <div className="bg-white rounded-2xl p-8 shadow-sm border border-gray-100">
              <h2 className="text-xl font-bold text-gray-900 mb-4">
                Why Choose Halalzi for Online Shopping in {district.name}?
              </h2>
              <div className="prose max-w-none text-gray-600">
                <p>
                  As one of Bangladesh's leading e-commerce platforms, Halalzi is dedicated to providing the residents of {district.name} with a seamless online shopping experience. Whether you need urgent medicines, everyday groceries, or premium cosmetic brands, our comprehensive catalog has everything you need.
                </p>
                <p className="mt-4">
                  We understand the importance of quality and authenticity. That's why every product dispatched to our customers in {district.name} undergoes strict quality checks. Enjoy the convenience of ordering from home and let our dedicated delivery network handle the rest.
                </p>
              </div>
              <div className="mt-8 text-center">
                <Link href="/delivery" className="inline-flex items-center gap-2 text-primary font-bold hover:text-primary-dark transition-colors">
                  View all delivery locations across Bangladesh
                  <span aria-hidden="true">&rarr;</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
