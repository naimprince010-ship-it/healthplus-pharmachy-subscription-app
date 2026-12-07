export class CatalogRequestError extends Error {
  constructor(message: string, readonly status: number, readonly retryAfter: string | null) {
    super(message)
  }
}

export function shouldPauseDraftBatch(error: unknown) {
  if (!(error instanceof CatalogRequestError)) return true
  return [401, 403, 429].includes(error.status) || error.status >= 500
}

export async function requestCatalogDraft(send: () => Promise<unknown>, onWait: (seconds: number) => void) {
  try {
    return await send()
  } catch (error) {
    if (!(error instanceof CatalogRequestError) || error.status !== 429 || !error.retryAfter) throw error
    const value = error.retryAfter.trim()
    const seconds = /^\d+(\.\d+)?$/.test(value) ? Number(value) : (Date.parse(value) - Date.now()) / 1000
    if (!Number.isFinite(seconds) || seconds > 60) throw error
    const delay = Math.max(1, Math.ceil(seconds))
    onWait(delay)
    await new Promise(resolve => setTimeout(resolve, delay * 1000))
    return send()
  }
}
