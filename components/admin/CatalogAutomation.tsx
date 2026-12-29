'use client'

import { useEffect, useState } from 'react'
import type { automationStatus } from '@/lib/catalog-automation'

type Status = Awaited<ReturnType<typeof automationStatus>>
const endpoint = '/api/admin/products/content/automation'
const outcomes: Record<string, string> = {
  autoPublished: 'সরাসরি প্রকাশ হয়েছে', skipped: 'যাচাইয়ে না মেলায় প্রকাশ করা হয়নি', unchanged: 'নতুন তথ্য যোগ করার প্রয়োজন নেই',
  waiting: 'পরের নির্ধারিত সময়ে শুরু হবে', idle: 'এখন কাজের জন্য নতুন পণ্য পাওয়া যায়নি', working: 'খসড়া তৈরি হচ্ছে',
  paused: 'বন্ধ করা হয়েছে', review: 'খসড়া প্রস্তুত', changed: 'পণ্যের তথ্য বদলেছে',
  config: 'AI সেবার অনুমতি ও মডেল যাচাই করুন', quota: 'AI সেবার কোটা শেষ',
  invalid: 'AI অসম্পূর্ণ লেখা দিয়েছে', temporary: 'AI অনুরোধ ব্যর্থ হয়েছে',
}
const button = 'rounded-lg border border-teal-700 bg-white px-3 py-2 text-sm font-medium text-teal-900 disabled:opacity-50'

export default function CatalogAutomation({ onReview, busy }: { onReview: () => void; busy: boolean }) {
  const [status, setStatus] = useState<Status>()
  const [limit, setLimit] = useState('')
  const [pending, setPending] = useState(true)
  const [error, setError] = useState('')

  async function request(update?: { enabled: boolean; dailyLimit: number; autoPublish?: boolean }) {
    setPending(true)
    setError('')
    try {
      const response = await fetch(endpoint, update ? { method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(update) } : { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'সেটিং পাওয়া যায়নি।')
      setStatus(data)
      setLimit(String(data.dailyLimit))
    } catch {
      setError('অটোমেশনের অবস্থা নিশ্চিত করা যায়নি। আবার যাচাই করুন।')
    } finally { setPending(false) }
  }

  useEffect(() => { void request() }, [])
  const valid = Number.isInteger(Number(limit)) && Number(limit) >= 1 && Number(limit) <= 288
  function enable() {
    if (!confirm('প্রতিদিন সর্বোচ্চ ' + limit + 'টি AI অনুরোধ যাবে। এর জন্য OpenAI বিল হবে। ' +
      (status?.autoPublish ? 'যাচাই শেষে সরাসরি প্রকাশ হবে। ' : '') + 'চালু করবেন?')) return
    void request({ enabled: true, dailyLimit: Number(limit) })
  }

  function switchMode() {
    if (!status) return
    if (!confirm(status.autoPublish ? 'এখন থেকে নতুন লেখা খসড়া হিসেবে রাখবেন?' :
      'প্রতিদিন সর্বোচ্চ ' + status.dailyLimit + 'টি AI অনুরোধের মধ্যে যাচাই করা লেখা ও বিকল্প নাম সরাসরি লাইভ হবে। পুরোনো লেখা ও খসড়া থাকবে। সরাসরি প্রকাশ বেছে নেবেন?')) return
    void request({ enabled: status.enabled, dailyLimit: status.dailyLimit, autoPublish: !status.autoPublish })
  }

  return <section aria-label="পণ্যের অটোমেশন" className="space-y-3 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-slate-900">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold">{status?.autoPublish ? 'সরাসরি প্রকাশ' : 'স্বয়ংক্রিয় খসড়া'} {status && !error && (status.enabled ? '· চালু' : '· বন্ধ')}</h2>
      <button className={button} disabled={pending} onClick={() => request()}>{pending ? 'দেখছি…' : 'অবস্থা দেখুন'}</button>
    </div>
    {error && <p role="alert" className="text-red-800">{error}</p>}
    {status && !error && <>
      <p>{status.autoPublish ? 'প্রকাশিত সাধারণ পণ্যে যাচাই করা বাংলা বিবরণ, বৈশিষ্ট্য, স্পেসিফিকেশন ও SEO শুধু খালি ঘরে যোগ হবে। আগের সার্চ নাম ও খসড়া থাকবে। ওষুধ ও যাচাইয়ে বাদ পড়া লেখা প্রকাশ হবে না।'
        : 'পেজ বন্ধ থাকলেও সার্ভার পণ্য বেছে বাংলা বিবরণ, বৈশিষ্ট্য, স্পেসিফিকেশন, SEO ও বিকল্প সার্চ নাম তৈরি করবে। আপনি প্রকাশ না করা পর্যন্ত খসড়া থাকবে।'}</p>
      <p role="status">আজ {status.used}/{status.dailyLimit}টি অনুরোধ · পর্যালোচনায় {status.review}টি · প্রকাশিত {status.published}টি · যাচাইয়ে বাদ {status.skipped}টি · ব্যর্থ {status.failed}টি</p>
      {status.lastRun > 0 && <p>সর্বশেষ কাজ {new Date(status.lastRun).toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka' })} · {outcomes[status.result]}
        {status.enabled && status.used >= status.dailyLimit && ' · আজকের সীমা শেষ'}</p>}
      <fieldset disabled={pending || busy} className="flex flex-wrap items-center gap-3">
        <label>দৈনিক অনুরোধের সীমা <input type="number" min="1" max="288" step="1" className="w-20 rounded-lg border border-slate-400 bg-white px-2 py-2" value={limit} onChange={e => setLimit(e.target.value)} /></label>
        {status.enabled && <button className={button} onClick={() => request({ enabled: false, dailyLimit: status.dailyLimit })}>বন্ধ করুন</button>}
        <button className="rounded-lg bg-teal-800 px-4 py-2 font-medium text-white disabled:opacity-50"
          disabled={!valid || !status.ready || (status.enabled && Number(limit) === status.dailyLimit)}
          onClick={enable}>{status.enabled ? 'সীমা বদলান' : 'চালু করুন'}</button>
        <button className={button} onClick={switchMode}>{status.autoPublish ? 'খসড়া মোডে ফিরুন' : 'সরাসরি প্রকাশ বেছে নিন'}</button>
        <button className={button} onClick={onReview}>অটো খসড়া দেখুন ({status.review})</button>
      </fieldset>
      <p>বাংলাদেশ সময়ে প্রতি ৫ মিনিটে সর্বোচ্চ ১টি, দিনে ১–২৮৮টি অনুরোধ। ব্যর্থ চেষ্টাও গণনা হবে। OpenAI ব্যবহারের খরচ প্রযোজ্য।</p>
      {!status.ready && <p className="text-amber-900">চালু করতে সার্ভারে OpenAI ও শিডিউলারের সেটিং প্রয়োজন।</p>}
      {status.direct > 0 && <PublicationHistory disabled={pending || busy} refresh={() => request()} count={status.direct} />}
    </>}
  </section>
}

type Item = { id: string; name: string; slug: string; token: string; created: string; added: number }
function PublicationHistory({ refresh, count, disabled }: { refresh: () => Promise<void>; count: number; disabled: boolean }) {
  const [list, setList] = useState<{ items: Item[]; more: boolean; page: number }>()
  const [working, setWorking] = useState(false)
  const [notice, setNotice] = useState('')
  async function load(page: number, undo?: Item) {
    if (undo && !confirm(undo.name + ' পণ্যে অটো প্রকাশে যোগ করা লেখা ও সার্চ নাম সরিয়ে আগের অবস্থায় ফিরবেন?')) return
    setWorking(true)
    setNotice('')
    try {
      if (undo) {
        const response = await fetch(endpoint + '/publications', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: undo.id, token: undo.token }) })
        if (!response.ok) throw new Error((await response.json()).error)
        setNotice('আগের তথ্য ফিরিয়ে আনা হয়েছে।')
        await refresh()
      }
      const response = await fetch(endpoint + '/publications?page=' + page, { cache: 'no-store' })
      if (!response.ok) throw new Error('তালিকা লোড হয়নি।')
      setList({ ...await response.json(), page })
    } catch (error) { setNotice(error instanceof Error ? error.message : 'আবার চেষ্টা করুন।') }
    finally { setWorking(false) }
  }
  return <fieldset disabled={working || disabled} className="space-y-2">
    <button className={button} onClick={() => load(1)}>সরাসরি প্রকাশের তালিকা ({count})</button>
    {notice && <p role="status">{notice}</p>}
    {list?.items.map(item => <div key={item.token} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-3">
      <div><a href={'/products/' + item.slug} target="_blank" rel="noopener noreferrer" className="font-semibold text-teal-900 underline">{item.name}</a>
        <p>{new Date(item.created).toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka' })} · নতুন নাম {item.added}টি</p></div>
      <button className={button} onClick={() => load(1, item)}>আগের অবস্থায় ফিরুন</button>
    </div>)}
    {list && list.page > 1 && <button className={button} onClick={() => load(list.page - 1)}>আগের পৃষ্ঠা</button>}
    {list?.more && <button className={button} onClick={() => load(list.page + 1)}>পরের পৃষ্ঠা</button>}
  </fieldset>
}
