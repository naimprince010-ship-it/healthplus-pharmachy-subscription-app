import { notFound, redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { isMembershipPaymentStorageReady } from '@/lib/membership-payment-storage'
import { reviewMembershipPayment } from '@/lib/review-membership-payment'

export const dynamic = 'force-dynamic'

async function reviewPayment(form: FormData) {
  'use server'

  const session = await auth()
  if (!session?.user?.id || session.user.role !== 'ADMIN') notFound()
  const reviewer = session.user.id
  const id = form.get('id')
  const decision = form.get('decision')
  if (typeof id !== 'string' || (decision !== 'verify' && decision !== 'reject')) notFound()
  if (decision === 'verify' && form.get('confirmed') !== 'on') {
    redirect('/admin/memberships/payments?result=confirm')
  }

  let processed = false
  try {
    processed = await reviewMembershipPayment(id, reviewer, decision)
  } catch (error) {
    console.error('Membership payment review failed', error)
    redirect('/admin/memberships/payments?result=retry')
  }
  revalidatePath('/membership')
  redirect('/admin/memberships/payments?result=' + (processed ? 'saved' : 'changed'))
}

export default async function MembershipPaymentsPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const session = await auth()
  if (!session?.user?.id || session.user.role !== 'ADMIN') notFound()
  if (!(await isMembershipPaymentStorageReady())) {
    return (
      <div className="space-y-4 p-4 lg:p-8">
        <h1 className="text-2xl font-bold">মেম্বারশিপ পেমেন্ট যাচাই</h1>
        <p role="status">পেমেন্ট যাচাই চালু করতে ডেটাবেস মাইগ্রেশন প্রয়োজন।</p>
      </div>
    )
  }
  const { result } = await searchParams
  const payments = await prisma.membershipPayment.findMany({
    where: { verifiedAt: null, rejectedAt: null },
    orderBy: { createdAt: 'asc' },
    take: 100,
    include: { user: { select: { name: true, phone: true } } },
  })
  const messages: Record<string, string> = {
    confirm: 'অনুমোদনের আগে bKash লেনদেনটি মিলিয়ে নিশ্চিত করুন।',
    changed: 'এই পেমেন্ট ইতিমধ্যে পর্যালোচনা করা হয়েছে।',
    saved: 'পর্যালোচনার ফল সংরক্ষণ হয়েছে।',
    retry: 'পরিবর্তন সংরক্ষণ করা যায়নি। তালিকা দেখে আবার চেষ্টা করুন।',
  }

  return (
    <div className="space-y-4 p-4 lg:p-8">
      <h1 className="text-2xl font-bold">মেম্বারশিপ পেমেন্ট যাচাই</h1>
      {result && messages[result] && <p role="status">{messages[result]}</p>}
      {payments.length === 0 && <p>যাচাইয়ের অপেক্ষায় কোনো পেমেন্ট নেই।</p>}
      {payments.map((payment) => (
        <form key={payment.id} action={reviewPayment} className="space-y-3 rounded-xl border bg-white p-4">
          <input type="hidden" name="id" value={payment.id} />
          <p className="font-semibold">{payment.user.name} · {payment.user.phone}</p>
          <p>৳{payment.amount} · {payment.durationDays} দিন · <code>{payment.transactionId}</code></p>
          <p className="text-sm">{payment.createdAt.toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka' })}</p>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="confirmed" /> bKash-এর প্রাপকের রেকর্ডে ট্রানজ্যাকশন আইডি ও টাকা মিলেছে
          </label>
          <div className="flex gap-3">
            <button name="decision" value="verify" className="min-h-11 rounded-lg bg-teal-700 px-4 font-semibold text-white">অনুমোদন করুন</button>
            <button name="decision" value="reject" className="min-h-11 rounded-lg border px-4 font-semibold text-red-700">প্রত্যাখ্যান করুন</button>
          </div>
        </form>
      ))}
    </div>
  )
}
