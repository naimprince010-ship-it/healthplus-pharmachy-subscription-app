'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import CatalogAutomation from '@/components/admin/CatalogAutomation'
import { CatalogRequestError, requestCatalogDraft, shouldPauseDraftBatch } from '@/lib/catalog-draft-request'

type Copy = { description: string; seoTitle: string; seoDescription: string; keyFeatures?: string; specSummary?: string; seoKeywords?: string }
type View = 'detailed' | 'missing' | 'review'
type ReviewAction = 'save' | 'publish' | 'discard'
type Row = {
  id: string; name: string; type: string; category: string; stockQuantity: number
  supplierSku: string | null; sizeLabel: string | null; brandName: string | null
  keyFeatures: string | null; specSummary: string | null; ingredients: string | null
  revision: number | null; sourceNotes: string | null
  description: string | null; seoTitle: string | null; seoDescription: string | null
  existingTitle: string | null; existingMeta: string | null
  draftFeatures: string | null; draftSpecs: string | null; draftKeywords: string | null
  editedCopy?: Copy
  autoHash: string | null; suggestions: string[] | null; savedAliases: string[] | null
  editedAliases?: string; existingDescription: string | null
}
type Category = { name: string; slug: string }
const endpoint = '/api/admin/products/content'
const input = 'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm'
const button = 'rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium disabled:opacity-50'
const primary = 'rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50'

async function submit(method: string, body: object) {
  const response = await fetch(endpoint, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) {
    const message = response.status === 401 || response.status === 403
      ? 'অ্যাডমিন হিসেবে আবার সাইন ইন করুন।' : result?.error || 'অনুরোধ সম্পন্ন হয়নি। আবার চেষ্টা করুন।'
    throw new CatalogRequestError(message, response.status, response.headers.get('Retry-After'))
  }
  return result
}

function draftCopy(row: Row): Copy {
  return row.editedCopy ?? {
    description: row.description || '', seoTitle: row.seoTitle || '', seoDescription: row.seoDescription || '',
    ...(row.draftFeatures != null && { keyFeatures: row.draftFeatures, specSummary: row.draftSpecs || '', seoKeywords: row.draftKeywords || '' }),
  }
}

function submitReview(row: Row, action: ReviewAction) {
  const suggestions = row.editedAliases?.split('\n').map(name => name.trim()).filter(Boolean) ?? row.suggestions ?? []
  return submit('PATCH', { action, id: row.id, revision: row.revision, ...(row.autoHash && { autoHash: row.autoHash }),
    ...(action !== 'discard' && { copy: draftCopy(row), ...(row.autoHash && { suggestions }) }) })
}

function DraftEditor({ row, busy, setCopy, setAliases, review }: {
  setAliases: (value: string) => void
  row: Row; busy: boolean; setCopy: (copy: Copy) => void; review: (action: ReviewAction) => void
}) {
  const copy = draftCopy(row)
  const detailed = copy.keyFeatures !== undefined
  return <fieldset disabled={busy} className="mt-3 space-y-3">
    {row.autoHash && <div className="space-y-2 rounded-lg bg-teal-50 p-3">
      <p className="font-medium text-teal-950">অটো খসড়া · প্রকাশের আগে পণ্যের সাইজ, ভ্যারিয়েন্ট ও সব দাবি যাচাই করুন।</p>
      <details><summary className="cursor-pointer">আগের বিবরণ ও SEO দেখুন</summary>
        <p className="whitespace-pre-line">{[row.existingDescription, row.existingTitle, row.existingMeta].filter(Boolean).join('\n') || 'আগের লেখা নেই।'}</p>
      </details>
      <p>আগের সার্চ নাম ({row.savedAliases?.length ?? 0}/২০) · {row.savedAliases?.join(' · ') || 'নেই'}</p>
      <label className="block">নতুন বিকল্প নাম (প্রতি লাইনে একটি, আগের নামসহ সর্বোচ্চ ২০টি)
        <textarea className={input} rows={4} value={row.editedAliases ?? row.suggestions?.join('\n') ?? ''} onChange={e => setAliases(e.target.value)} />
      </label>
      <p>প্রকাশ করলে নিচের ছয়টি ঘর বদলাবে এবং নতুন নাম যোগ হবে। আগের নামগুলো থাকবে।</p>
    </div>}
    <label className="block">বাংলা বিবরণ<textarea className={input} rows={4} value={copy.description} onChange={e => setCopy({ ...copy, description: e.target.value })} /></label>
    {detailed && <>
      <label className="block">মূল বৈশিষ্ট্য (প্রতি লাইনে একটি)<textarea className={input} rows={3} value={copy.keyFeatures} onChange={e => setCopy({ ...copy, keyFeatures: e.target.value })} /></label>
      <label className="block">স্পেসিফিকেশন<textarea className={input} value={copy.specSummary} onChange={e => setCopy({ ...copy, specSummary: e.target.value })} /></label>
    </>}
    <label className="block">SEO শিরোনাম<input className={input} readOnly={!detailed && !!row.existingTitle?.trim()} value={(!detailed && row.existingTitle?.trim()) || copy.seoTitle} onChange={e => setCopy({ ...copy, seoTitle: e.target.value })} /></label>
    <label className="block">SEO বিবরণ<textarea className={input} readOnly={!detailed && !!row.existingMeta?.trim()} value={(!detailed && row.existingMeta?.trim()) || copy.seoDescription} onChange={e => setCopy({ ...copy, seoDescription: e.target.value })} /></label>
    {detailed && <label className="block">SEO কীওয়ার্ড (কমা দিয়ে আলাদা করুন)<input className={input} value={copy.seoKeywords} onChange={e => setCopy({ ...copy, seoKeywords: e.target.value })} /></label>}
    <div className="flex flex-wrap gap-2">
      <button className={primary} onClick={() => review('publish')}>যাচাই করে প্রকাশ করুন</button>
      <button className={button} onClick={() => review('save')}>খসড়া সেভ করুন</button>
      <button className={button} onClick={() => review('discard')}>খসড়া বাতিল</button>
    </div>
  </fieldset>
}

export default function ProductContentPage() {
  const [view, setView] = useState<View>('detailed')
  const review = view === 'review'
  const detailed = view === 'detailed'
  const [incomplete, setIncomplete] = useState(true)
  const [autoOnly, setAutoOnly] = useState(false)
  const [category, setCategory] = useState('')
  const [stock, setStock] = useState(true)
  const [page, setPage] = useState(1)
  const [categories, setCategories] = useState<Category[]>([])
  const [rows, setRows] = useState<Row[]>([])
  const [total, setTotal] = useState(0)
  const [current, setCurrent] = useState(1)
  const [loadedQuery, setLoadedQuery] = useState('')
  const [loadError, setLoadError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [selected, setSelected] = useState<string[]>([])
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [progress, setProgress] = useState('')
  const [summary, setSummary] = useState('')
  const [publishFailures, setPublishFailures] = useState<string[]>([])
  const [confirming, setConfirming] = useState(false)
  const [singleBusy, setSingleBusy] = useState(false)
  const busy = confirming || singleBusy || !!progress
  const query = new URLSearchParams({ category, stock: stock ? '1' : '0', view, auto: autoOnly ? '1' : '0', incomplete: incomplete ? '1' : '0', page: String(page) }).toString()
  const requestKey = query + '#' + refresh
  const loading = loadedQuery !== requestKey

  useEffect(() => {
    fetch('/api/admin/categories').then(async r => {
      if (!r.ok) throw new Error()
      setCategories((await r.json()).categories)
    }).catch(() => toast.error('ক্যাটাগরি তালিকা লোড হয়নি।'))
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    fetch(endpoint + '?' + query, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error()
      const data = await response.json()
      if (controller.signal.aborted) return
      setLoadError('')
      setRows(previous => {
        const edits = new Map(previous.filter(row => row.editedCopy || row.editedAliases !== undefined).map(row => [row.id, row]))
        return data.rows.map((row: Row) => {
          const edited = edits.get(row.id)
          return edited && edited.revision === row.revision ? { ...row, editedCopy: edited.editedCopy, editedAliases: edited.editedAliases } : row
        })
      })
      setTotal(data.total)
      setCurrent(data.page)
      setSelected(ids => ids.filter(id => data.rows.some((r: Row) => r.id === id)))
    }).catch(() => {
      if (!controller.signal.aborted) setLoadError('তালিকা লোড করা যায়নি।')
    }).finally(() => { if (!controller.signal.aborted) setLoadedQuery(requestKey) })
    return () => controller.abort()
  }, [query, requestKey])

  function changeView(next: View) {
    setAutoOnly(false)
    setView(next)
    setPage(1)
    setSelected([])
    setSummary('')
    setPublishFailures([])
    setErrors({})
  }
  async function reviewOne(row: Row, action: ReviewAction) {
    if (action === 'discard' && !confirm('এই খসড়া মুছে ফেলবেন?')) return
    setSingleBusy(true)
    try {
      const result = await submitReview(row, action)
      if (action === 'save') {
        const saved = draftCopy(row)
        setRows(items => items.map(item => item.id === row.id ? {
          ...item, description: saved.description, seoTitle: saved.seoTitle, seoDescription: saved.seoDescription,
          draftFeatures: saved.keyFeatures ?? null, draftSpecs: saved.specSummary ?? null, draftKeywords: saved.seoKeywords ?? null,
          editedCopy: undefined, editedAliases: undefined, suggestions: result.suggestions ?? item.suggestions, revision: result.revision,
        } : item))
      } else {
        setSelected(ids => ids.filter(id => id !== row.id))
        setRefresh(n => n + 1)
      }
      toast.success(action === 'publish' ? 'পণ্যের বিবরণ আপডেট হয়েছে।' : action === 'save' ? 'খসড়া সেভ হয়েছে।' : 'খসড়া মুছে ফেলা হয়েছে।')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'সেভ করা যায়নি।')
    } finally { setSingleBusy(false) }
  }

  async function processSelected() {
    const batch = rows.filter(row => selected.includes(row.id))
    setConfirming(false)
    setSummary('')
    setPublishFailures([])
    const failed: Record<string, string> = {}
    const failures: string[] = []
    let pending: string[] = []
    let pauseReason = ''
    let ready = 0
    for (const [index, row] of batch.entries()) {
      setProgress((index + 1) + ' / ' + batch.length)
      try {
        if (review) await submitReview(row, 'publish')
        else await requestCatalogDraft(
          () => submit('POST', { id: row.id, notes: notes[row.id], mode: detailed ? 'detailed' : 'simple', revision: row.revision }),
          seconds => setProgress(`${index + 1} / ${batch.length}। অনুরোধসীমার জন্য ${seconds} সেকেন্ড অপেক্ষা করা হচ্ছে`),
        )
        ready++
      } catch (error) {
        const message = error instanceof TypeError ? 'সার্ভারের সঙ্গে সংযোগ বিচ্ছিন্ন হয়েছে।' :
          error instanceof Error ? error.message : 'অনুরোধ সম্পন্ন হয়নি।'
        failed[row.id] = message
        if (review) failures.push(row.name + ' — ' + message)
        else if (shouldPauseDraftBatch(error)) {
          pending = batch.slice(index + 1).map(item => item.id)
          pauseReason = message
          break
        }
      }
    }
    setErrors(review ? {} : failed)
    setPublishFailures(failures)
    setSelected(review ? [] : [...Object.keys(failed), ...pending])
    setSummary(ready + (review ? 'টি খসড়া প্রকাশিত হয়েছে।' : 'টি খসড়া পর্যালোচনার জন্য প্রস্তুত।') +
      ' ব্যর্থ ' + Object.keys(failed).length + 'টি।' +
      (pauseReason ? ` ${pauseReason} বাকি ${pending.length}টি পণ্যে চেষ্টা করা হয়নি।` : ''))
    setProgress('')
    setRefresh(n => n + 1)
  }

  return <main className="space-y-5">
    <Link className="text-sm text-teal-700" href="/admin/products">← Products</Link>
    <h1 className="text-2xl font-bold">পণ্যের বাংলা বিবরণ</h1>
    <CatalogAutomation key={refresh} busy={busy} onReview={() => {
      changeView('review'); setAutoOnly(true); setStock(false); setCategory(''); setRefresh(n => n + 1)
    }} />
    <fieldset disabled={busy} className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button className={detailed ? primary : button} aria-pressed={detailed} onClick={() => changeView('detailed')}>বিস্তারিত বাংলা (৫০টি পর্যন্ত)</button>
        <button className={view === 'missing' ? primary : button} aria-pressed={view === 'missing'} onClick={() => changeView('missing')}>বিবরণ খালি</button>
        <button className={review ? primary : button} aria-pressed={review} onClick={() => changeView('review')}>খসড়া পর্যালোচনা</button>
      </div>
      {detailed && <p className="text-sm">একক পণ্যের বাংলা AI দিয়ে বিবরণ, মূল বৈশিষ্ট্য, স্পেসিফিকেশন, SEO শিরোনাম, SEO বিবরণ ও কীওয়ার্ড তৈরি করুন। পর্যালোচনা করে প্রকাশ করলে ছয়টি ঘরই আপডেট হবে।</p>}
      <div className="flex flex-wrap items-center gap-4">
        <label>ক্যাটাগরি <select className={button} value={category} onChange={e => { setCategory(e.target.value); setPage(1); setSelected([]) }}>
          <option value="">সব ক্যাটাগরি</option>
          {!categories.some(c => c.slug === 'body-care') && <option value="body-care">Body Care</option>}
          {categories.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select></label>
        <label><input type="checkbox" checked={stock} onChange={e => { setStock(e.target.checked); setPage(1); setSelected([]) }} /> প্রকাশিত ও স্টকে আছে</label>
        {review && <label><input type="checkbox" checked={autoOnly} onChange={e => { setAutoOnly(e.target.checked); setPage(1); setSelected([]) }} /> শুধু অটো খসড়া</label>}
        {detailed && <label><input type="checkbox" checked={incomplete} onChange={e => { setIncomplete(e.target.checked); setPage(1); setSelected([]) }} /> শুধু যেসব পণ্যের লেখা অসম্পূর্ণ</label>}
      </div>
    </fieldset>
    {summary && <p role="status">{summary}</p>}
    {publishFailures.length > 0 && <ul aria-label="প্রকাশে সমস্যা" className="list-inside list-disc text-red-700">
      {publishFailures.map((failure, index) => <li key={index}>{failure}</li>)}
    </ul>}
    {loadError ? <p role="alert">{loadError} <button className={button} onClick={() => setRefresh(n => n + 1)}>আবার চেষ্টা করুন</button></p> :
    loading ? <p>তালিকা লোড হচ্ছে…</p> : <>
      <div className="flex flex-wrap items-center gap-4">
        <strong>{total}টি পণ্য</strong>
        {rows.length > 0 && <>
          <label><input type="checkbox" disabled={busy} checked={selected.length === rows.length} onChange={e => setSelected(e.target.checked ? rows.map(r => r.id) : [])} /> এই পৃষ্ঠার সব</label>
          <button className={primary} disabled={!selected.length || busy} onClick={() => review || (detailed && rows.some(r => selected.includes(r.id) && r.revision != null)) ? setConfirming(true) : processSelected()}>
            {(review ? 'নির্বাচিত খসড়া প্রকাশ করুন' : detailed ? 'বিস্তারিত বাংলা খসড়া তৈরি করুন' : 'নির্বাচিত পণ্যের বাংলা খসড়া তৈরি করুন') + ' (' + selected.length + ')'}
          </button>
        </>}
      </div>
      {confirming && <div role="group" aria-label="নিশ্চিতকরণ" className="flex flex-wrap items-center gap-3 rounded-lg border border-teal-700 p-3">
        <p>{review ? selected.length + 'টি পণ্যের খসড়া সাইটে প্রকাশ করবেন? অটো খসড়ার নতুন সার্চ নামও যোগ হবে।' : 'নির্বাচিত কিছু পণ্যের সংক্ষিপ্ত খসড়া আছে। সেগুলোর বদলে নতুন বিস্তারিত খসড়া তৈরি করবেন?'}</p>
        <button className={primary} onClick={processSelected}>{review ? 'প্রকাশ নিশ্চিত করুন' : 'বিস্তারিত খসড়া তৈরি করুন'}</button>
        <button className={button} onClick={() => setConfirming(false)}>ফিরে যান</button>
      </div>}
      {progress && <p role="status">{review ? 'প্রকাশ হচ্ছে ' : 'তৈরি হচ্ছে '}{progress}। শেষ হওয়া পর্যন্ত এই পৃষ্ঠাটি খোলা রাখুন।</p>}
      {rows.map(row => <article key={row.id} className="space-y-2 rounded-lg border border-gray-200 bg-white p-4 text-sm">
        <div className="flex items-start gap-3">
          <input aria-label={row.name} type="checkbox" className="mt-1" checked={selected.includes(row.id)} disabled={busy} onChange={e => setSelected(ids => e.target.checked ? [...ids, row.id] : ids.filter(id => id !== row.id))} />
          <div><h2 className="font-semibold"><Link href={'/admin/products/' + row.id + '/edit'}>{row.name}</Link></h2>
            <p className="text-gray-600">{[row.brandName, row.category, row.sizeLabel, row.supplierSku && 'SKU ' + row.supplierSku, 'স্টক ' + row.stockQuantity].filter(Boolean).join(' · ')}</p></div>
        </div>
        <details><summary className="cursor-pointer text-teal-800">লেবেল ও ক্যাটালগের তথ্য</summary>
          <p className="whitespace-pre-line">{[row.keyFeatures, row.specSummary, row.ingredients, row.sourceNotes].filter(Boolean).join('\n') || 'অতিরিক্ত পণ্যতথ্য নেই।'}</p>
          {!review && <label>এই SKU-এর যাচাই করা লেবেল বা সরবরাহকারীর তথ্য<textarea className={input} rows={2} maxLength={3000} disabled={!!progress} value={notes[row.id] ?? row.sourceNotes ?? ''} onChange={e => setNotes({ ...notes, [row.id]: e.target.value })} /></label>}
        </details>
        {errors[row.id] && <p role="alert" className="text-red-700">{errors[row.id]}</p>}
        {review && <DraftEditor row={row} busy={busy} review={action => reviewOne(row, action)}
          setAliases={editedAliases => setRows(items => items.map(item => item.id === row.id ? { ...item, editedAliases } : item))}
          setCopy={editedCopy => setRows(items => items.map(item => item.id === row.id ? { ...item, editedCopy } : item))} />}
      </article>)}
      {total > 50 && <div className="flex items-center gap-3">
        <button className={button} disabled={current <= 1 || busy} onClick={() => { setSelected([]); setPage(current - 1) }}>আগের পৃষ্ঠা</button>
        <span>{current} / {Math.ceil(total / 50)}</span>
        <button className={button} disabled={current * 50 >= total || busy} onClick={() => { setSelected([]); setPage(current + 1) }}>পরের পৃষ্ঠা</button>
      </div>}
    </>}
  </main>
}
