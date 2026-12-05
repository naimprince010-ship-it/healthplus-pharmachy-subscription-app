import { normalizeBDPhone } from '@/lib/utils'

const TRANSACTIONAL_SMS_URL = 'https://api.mimsms.com/api/V2/SMS'

export interface SendSmsResult {
  ok: boolean
  error?: string
}

export async function sendMIMSMS(phone: string, message: string): Promise<SendSmsResult> {
  const apiKey = process.env.MIM_SMS_API_KEY?.trim()
  const senderName = process.env.MIM_SMS_SENDER_ID?.trim()
  const userName = process.env.MIM_SMS_USERNAME?.trim()
  if (!apiKey || !senderName || !userName) return { ok: false, error: 'MiMSMS credentials are missing' }

  try {
    const response = await fetch(TRANSACTIONAL_SMS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        apiKey,
        userName,
        senderName,
        transactionType: 'T',
        mobileNumber: normalizeBDPhone(phone).replace(/^\+/, ''),
        message,
      }),
    })

    const body = await response.json().catch(() => null)
    const code = String(body?.statusCode ?? '')
    if (response.ok && code === '200' && String(body?.status).toLowerCase() === 'success') {
      return { ok: true }
    }

    const gatewayCode = /^\d{3}$/.test(code) ? ` (provider code ${code})` : ''
    return { ok: false, error: `MiMSMS rejected the request (HTTP ${response.status})${gatewayCode}` }
  } catch {
    return { ok: false, error: 'MiMSMS is unreachable' }
  }
}
