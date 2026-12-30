'use client'

import { useState, useEffect, Suspense } from 'react'
import { signIn, getSession, useSession } from 'next-auth/react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, ArrowRight, Loader2, Smartphone } from 'lucide-react'
import Link from 'next/link'
import Image from 'next/image'
import { HalalziWordmark } from '@/components/HalalziWordmark'
import { isValidEmail, isValidPhone, normalizeBDPhone } from '@/lib/utils'

function latinDigits(value: string) {
  return value.replace(/[০-৯]/g, digit => String('০১২৩৪৫৬৭৮৯'.indexOf(digit)))
}

function SignInForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const requestedPath = searchParams.get('callbackUrl') ?? (searchParams.get('redirect') === '/checkout' ? '/checkout' : null)
  const returnPath = requestedPath && /^\/(?!\/)/.test(requestedPath) && requestedPath !== '/' && !/[\\\s]/.test(requestedPath)
    ? requestedPath : null
  const isCheckout = returnPath === '/checkout'
  const { data: session, status } = useSession()
  const [formData, setFormData] = useState({
    identifier: '',
    password: '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [isLoading, setIsLoading] = useState(false)
  const [serverError, setServerError] = useState('')
  const [step, setStep] = useState<1 | 2>(1)
  const [sessionId, setSessionId] = useState('')

  useEffect(() => {
    if (status !== 'authenticated' || !session?.user) return

    const destination = returnPath ?? (session.user.role === 'ADMIN' ? '/admin' : '/dashboard')

    router.replace(destination)
    router.refresh()
  }, [router, returnPath, session, status])

  const handleSendOTP = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrors({})
    setServerError('')
    setIsLoading(true)

    // Basic phone validation before sending
    const phone = latinDigits(formData.identifier)
    const isBdPhone = isValidPhone(phone)
    // Also allow email for admin fallback
    const isEmail = isValidEmail(formData.identifier)

    if (!isBdPhone && !isEmail) {
      setErrors({ identifier: 'সঠিক বাংলাদেশি মোবাইল নম্বর দিন।' })
      setIsLoading(false)
      return
    }

    try {
      // Admin password fallback trigger (if they enter an email, we just show the password field)
      if (isEmail) {
        setStep(2) // We will treat step 2 slightly differently if it's an email
        setIsLoading(false)
        return
      }

      const response = await fetch('/api/auth/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: normalizeBDPhone(phone) }),
      })

      const data = await response.json()

      if (!response.ok) {
        setServerError(data.error || 'কোড পাঠানো যায়নি। আবার চেষ্টা করুন।')
        setIsLoading(false)
        return
      }

      setSessionId(data.sessionId)
      setStep(2)
    } catch (error) {
      console.error('Send OTP error:', error)
      setServerError('কোড পাঠানো যায়নি। আবার চেষ্টা করুন।')
    } finally {
      setIsLoading(false)
    }
  }

  const handleVerifyOTP = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrors({})
    setServerError('')
    setIsLoading(true)

    const isEmail = isValidEmail(formData.identifier)

    try {
      let result

      if (isEmail) {
        // Admin password login
        result = await signIn('credentials', {
          identifier: formData.identifier,
          password: formData.password,
          redirect: false,
        })
      } else {
        // Normal user OTP login
        if (!/^\d{6}$/.test(formData.password)) {
          setErrors({ password: '৬ সংখ্যার কোডটি দিন।' })
          setIsLoading(false)
          return
        }

        result = await signIn('credentials', {
          sessionId,
          otp: formData.password, // we're reusing the password field in state for the OTP
          redirect: false,
        })
      }

      if (result?.error) {
        setServerError(isEmail ? 'Invalid admin credentials' : 'কোডটি ভুল অথবা এর মেয়াদ শেষ।')
        setIsLoading(false)
        return
      }

      if (returnPath) {
        router.replace(returnPath)
        router.refresh()
        return
      }

      let session = await getSession()
      let retries = 0
      while (!session?.user && retries < 3) {
        await new Promise(resolve => setTimeout(resolve, 300))
        session = await getSession()
        retries++
      }

      if (session?.user?.role === 'ADMIN') {
        router.push('/admin')
      } else {
        router.push('/dashboard')
      }
      router.refresh()
    } catch (error) {
      console.error('Sign in error:', error)
      setServerError('লগইন করা যায়নি। আবার চেষ্টা করুন।')
      setIsLoading(false)
    }
  }

  const isEmailAdmin = isValidEmail(formData.identifier)

  return (
    <div className="relative flex justify-center overflow-hidden bg-[#f7f7f2] px-4 pb-12 pt-4 lg:min-h-screen lg:items-center lg:bg-gradient-to-br lg:from-teal-50 lg:via-white lg:to-orange-50 lg:px-8 lg:py-12">
      {/* Decorative background blobs */}
      <div aria-hidden="true" className="hidden lg:block absolute top-0 left-0 w-96 h-96 bg-teal-300/20 rounded-full mix-blend-multiply filter blur-3xl opacity-70 animate-blob"></div>
      <div aria-hidden="true" className="hidden lg:block absolute top-0 right-0 w-96 h-96 bg-orange-300/20 rounded-full mix-blend-multiply filter blur-3xl opacity-70 animate-blob animation-delay-2000"></div>
      <div aria-hidden="true" className="hidden lg:block absolute -bottom-8 left-20 w-96 h-96 bg-yellow-300/20 rounded-full mix-blend-multiply filter blur-3xl opacity-70 animate-blob animation-delay-4000"></div>

      <div className="relative z-10 w-full max-w-md lg:space-y-8 lg:rounded-3xl lg:border lg:border-white lg:bg-white/80 lg:p-10 lg:shadow-[0_8px_30px_rgb(0,0,0,0.08)] lg:backdrop-blur-xl">
        <div className="lg:hidden">
          <Link href={isCheckout ? '/cart' : '/products'} className="mb-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-sm font-semibold text-[#11544e]">
            <ArrowLeft aria-hidden="true" className="size-4" />
            {isCheckout ? 'কার্টে ফিরুন' : 'কেনাকাটায় ফিরুন'}
          </Link>
          <div className="overflow-hidden rounded-t-3xl border border-b-0 border-[#dae4de]">
            <div className="relative isolate flex h-28 items-center overflow-hidden bg-[#f4ece2] px-5 min-[360px]:h-32">
              <div className="pointer-events-none absolute inset-y-0 right-0 -z-20 w-[70%]">
                <Image
                  src="/images/signin-beauty-editorial.webp"
                  alt=""
                  fill
                  sizes="(max-width: 1023px) 300px, 1px"
                  className="object-cover object-center"
                />
              </div>
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-r from-[#f4ece2] from-20% via-[#f4ece2]/85 via-39% to-transparent to-70%" />
              <span className="text-[#11544e]"><HalalziWordmark /></span>
            </div>
            <div className="bg-white px-5 pt-5">
              <h1 className="text-balance text-2xl font-bold leading-tight text-[#173d39]">
                {isCheckout ? 'অর্ডার করতে লগইন করুন' : 'আপনার অ্যাকাউন্টে প্রবেশ করুন'}
              </h1>
              {step === 1 && (
                <p className="mt-2 text-sm leading-relaxed text-[#526561]">
                  {isCheckout ? 'মোবাইল নম্বর যাচাই করলেই চেকআউটে ফিরবেন।' : 'মোবাইল নম্বরে পাঠানো এসএমএস কোড দিয়ে লগইন করুন।'}
                </p>
              )}
            </div>
          </div>
        </div>
        <div className="hidden lg:block">
          <div className="flex justify-center">
            <div className="rounded-2xl bg-teal-50 p-3 shadow-inner border border-teal-100">
               <svg className="w-8 h-8 text-teal-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                 <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8V7a4 4 0 00-8 0v4h8z" />
               </svg>
            </div>
          </div>
          <h2 className="mt-5 text-center text-3xl font-extrabold tracking-tight text-gray-900">
            {isCheckout ? 'অর্ডার করতে লগইন করুন' : 'Halalzi-তে লগইন করুন'}
          </h2>
          <p className="mt-2 text-center text-sm text-gray-500">
            {isCheckout ? 'মোবাইল নম্বর যাচাই করলেই চেকআউটে ফিরে যাবেন।' : 'আপনার মোবাইল নম্বর দিয়ে প্রবেশ করুন।'}
          </p>
        </div>

        <form className="space-y-4 rounded-b-3xl border border-t-0 border-[#dae4de] bg-white px-5 pb-6 pt-5 lg:mt-8 lg:space-y-6 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0" onSubmit={step === 1 ? handleSendOTP : handleVerifyOTP}>
          {serverError && (
            <div role="alert" className="rounded-md bg-red-50 p-4">
              <p className="text-sm text-red-800">{serverError}</p>
            </div>
          )}

          <div className="space-y-4 lg:rounded-md lg:shadow-sm">
            {step === 1 ? (
              <div>
                <label htmlFor="identifier" className="block text-sm font-medium text-gray-700">
                  মোবাইল নম্বর
                </label>
                <div className="relative">
                <Smartphone aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-[#526561] lg:hidden" />
                <input
                  id="identifier"
                  name="identifier"
                  type="tel"
                  autoComplete={isCheckout ? 'tel' : 'username'}
                  required
                  value={formData.identifier}
                  onChange={(e) =>
                    setFormData({ ...formData, identifier: e.target.value })
                  }
                  aria-invalid={Boolean(errors.identifier)}
                  aria-describedby={errors.identifier ? 'signin-identifier-error' : undefined}
                  className="mt-2 block min-h-12 w-full rounded-xl border border-gray-200 bg-gray-50 py-3 pl-10 pr-3 text-base text-gray-900 placeholder-gray-500 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-teal-500/10 lg:px-4 lg:text-sm"
                  placeholder="01XXXXXXXXX"
                />
                </div>
                {errors.identifier && (
                  <p id="signin-identifier-error" role="alert" className="mt-1 text-sm text-red-700">{errors.identifier}</p>
                )}
              </div>
            ) : (
              <div>
                <div className="flex justify-between items-center text-sm font-medium text-gray-700">
                  <label htmlFor="password">
                    {isEmailAdmin ? 'Admin Password' : 'এসএমএসের ৬ সংখ্যার কোড'}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setErrors({})
                      setServerError('')
                      setFormData({ ...formData, password: '' })
                      setStep(1)
                    }}
                    className="min-h-11 rounded-lg px-1 text-xs font-semibold text-[#11544e] hover:underline lg:min-h-0 lg:px-0"
                  >
                    {isEmailAdmin ? 'Change email' : 'নম্বর বদলান'}
                  </button>
                </div>
                <input
                  id="password"
                  name="password"
                  type={isEmailAdmin ? 'password' : 'text'}
                  autoComplete={isEmailAdmin ? 'current-password' : 'one-time-code'}
                  required
                  value={formData.password}
                  onChange={(e) => {
                    const value = isEmailAdmin
                      ? e.target.value
                      : latinDigits(e.target.value).replace(/\D/g, '').slice(0, 6)
                    setFormData({ ...formData, password: value })
                  }}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? 'signin-code-error' : !isEmailAdmin ? 'signin-code-hint' : undefined}
                  dir={isEmailAdmin ? undefined : 'ltr'}
                  className="mt-2 block min-h-12 w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-center text-base tracking-widest text-gray-900 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-teal-500/10 lg:text-lg"
                  placeholder={isEmailAdmin ? 'Enter password' : '------'}
                  maxLength={isEmailAdmin ? 100 : 6}
                  inputMode={isEmailAdmin ? undefined : 'numeric'}
                />
                {!isEmailAdmin && (
                  <p id="signin-code-hint" className="mt-2 text-left text-sm text-[#526561] lg:text-center lg:text-xs">
                    {formData.identifier} নম্বরে কোড পাঠানো হয়েছে।
                  </p>
                )}
                {errors.password && (
                  <p id="signin-code-error" role="alert" className="mt-1 text-sm text-red-700">{errors.password}</p>
                )}
              </div>
            )}
          </div>

          <div>
            <button
              type="submit"
              disabled={isLoading}
              className="relative flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#11544e] px-4 py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#093f3a] disabled:cursor-not-allowed disabled:opacity-60 lg:bg-cta lg:hover:bg-cta-dark"
            >
              {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              {isLoading ? 'অপেক্ষা করুন…' : step === 1 ? 'কোড পাঠান' : isEmailAdmin ? 'Sign in' : isCheckout ? 'যাচাই করে চেকআউটে যান' : 'যাচাই করে লগইন করুন'}
              {!isLoading && <ArrowRight aria-hidden="true" className="size-4 lg:hidden" />}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function SignInPage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-60 items-center justify-center bg-[#f7f7f2] lg:min-h-screen">
        <div role="status" className="text-[#526561]">লোড হচ্ছে…</div>
      </div>
    }>
      <SignInForm />
    </Suspense>
  )
}
