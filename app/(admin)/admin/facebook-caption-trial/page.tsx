import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { getCaptionReport, getShortLinkReport } from '@/lib/facebook-caption-report'
import { captionPatternLabels, captionPatterns } from '@/lib/facebook-caption-trial'

export const dynamic = 'force-dynamic'
const number = new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 1 })
const show = (value: number | null) => value === null ? '—' : number.format(value)

export default async function FacebookCaptionTrialPage() {
  if ((await auth())?.user?.role !== 'ADMIN') redirect('/admin')
  const pageId = process.env.FACEBOOK_PAGE_ID
  if (!pageId) return <p>Facebook পেজ কনফিগার করা হয়নি।</p>
  const [posts, shortLinks] = await Promise.all([getCaptionReport(pageId), getShortLinkReport(pageId)])
  const slots = new Map(posts.map(post => [post.slot, post]))
  const comparable = posts.filter(post => {
    const day = post.slot.slice(0, 10)
    const a = slots.get(day + ':am')
    const b = slots.get(day + ':pm')
    return a && b && a.clicks !== null && b.clicks !== null && a.viewers !== null && b.viewers !== null
  })
  return <section className="space-y-4 rounded-lg border bg-white p-5">
    <h1 className="text-xl font-semibold">Facebook ক্যাপশনের ফলাফল</h1>
    <h2 className="text-lg font-semibold">Facebook শর্ট লিংকের ফলাফল</h2>
    <p className="text-sm">সাম্প্রতিক ৫০টি অটো-পোস্টের মধ্যে শর্ট লিংক থাকা পোস্টগুলো দেখানো হচ্ছে। একই ব্যক্তির একাধিক ক্লিক গণনা হতে পারে। অর্ডার গণনায় ট্র্যাকিংয়ে সম্মতি দিয়ে একই ট্যাবে করা অর্ডার ধরা হয়।</p>
    {shortLinks.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm">
      <thead><tr><th>তারিখ ও স্লট</th><th>পণ্য</th><th>শর্ট লিংক</th><th>ক্লিক</th><th>অর্ডার</th></tr></thead>
      <tbody>{shortLinks.map(link => <tr key={link.code} className="border-t">
        <td>{link.slot}</td><td>{link.slug}</td><td>/go/{link.code}</td><td>{show(link.clicks)}</td><td>{show(link.orders)}</td>
      </tr>)}</tbody>
    </table></div> : <p>শর্ট লিংকসহ পোস্ট প্রকাশ হলে ফলাফল এখানে দেখা যাবে।</p>}
    <p>১১–২৪ ডিসেম্বর ২০২৬, বাংলাদেশ সময়। একই দিনে একই ক্যাটাগরির দুই পণ্যের দামের পার্থক্য সকালের দামের সর্বোচ্চ ২০%।</p>
    {!posts.length ? <p>পরীক্ষার প্রথম পোস্ট প্রকাশ হলে ফল এখানে দেখা যাবে।</p> : <>
      <p>ক্লিকের তুলনায় দুই পোস্টের তথ্য পাওয়া গেছে এমন দিন ধরা হয়েছে। তুলনাযোগ্য দিন {show(comparable.length / 2)}টি।</p>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr><th>ক্যাপশন</th><th>লিংক ক্লিক</th><th>প্রতি ১,০০০ দর্শকে ক্লিক</th><th>ট্র্যাক করা অর্ডার (জোড়া পোস্ট)</th></tr></thead>
        <tbody>{captionPatterns.map(pattern => {
          const group = comparable.filter(p => p.pattern === pattern)
          const clicks = group.reduce((sum, p) => sum + p.clicks!, 0)
          const viewers = group.reduce((sum, p) => sum + p.viewers!, 0)
          const paired = posts.filter(p => p.pattern === pattern && slots.has(p.slot.slice(0, 10) + ':pm') && slots.has(p.slot.slice(0, 10) + ':am'))
          return <tr key={pattern} className="border-t"><th>{captionPatternLabels[pattern]}</th><td>{show(group.length ? clicks : null)}</td><td>{show(viewers ? clicks * 1000 / viewers : null)}</td><td>{show(paired.length ? paired.reduce((sum, p) => sum + p.orders, 0) : null)}</td></tr>
        })}</tbody>
      </table></div>
      <p className="text-sm">দর্শক ও লিংক ক্লিক প্রতিটি পোস্টের প্রকাশের পর থেকে Meta-র হিসাব। ড্যাশ মানে তথ্য পাওয়া যায়নি। অর্ডারে ট্র্যাকিংয়ে সম্মতি দিয়ে একই ট্যাবে করা অর্ডার ধরা হয়েছে।</p>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr><th>তারিখ ও স্লট</th><th>পণ্য</th><th>দাম</th><th>ক্যাপশন</th><th>দর্শক</th><th>লিংক ক্লিক</th><th>অর্ডার</th></tr></thead>
        <tbody>{posts.map(p => <tr key={p.slot} className="border-t"><td>{p.slot}</td>
          <td>{p.postId && /^\d+(?:_\d+)?$/.test(p.postId) ? <a className="underline" href={'https://www.facebook.com/' + p.postId}>{p.slug}</a> : p.slug}</td>
          <td>৳{show(p.price)}</td><td>{captionPatternLabels[p.pattern]}</td><td>{show(p.viewers)}</td><td>{show(p.clicks)}</td><td>{show(p.orders)}</td>
        </tr>)}</tbody>
      </table></div>
    </>}
  </section>
}
