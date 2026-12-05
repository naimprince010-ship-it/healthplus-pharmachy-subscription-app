'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'

type Copy = { description: string; seoTitle: string; seoDescription: string }
type Row = {
  id: string; name: string; type: string; category: string; stockQuantity: number
  supplierSku: string | null; sizeLabel: string | null; brandName: string | null
  keyFeatures: string | null; specSummary: string | null; ingredients: string | null
  revision: number | null; sourceNotes: string | null
  description: string | null; seoTitle: string | null; seoDescription: string | null
  existingTitle: string | null; existingMeta: string | null
}
type Category = { name: string; slug: string }
const endpoint = '/api/admin/products/content'
const input = 'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm'
const button = 'rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium disabled:opacity-50'
const primary = 'rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50'

async function submit(method: string, body: object) {
  const response = await fetch(endpoint, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.error || 'অনুরোধ সম্পন্ন হয়নি। আবার চেষ্টা করুন।')
  return result
}

function DraftEditor({ row, onDone }: { row: Row; onDone: () => void }) {
  const [copy, setCopy] = useState<Copy>({
    description: row.description || '', seoTitle: row.seoTitle || '', seoDescription: row.seoDescription || '',
  })
  const [revision, setRevision] = useState(row.revision)
  const [busy, setBusy] = useState(false)
  async function review(action: 'save' | 'publish' | 'discard') {
    if (action === 'discard' && !confirm('এই খসড়া মুছে ফেলবেন?')) return
    setBusy(true)
    try {
      const result = await submit('PATCH', { action, id: row.id, revision, ...(action !== 'discard' && { copy }) })
      if (action === 'save') setRevision(result.revision)
      else onDone()
      toast.success(action === 'publish' ? 'পণ্যের বিবরণ আপডেট হয়েছে।' : action === 'save' ? 'খসড়া সেভ হয়েছে।' : 'খসড়া মুছে ফেলা হয়েছে।')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'সেভ করা যায়নি।')
    } finally { setBusy(false) }
  }
  return <fieldset disabled={busy} className="mt-3 space-y-3">
    <label className="block">বাংলা বিবরণ<textarea className={input} rows={4} value={copy.description} onChange={e => setCopy({ ...copy, description: e.target.value })} /></label>
    <label className="block">SEO শিরোনাম<input className={input} readOnly={!!row.existingTitle?.trim()} value={row.existingTitle?.trim() || copy.seoTitle} onChange={e => setCopy({ ...copy, seoTitle: e.target.value })} /></label>
    <label className="block">SEO বিবরণ<textarea className={input} readOnly={!!row.existingMeta?.trim()} value={row.existingMeta?.trim() || copy.seoDescription} onChange={e => setCopy({ ...copy, seoDescription: e.target.value })} /></label>
    <div className="flex flex-wrap gap-2">
      <button className={primary} onClick={() => review('publish')}>যাচাই করে প্রকাশ করুন</button>
      <button className={button} onClick={() => review('save')}>খসড়া সেভ করুন</button>
      <button className={button} onClick={() => review('discard')}>খসড়া বাতিল</button>
    </div>
  </fieldset>
}

export default function ProductContentPage() {
  const [review, setReview] = useState(false)
  const [category, setCategory] = useState('body-care')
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
  const query = new URLSearchParams({ category, stock: stock ? '1' : '0', view: review ? 'review' : 'missing', page: String(page) }).toString()
  const loading = loadedQuery !== query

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
      setRows(data.rows)
      setTotal(data.total)
      setCurrent(data.page)
      setSelected(ids => ids.filter(id => data.rows.some((r: Row) => r.id === id)))
    }).catch(() => {
      if (!controller.signal.aborted) { setLoadError('তালিকা লোড করা যায়নি।'); setRows([]) }
    }).finally(() => { if (!controller.signal.aborted) setLoadedQuery(query) })
    return () => controller.abort()
  }, [query, refresh])

  function changeView(next: boolean) {
    setReview(next)
    setPage(1)
    setSelected([])
    setSummary('')
  }
  async function generate() {
    const failed: Record<string, string> = {}
    let ready = 0
    for (const [index, id] of selected.entries()) {
      setProgress((index + 1) + ' / ' + selected.length)
      try {
        await submit('POST', { id, notes: notes[id] || '' })
        ready++
      } catch (error) {
        failed[id] = error instanceof Error ? error.message : 'খসড়া তৈরি হয়নি।'
      }
    }
    setErrors(failed)
    setSelected(Object.keys(failed))
    setSummary(ready + 'টি খসড়া পর্যালোচনার জন্য প্রস্তুত। ব্যর্থ ' + Object.keys(failed).length + 'টি।')
    setProgress('')
    setRefresh(n => n + 1)
  }

  return <main className="space-y-5">
    <Link className="text-sm text-teal-700" href="/admin/products">← Products</Link>
    <h1 className="text-2xl font-bold">পণ্যের বাংলা বিবরণ</h1>
    <fieldset disabled={!!progress} className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button className={review ? button : primary} aria-pressed={!review} onClick={() => changeView(false)}>বিবরণ খালি</button>
        <button className={review ? primary : button} aria-pressed={review} onClick={() => changeView(true)}>খসড়া পর্যালোচনা</button>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <label>ক্যাটাগরি <select className={button} value={category} onChange={e => { setCategory(e.target.value); setPage(1); setSelected([]) }}>
          <option value="">সব ক্যাটাগরি</option>
          {!categories.some(c => c.slug === 'body-care') && <option value="body-care">Body Care</option>}
          {categories.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select></label>
        <label><input type="checkbox" checked={stock} onChange={e => { setStock(e.target.checked); setPage(1); setSelected([]) }} /> প্রকাশিত ও স্টকে আছে</label>
      </div>
    </fieldset>
    {summary && <p role="status">{summary}</p>}
    {loadError ? <p role="alert">{loadError} <button className={button} onClick={() => setRefresh(n => n + 1)}>আবার চেষ্টা করুন</button></p> :
    loading ? <p>তালিকা লোড হচ্ছে…</p> : <>
      <div className="flex flex-wrap items-center gap-4">
        <strong>{total}টি পণ্য</strong>
        {!review && rows.length > 0 && <>
          <label><input type="checkbox" disabled={!!progress} checked={selected.length === rows.length} onChange={e => setSelected(e.target.checked ? rows.map(r => r.id) : [])} /> এই পৃষ্ঠার সব</label>
          <button className={primary} disabled={!selected.length || !!progress} onClick={generate}>{progress ? 'তৈরি হচ্ছে ' + progress : 'নির্বাচিত পণ্যের বাংলা খসড়া তৈরি করুন (' + selected.length + ')'}</button>
        </>}
      </div>
      {rows.map(row => <article key={row.id} className="space-y-2 rounded-lg border border-gray-200 bg-white p-4 text-sm">
        <div className="flex items-start gap-3">
          {!review && <input aria-label={row.name} type="checkbox" className="mt-1" checked={selected.includes(row.id)} disabled={!!progress} onChange={e => setSelected(ids => e.target.checked ? [...ids, row.id] : ids.filter(id => id !== row.id))} />}
          <div><h2 className="font-semibold"><Link href={'/admin/products/' + row.id + '/edit'}>{row.name}</Link></h2>
            <p className="text-gray-600">{[row.brandName, row.category, row.sizeLabel, row.supplierSku && 'SKU ' + row.supplierSku, 'স্টক ' + row.stockQuantity].filter(Boolean).join(' · ')}</p></div>
        </div>
        <details><summary className="cursor-pointer text-teal-800">লেবেল ও ক্যাটালগের তথ্য</summary>
          <p className="whitespace-pre-line">{[row.keyFeatures, row.specSummary, row.ingredients, row.sourceNotes].filter(Boolean).join('\n') || 'অতিরিক্ত পণ্যতথ্য নেই।'}</p>
          {!review && <label>এই SKU-এর যাচাই করা লেবেল বা সরবরাহকারীর তথ্য<textarea className={input} rows={2} maxLength={3000} disabled={!!progress} value={notes[row.id] || ''} onChange={e => setNotes({ ...notes, [row.id]: e.target.value })} /></label>}
        </details>
        {errors[row.id] && <p role="alert" className="text-red-700">{errors[row.id]}</p>}
        {review && <DraftEditor key={row.revision} row={row} onDone={() => { setRows(items => items.filter(item => item.id !== row.id)); setRefresh(n => n + 1) }} />}
      </article>)}
      {total > 50 && <div className="flex items-center gap-3">
        <button className={button} disabled={current <= 1 || !!progress} onClick={() => setPage(current - 1)}>আগের পৃষ্ঠা</button>
        <span>{current} / {Math.ceil(total / 50)}</span>
        <button className={button} disabled={current * 50 >= total || !!progress} onClick={() => setPage(current + 1)}>পরের পৃষ্ঠা</button>
      </div>}
    </>}
  </main>
}
