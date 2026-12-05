import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { sendMIMSMS } from '@/lib/sms/mim-sms'

beforeEach(() => {
  vi.stubEnv('MIM_SMS_API_KEY', 'fixture-key')
  vi.stubEnv('MIM_SMS_USERNAME', 'fixture@example.com')
  vi.stubEnv('MIM_SMS_SENDER_ID', 'fixture-sender')
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('uses the official transactional API and accepts its success response', async () => {
  const send = vi.fn(async (_url: string, _options: RequestInit) => Response.json({ statusCode: '200', status: 'Success' }))
  vi.stubGlobal('fetch', send)
  expect(await sendMIMSMS('01711111111', 'Test OTP')).toEqual({ ok: true })
  const [url, request] = send.mock.calls[0]
  expect(url).toBe('https://api.mimsms.com/api/V2/SMS')
  expect(request.redirect).toBe('error')
  expect(JSON.parse(String(request.body))).toMatchObject({
    transactionType: 'T', mobileNumber: '8801711111111', senderName: 'fixture-sender',
    apiKey: 'fixture-key', userName: 'fixture@example.com',
  })
})

it('rejects a gateway failure returned with HTTP 200 and omits the provider body', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ statusCode: '403', status: 'Failed', responseResult: 'Private account detail' })))
  expect(await sendMIMSMS('01711111111', 'Test OTP')).toEqual({
    ok: false, error: 'MiMSMS rejected the request (HTTP 200) (provider code 403)',
  })
})
