import { AsyncLocalStorage } from 'node:async_hooks'

const requestTimings = new AsyncLocalStorage<Map<string, number>>()

export async function timeSearch<T>(name: string, operation: PromiseLike<T>): Promise<T> {
  const timings = requestTimings.getStore()
  if (!timings) return operation
  const start = performance.now()
  try {
    return await operation
  } finally {
    timings.set(name, (timings.get(name) ?? 0) + performance.now() - start)
  }
}

export function withSearchTiming(run: () => Promise<Response>): Promise<Response> {
  const timings = new Map<string, number>()
  return requestTimings.run(timings, async () => {
    const start = performance.now()
    const response = await run()
    timings.set('total', performance.now() - start)
    response.headers.set('Server-Timing', Array.from(timings, ([name, ms]) => `${name};dur=${ms.toFixed(1)}`).join(', '))
    return response
  })
}
