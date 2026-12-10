import { prisma } from '@/lib/prisma'
import { facebookAlertPrefix } from '@/lib/facebook-post-alerts'
import { facebookOrderPrefix } from '@/lib/facebook-attribution'
import { receiptPrefix } from '@/lib/facebook-history'
import { receiptSchema } from '@/lib/facebook-rotation'

export async function FacebookPostReport() {
  const since = new Date()
  since.setUTCDate(since.getUTCDate() - 14)
  const pageId = process.env.FACEBOOK_PAGE_ID
  const receipts = pageId ? receiptPrefix(pageId) : undefined
  try {
    const rows = await prisma.setting.findMany({
      where: {
        updatedAt: { gte: since },
        OR: [facebookOrderPrefix, facebookAlertPrefix, ...(receipts ? [receipts] : [])].map((prefix) => ({
          key: { startsWith: prefix },
        })),
      },
      select: { key: true, value: true },
      orderBy: { updatedAt: 'desc' },
    })
    const published = new Set<string>()
    const storyWarnings: string[] = []
    const ordersById = new Map<string, string>()
    for (const row of rows) {
      if (receipts && row.key.startsWith(receipts)) {
        const receipt = receiptSchema.safeParse(row.value)
        if (receipt.success && receipt.data.status === 'published') {
          published.add(receipt.data.slot)
          const { story, slot, time } = receipt.data
          if (story?.status === 'failed') storyWarnings.push(slot + ' — স্টোরি প্রকাশ ব্যর্থ হয়েছে।')
          else if (story && story.status !== 'published' && story.status !== 'skipped' && Date.now() - Date.parse(time) > 5 * 60_000)
            storyWarnings.push(slot + ' — স্টোরি প্রকাশ নিশ্চিত হয়নি। Meta Business Suite-এ যাচাই করুন।')
        }
      }
      if (row.key.startsWith(facebookOrderPrefix) && typeof row.value === 'string')
        ordersById.set(row.key.slice(facebookOrderPrefix.length), row.value)
    }
    const alerts = rows.filter(
      (row) =>
        row.key.startsWith(facebookAlertPrefix) && !published.has(row.key.slice(facebookAlertPrefix.length))
    )
    const orders = ordersById.size
      ? await prisma.order.findMany({
          where: { id: { in: Array.from(ordersById.keys()) }, createdAt: { gte: since } },
          select: { id: true, status: true },
        })
      : []
    return (
      <section className="mb-6 rounded-lg border bg-white p-5" aria-label="ফেসবুক পোস্টের ফলাফল">
        <h2 className="text-lg font-semibold">ফেসবুক পোস্টের ফলাফল</h2>
        <a className="text-sm text-teal-700 underline" href="/admin/facebook-caption-trial">১৪ দিনের ক্যাপশন পরীক্ষার রিপোর্ট</a>
        {storyWarnings.map((message) => <p key={message} role="alert" className="mt-2 text-red-800">{message}</p>)}
        {alerts.map((row) => (
          <p role="alert" className="mt-2 text-red-800" key={row.key}>
            {row.key.slice(facebookAlertPrefix.length)} —{' '}
            {row.value === 'configuration'
              ? 'অটো-পোস্টের পেজ বা টোকেন সেটিংস যাচাই করুন।'
              : 'পোস্ট প্রকাশ নিশ্চিত হয়নি। আবার পাঠানোর আগে ফেসবুক পেজ ও সার্ভার লগ দেখুন।'}
          </p>
        ))}
        <p className="my-2 text-sm text-slate-600">
          গত ১৪ দিনে ট্র্যাকিংয়ে সম্মতি দিয়ে পোস্টের লিংক থেকে একই ট্যাবে করা অর্ডার
        </p>
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              <th>পোস্টের সময়</th>
              <th>অর্ডার</th>
              <th>ডেলিভারি সম্পন্ন</th>
              <th>বাতিল</th>
            </tr>
          </thead>
          <tbody>
            {(['am', 'pm'] as const).map((slot) => {
              const group = orders.filter((o) => ordersById.get(o.id)?.endsWith(':' + slot))
              return (
                <tr key={slot} className="border-t">
                  <th className="py-2">{slot === 'am' ? 'সকাল' : 'রাত'}</th>
                  <td>{group.length}</td>
                  <td>{group.filter((o) => o.status === 'DELIVERED').length}</td>
                  <td>{group.filter((o) => o.status === 'CANCELLED').length}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>
    )
  } catch {
    return (
      <p className="mb-4" role="status">
        ফেসবুক পোস্টের রিপোর্ট এখন লোড করা যাচ্ছে না।
      </p>
    )
  }
}
