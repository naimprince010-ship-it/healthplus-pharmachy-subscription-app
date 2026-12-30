import { ArrowLeft, CalendarDays, Infinity, Tag, Truck } from 'lucide-react'
import Link from 'next/link'

import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { isMembershipPaymentStorageReady } from '@/lib/membership-payment-storage'
import { DELIVERY_MEMBERSHIP, getMembershipBkashNumber } from '@/lib/delivery-membership'
import { MembershipPaymentForm } from './MembershipPaymentForm'

const { price: monthlyPrice, durationDays } = DELIVERY_MEMBERSHIP
const digits = new Intl.NumberFormat('bn-BD')

export default async function MembershipPage() {
  const configuredNumber = getMembershipBkashNumber()
  const session = await auth()
  const userId = session?.user?.id
  const storageReady = (configuredNumber || userId) ? await isMembershipPaymentStorageReady() : false
  const number = storageReady ? configuredNumber : null
  const status = userId && storageReady ? await prisma.membershipPayment.findFirst({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    select: { verifiedAt: true, rejectedAt: true },
  }) : null
  const active = userId ? await prisma.userMembership.findFirst({
    where: {
      userId, isActive: true, startDate: { lte: new Date() }, endDate: { gt: new Date() },
      plan: { name: DELIVERY_MEMBERSHIP.name },
    },
    orderBy: { endDate: 'desc' },
    select: { endDate: true },
  }) : null
  return (
    <section className="bg-[#f7f7f2] px-4 pb-24 pt-4 text-[#173d39] sm:px-8 lg:pb-16 lg:pt-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/dashboard" className="mb-3 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-[#11544e] hover:bg-white">
          <ArrowLeft aria-hidden="true" className="size-4" />
          আমার অ্যাকাউন্ট
        </Link>

        <article className="overflow-hidden rounded-3xl border border-[#dce3d9] bg-white lg:grid lg:grid-cols-[1.1fr_1fr]">
          <header className="relative isolate overflow-hidden bg-[#093f3a] px-6 py-8 text-[#f8f5eb] sm:px-10 sm:py-10 lg:px-12 lg:py-14">
            <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-28 -z-10 size-80 rounded-full border border-[#dec797]/25" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-56 -right-28 -z-10 size-[28rem] rounded-full border border-[#dec797]/25 bg-[#14534a]" />
            <p className="mb-4 text-sm font-semibold text-[#ecd5a5]">Halalzi মেম্বারশিপ</p>
            <h1 className="max-w-md text-balance text-3xl font-bold leading-tight sm:text-4xl lg:text-5xl">
              সারা মাস ফ্রি হোম ডেলিভারি
            </h1>
            <p className="mt-3 max-w-sm text-base text-[#d0e3da]">
              একবার ফি দিয়ে যোগ্য অর্ডারে যতবার খুশি।
            </p>
            <Truck aria-hidden="true" className="mt-6 size-9 text-[#ecd5a5] sm:size-11" strokeWidth={1.4} />
          </header>

          <div className="px-6 py-7 sm:px-10 sm:py-10 lg:px-12 lg:py-14">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-4xl font-bold tabular-nums sm:text-5xl">৳{digits.format(monthlyPrice)}</span>
              <span className="text-base font-medium text-[#526561]">/ {digits.format(durationDays)} দিন</span>
            </div>

            <ul className="my-5 divide-y divide-[#e3e9e1] text-sm sm:text-base">
              <li className="flex items-start gap-3 py-3">
                <CalendarDays aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[#11544e]" />
                <span>{digits.format(durationDays)} দিনের মেম্বারশিপ</span>
              </li>
              <li className="flex items-start gap-3 py-3">
                <Infinity aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[#11544e]" />
                <span>যোগ্য অর্ডারে ফ্রি ডেলিভারির সংখ্যা সীমাহীন</span>
              </li>
              <li className="flex items-start gap-3 py-3">
                <Tag aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[#11544e]" />
                <span>ছাড়যুক্ত পণ্য থাকা অর্ডারে মেম্বারশিপের ফ্রি ডেলিভারি প্রযোজ্য নয়</span>
              </li>
            </ul>

            {active && (
              <p className="mb-3 rounded-xl bg-[#eef6f2] p-3 text-sm font-semibold">
                মেম্বারশিপ চালু আছে। মেয়াদ {active.endDate.toLocaleDateString('bn-BD', { timeZone: 'Asia/Dhaka' })} পর্যন্ত।
              </p>
            )}
            {status?.rejectedAt && <p className="mb-3 text-sm text-red-700">শেষ পেমেন্ট যাচাই হয়নি। bKash লেনদেনের তথ্য মিলিয়ে দেখুন।</p>}
            {status && !status.verifiedAt && !status.rejectedAt ? (
              <p className="rounded-xl bg-[#faf7ef] p-4 text-sm">আপনার পেমেন্ট যাচাইয়ের অপেক্ষায় আছে।</p>
            ) : !number ? (
              <p className="rounded-xl bg-[#faf7ef] p-4 text-sm">মেম্বারশিপ কেনা সাময়িকভাবে বন্ধ আছে।</p>
            ) : userId ? (
              <MembershipPaymentForm number={number} price={monthlyPrice} />
            ) : (
              <Link href="/auth/signin?callbackUrl=%2Fmembership" className="flex min-h-11 items-center justify-center rounded-xl bg-[#11544e] px-4 font-semibold text-white">
                মেম্বারশিপ নিতে লগইন করুন
              </Link>
            )}
          </div>
        </article>
      </div>
    </section>
  )
}
