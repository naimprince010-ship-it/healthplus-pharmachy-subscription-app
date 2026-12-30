'use client'

import { useState, type FormEvent } from 'react'
import { ChevronRight, MapPin } from 'lucide-react'

const fields = [
  { key: 'fullName', label: 'প্রাপকের নাম', autoComplete: 'name', maxLength: 120 },
  { key: 'phone', label: 'মোবাইল নম্বর', autoComplete: 'tel', maxLength: 20 },
  { key: 'addressLine1', label: 'বাড়ি, রাস্তা ও এলাকার পূর্ণ ঠিকানা', autoComplete: 'address-line1', maxLength: 500 },
  { key: 'addressLine2', label: 'অতিরিক্ত তথ্য (ঐচ্ছিক)', autoComplete: 'address-line2', maxLength: 500 },
  { key: 'city', label: 'শহর বা উপজেলা', autoComplete: 'address-level2', maxLength: 120 },
] as const

const blank = { fullName: '', phone: '', addressLine1: '', addressLine2: '', city: '', zoneId: '', isDefault: false }
type Address = Omit<typeof blank, 'addressLine2'> & { id: string; addressLine2: string | null; zone: { name: string } }
type Zone = { id: string; name: string }

const actionClass = 'min-h-11 rounded-lg px-3 text-sm font-semibold text-[#11544e] hover:bg-[#eef6f2] disabled:opacity-50'
const inputClass = 'mt-1 min-h-11 w-full rounded-lg border border-[#bacbc4] bg-white px-3 text-base text-[#173d39]'

export default function SavedAddresses() {
  const [addresses, setAddresses] = useState<Address[] | null>(null)
  const [zones, setZones] = useState<Zone[]>([])
  const [editor, setEditor] = useState<{ id?: string; values: typeof blank } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function loadAddresses() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/user/addresses', { cache: 'no-store' })
      if (!res.ok) throw new Error()
      setAddresses((await res.json()).addresses)
    } catch {
      setError('ঠিকানা লোড করা যায়নি। আবার চেষ্টা করুন।')
    } finally {
      setBusy(false)
    }
  }

  async function openEditor(address?: Address) {
    setError('')
    setNotice('')
    setBusy(true)
    try {
      const res = await fetch('/api/zones')
      if (!res.ok) throw new Error()
      setZones((await res.json()).zones)
      if (!address) {
        setEditor({ values: { ...blank, isDefault: addresses?.length === 0 } })
      } else {
        const { fullName, phone, addressLine1, addressLine2, city, zoneId, isDefault } = address
        setEditor({ id: address.id, values: { fullName, phone, addressLine1, addressLine2: addressLine2 ?? '', city, zoneId, isDefault } })
      }
    } catch {
      setError('ডেলিভারি এলাকা লোড করা যায়নি। আবার চেষ্টা করুন।')
    } finally {
      setBusy(false)
    }
  }

  async function changeAddress(method: string, id?: string, data?: Partial<typeof blank>) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch(id ? '/api/user/addresses/' + encodeURIComponent(id) : '/api/user/addresses', {
        method,
        ...(data && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }),
      })
      if (!res.ok) {
        if (res.status === 409 || res.status === 404) {
          setAddresses(null)
          setEditor(null)
          setError('ঠিকানার তালিকা বদলেছে। আবার লোড করুন।')
          return
        }
        setError(res.status === 400 ? 'পূর্ণ ঠিকানা, ফোন নম্বর ও ডেলিভারি এলাকা যাচাই করুন।' : 'পরিবর্তন সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।')
        return
      }
      if (method === 'DELETE') {
        setAddresses((current) => current?.filter((entry) => entry.id !== id) ?? null)
      } else {
        const { address } = await res.json() as { address: Address }
        setAddresses((current) => [address, ...(current ?? []).filter((entry) => entry.id !== id).map((entry) =>
          address.isDefault ? { ...entry, isDefault: false } : entry,
        )].sort((first, second) => Number(second.isDefault) - Number(first.isDefault)))
      }
      setEditor(null)
      setNotice(method === 'DELETE' ? 'ঠিকানা সরানো হয়েছে।' : 'ঠিকানা সংরক্ষণ করা হয়েছে।')
    } catch {
      setError('সংযোগে সমস্যা হয়েছে। ঠিকানার তালিকা আবার লোড করুন।')
      setAddresses(null)
      setEditor(null)
    } finally {
      setBusy(false)
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor || busy) return
    const { fullName, phone, addressLine1, addressLine2, city, zoneId, isDefault } = editor.values
    void changeAddress(editor.id ? 'PATCH' : 'POST', editor.id, {
      fullName: fullName.trim(), phone: phone.trim(), addressLine1: addressLine1.trim(),
      addressLine2: addressLine2.trim(), city: city.trim(), zoneId, isDefault,
    })
  }

  return (
    <details className="group/addresses" onToggle={(event) => {
      if (event.currentTarget.open && addresses === null) void loadAddresses()
    }}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-3 font-medium [&::-webkit-details-marker]:hidden">
        <MapPin aria-hidden="true" className="size-5 text-[#11544e]" />
        <span className="flex-1">সংরক্ষিত ঠিকানা</span>
        <ChevronRight aria-hidden="true" className="size-4 text-[#526561] group-open/addresses:rotate-90" />
      </summary>
      <div className="space-y-3 px-4 pb-4 text-sm text-[#526561]" aria-busy={busy}>
        {busy && <p role="status">অপেক্ষা করুন…</p>}
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert" className="text-red-700">{error}</p>}
        {addresses === null && error && <button type="button" disabled={busy} className={actionClass} onClick={loadAddresses}>আবার লোড করুন</button>}
        {addresses?.length === 0 && <p>এখনও কোনো ঠিকানা সংরক্ষিত নেই।</p>}
        {!editor && addresses?.map((address) => (
          <div key={address.id} className="break-words rounded-xl bg-[#faf7ef] p-3">
            <p className="font-semibold text-[#173d39]">{address.fullName} {address.isDefault && <span className="text-xs text-[#526561]">· ডিফল্ট</span>}</p>
            <p>{[address.addressLine1, address.addressLine2, address.city, address.zone?.name].filter(Boolean).join(', ')}</p>
            <p>{address.phone}</p>
            <div className="flex flex-wrap">
              <button type="button" disabled={busy} className={actionClass} onClick={() => void openEditor(address)}>সম্পাদনা</button>
              {!address.isDefault && <button type="button" disabled={busy} className={actionClass} onClick={() => void changeAddress('PATCH', address.id, { isDefault: true })}>ডিফল্ট করুন</button>}
              <button type="button" disabled={busy} className={actionClass + ' text-red-700'} onClick={() => {
                if (window.confirm('এই সংরক্ষিত ঠিকানাটি মুছে ফেলবেন?')) void changeAddress('DELETE', address.id)
              }}>মুছুন</button>
            </div>
          </div>
        ))}
        {!editor && addresses !== null && <button type="button" disabled={busy} className={actionClass} onClick={() => void openEditor()}>+ নতুন ঠিকানা যোগ করুন</button>}
        {editor && (
          <form onSubmit={save} className="space-y-3 rounded-xl bg-[#faf7ef] p-3">
            <h3 className="font-semibold text-[#173d39]">{editor.id ? 'ঠিকানা সম্পাদনা' : 'নতুন ঠিকানা'}</h3>
            <fieldset disabled={busy} className="space-y-3">
              {fields.map(({ key, label, autoComplete, maxLength }) => (
                <label key={key} className="block">
                  {label}
                  <input className={inputClass} required={key !== 'addressLine2'} minLength={key === 'phone' ? 8 : undefined}
                    maxLength={maxLength} autoComplete={autoComplete} type={key === 'phone' ? 'tel' : 'text'} value={editor.values[key]}
                    onChange={(event) => setEditor({ ...editor, values: { ...editor.values, [key]: event.target.value } })} />
                </label>
              ))}
              <label className="block">
                ডেলিভারি এলাকা
                <select required className={inputClass} value={editor.values.zoneId}
                  onChange={(event) => setEditor({ ...editor, values: { ...editor.values, zoneId: event.target.value } })}>
                  <option value="">এলাকা বেছে নিন</option>
                  {zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.name}</option>)}
                </select>
              </label>
              <label className="flex min-h-11 items-center gap-2">
                <input type="checkbox" checked={editor.values.isDefault}
                  onChange={(event) => setEditor({ ...editor, values: { ...editor.values, isDefault: event.target.checked } })} />
                ডিফল্ট ঠিকানা হিসেবে রাখুন
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="submit" className="min-h-11 rounded-lg bg-[#11544e] px-3 font-semibold text-white">সংরক্ষণ করুন</button>
                <button type="button" className={actionClass} onClick={() => { setEditor(null); setError('') }}>বাতিল</button>
              </div>
            </fieldset>
          </form>
        )}
      </div>
    </details>
  )
}
