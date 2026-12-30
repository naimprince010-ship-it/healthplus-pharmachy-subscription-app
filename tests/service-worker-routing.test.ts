import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

const source = readFileSync('public/sw.js', 'utf8')
const product = 'https://halalzi.com/products/lipstick'

function requestThroughWorker(url: string, headers: Record<string, string>) {
  const match = vi.fn(async () => new Response('stale'))
  const fetch = vi.fn(async () => new Response('current'))
  const respondWith = vi.fn()
  const listeners: Record<string, (event: unknown) => void> = {}
  runInNewContext(source, {
    self: {
      addEventListener: (type: string, handler: (event: unknown) => void) => {
        listeners[type] = handler
      },
    },
    URL,
    Response,
    fetch,
    caches: { match, open: async () => ({ put: vi.fn() }) },
  })
  listeners.fetch({ request: new Request(url, { headers }), respondWith })
  return { match, fetch, respondWith }
}

describe('storefront service worker', () => {
  it.each<[string, Record<string, string>]>([
    ['?_rsc=abc', {}],
    ['', { RSC: '1' }],
    ['', { 'Next-Router-State-Tree': 'tree' }],
    ['', { 'Next-Router-Prefetch': '1' }],
    ['', { 'Next-Router-Segment-Prefetch': '/segment' }],
    ['', { Accept: 'text/x-component' }],
  ])('never replays cached router data for %s %j', (query, headers) => {
    const { match, fetch, respondWith } = requestThroughWorker(product + query, headers)
    expect(respondWith).not.toHaveBeenCalled()
    expect(match).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('keeps HTML network-first and static images cache-first', async () => {
    const html = requestThroughWorker(product, { Accept: 'text/html' })
    const image = requestThroughWorker('https://halalzi.com/images/example.webp', {})
    expect(await (await html.respondWith.mock.calls[0][0]).text()).toBe('current')
    expect(await (await image.respondWith.mock.calls[0][0]).text()).toBe('stale')
  })
})
