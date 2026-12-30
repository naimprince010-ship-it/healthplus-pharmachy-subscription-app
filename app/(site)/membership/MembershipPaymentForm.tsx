'use client'

import { useState, type FormEvent } from 'react'

export function MembershipPaymentForm({ number, price }: { number: string; price: number }) {
  const [pending, setPending] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || submitted) return
    const transactionId = new FormData(event.currentTarget).get('transactionId')
    setPending(true)
    setError('')
    try {
      const res = await fetch('/api/membership/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transactionId }),
      })
      const data = await res.json()
      if (res.ok) setSubmitted(true)
      else setError(data.error || 'পেমেন্ট জমা দেওয়া যায়নি। আবার চেষ্টা করুন।')
    } catch {
      setError('পেমেন্ট জমা দেওয়া যায়নি। আবার চেষ্টা করুন।')
    } finally {
      setPending(false)
    }
  }

  if (submitted) return <p role="status" className="rounded-xl bg-[#eef6f2] p-4">পেমেন্ট যাচাইয়ের জন্য জমা হয়েছে। যাচাই হলে মেম্বারশিপ চালু হবে।</p>

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-[#e9e3d7] bg-[#faf7ef] p-4 text-sm">
      <p>bKash-এ <span className="font-semibold">Payment অপশনে ৳{price.toLocaleString('bn-BD')}</span> পরিশোধ করুন।</p>
      <p>প্রাপকের নম্বর <bdi className="font-semibold" dir="ltr">{number}</bdi></p>
      <label className="block">
        bKash ট্রানজ্যাকশন আইডি
        <input name="transactionId" required minLength={8} maxLength={16} autoCapitalize="characters" autoComplete="off"
          className="mt-1 min-h-11 w-full rounded-lg border bg-white px-3 text-base" />
      </label>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <button disabled={pending} type="submit" className="min-h-11 w-full rounded-lg bg-[#11544e] px-4 font-semibold text-white disabled:opacity-60">
        {pending ? 'জমা হচ্ছে…' : 'যাচাইয়ের জন্য জমা দিন'}
      </button>
    </form>
  )
}
