import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { graphVersion, type PageCredentials } from './facebook-history'
import type { Receipt } from './facebook-rotation'

type Story = NonNullable<Receipt['story']>
type StoryPhoto = () => Promise<Buffer | null>

async function replaceStory(key: string, receipt: Receipt, story: Story) {
  const next = { ...receipt, story }
  const { count } = await prisma.setting.updateMany({ where: { key, value: { equals: receipt } }, data: { value: next } })
  return count === 1 ? next : null
}

async function graph(creds: PageCredentials, edge: string, init: RequestInit = {}) {
  return fetch('https://graph.facebook.com/' + graphVersion() + '/' + creds.pageId + '/' + edge, {
    ...init, headers: { Authorization: 'Bearer ' + creds.token }, cache: 'no-store', signal: AbortSignal.timeout(14_000),
  })
}

// A timed-out public write may already be visible. Only confirmation by the staged
// media ID may move it forward; replaying the POST could duplicate a customer's story.
async function reconcile(creds: PageCredentials, key: string, receipt: Receipt, sending: Extract<Story, {status: 'sending'}>) {
  const since = Math.floor(Date.parse(receipt.time) / 1000) - 60
  const response = await graph(creds, 'stories?limit=100&since=' + since)
  if (!response.ok) return 'unconfirmed'
  const items = await response.json() as { data?: { media_id: string; post_id: string; status: string }[] }
  const match = items.data?.find(s => String(s.media_id) === sending.photoId && s.status === 'PUBLISHED')
  if (!match?.post_id) return 'unconfirmed'
  await replaceStory(key, receipt, { status: 'published', postId: String(match.post_id) })
  return 'published'
}

export async function publishProductStory(creds: PageCredentials, key: string, receipt: Receipt, makePhoto: StoryPhoto) {
  const story = receipt.story
  if (receipt.status !== 'published' || !story) return 'skipped'
  if (story.status === 'published' || story.status === 'skipped') return story.status
  let owned: Receipt | null = null
  let sending = false
  try {
    if (story.status === 'sending') return await reconcile(creds, key, receipt, story)
    if (story.status === 'preparing' && Date.now() - Date.parse(story.time) < 300_000) return 'in_progress'
    owned = await replaceStory(key, receipt, { status: 'preparing', attempt: randomUUID(), time: new Date().toISOString() })
    if (!owned) return 'in_progress'
    const photo = await makePhoto()
    if (!photo) {
      await replaceStory(key, owned, { status: 'skipped' })
      return 'skipped'
    }
    const upload = new FormData()
    upload.set('published', 'false')
    upload.set('source', new Blob([new Uint8Array(photo)], { type: 'image/jpeg' }), 'halalzi-product.jpg')
    const staged = await graph(creds, 'photos', { method: 'POST', body: upload })
    if (!staged.ok) throw new Error('Story upload HTTP ' + staged.status)
    const { id } = await staged.json() as { id?: string }
    if (!id) throw new Error('Story photo upload missing ID')
    owned = await replaceStory(key, owned, { status: 'sending', photoId: String(id) })
    if (!owned) return 'in_progress'
    sending = true
    const response = await graph(creds, 'photo_stories', { method: 'POST', body: new URLSearchParams({ photo_id: String(id) }) })
    const result = await response.json() as { success?: boolean; post_id?: string; error?: { code?: number } }
    if (!response.ok || result.success !== true || !result.post_id) {
      if (response.status >= 400 && response.status < 500 && response.status !== 408 && result.error) sending = false
      throw new Error('Story publication HTTP ' + response.status)
    }
    await replaceStory(key, owned, { status: 'published', postId: String(result.post_id) })
    return 'published'
  } catch {
    if (owned && !sending) {
      try {
        await replaceStory(key, owned, { status: 'failed' })
      } catch {
        // The preparing lease can be recovered on the next invocation.
      }
    }
    const status = sending || story.status === 'sending' ? 'unconfirmed' : 'failed'
    console.error('[Facebook Story]', receipt.slot, status)
    return status
  }
}
