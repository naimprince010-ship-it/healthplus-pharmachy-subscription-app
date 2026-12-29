import { randomInt, randomUUID } from 'node:crypto'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { isOpenAIConfigured } from '@/lib/openai'
import { CatalogDraftOutputError, draftSourceSelect } from '@/lib/catalog-content'
import { generateAutomatedCopy, type AutomatedCopy } from '@/lib/ai/catalog-automation-copy'
import { generatePublication, publicationChoices } from '@/lib/ai/catalog-publication'
import { publishVerified } from '@/lib/catalog-publication-store'
import { loadProductAliases, ProductAliasConflict } from '@/lib/search/product-alias-settings'
import { searchAliasKey } from '@/lib/search/product-aliases'
import { autoPrefix, jobKey, maxAttempts, nextCandidate, sourceVersion, writeJob } from '@/lib/catalog-automation-store'

const controlKey = 'catalog-automation:control'
const slotMs = 5 * 60_000
const slotsPerDay = 288
const dhakaOffsetSlots = 6 * 60 * 60_000 / slotMs
type Tx = Prisma.TransactionClient
export const automationOptions = z.object({
  enabled: z.boolean(), dailyLimit: z.number().int().min(1).max(slotsPerDay),
  autoPublish: z.boolean().optional(),
}).strict()
const controlSchema = automationOptions.extend({
  autoPublish: z.boolean().default(false),
  day: z.string(), used: z.number().int().nonnegative(), lastSlot: z.number().int(),
  lastRun: z.number(), result: z.string(), failures: z.number().int(), generation: z.number().int(),
})
type Control = z.infer<typeof controlSchema>
const initial: Control = { enabled: false, autoPublish: false, dailyLimit: 96, used: 0, day: '', lastSlot: -1, lastRun: 0,
  result: 'idle', failures: 0, generation: 0 }

export function automationReady() {
  return isOpenAIConfigured() && !!process.env.CRON_SECRET?.trim()
}

function readControl(value: unknown, now: number) {
  const control = value == null ? { ...initial } : controlSchema.parse(value)
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(now)
  if (day !== control.day) return { ...control, day, used: 0 }
  return control
}

async function lockedControl(tx: Tx, now: number) {
  const [row] = await tx.$queryRaw<{ value: unknown }[]>`SELECT value FROM "Setting" WHERE key = ${controlKey} FOR UPDATE`
  return readControl(row?.value, now)
}

async function writeControl(tx: Tx, value: Control) {
  await tx.setting.update({ where: { key: controlKey }, data: { value } })
}

export async function configureAutomation(options: z.infer<typeof automationOptions>) {
  if (options.enabled && !automationReady()) throw new Error('Configuration missing')
  await prisma.$transaction(async tx => {
    await tx.setting.createMany({ data: { key: controlKey, value: initial }, skipDuplicates: true })
    const current = await lockedControl(tx, Date.now())
    const autoPublish = options.autoPublish ?? current.autoPublish
    const toggled = current.enabled !== options.enabled || current.autoPublish !== autoPublish
    await writeControl(tx, { ...current, ...options, autoPublish,
      generation: current.generation + Number(toggled),
      ...(toggled && { failures: 0, result: options.enabled ? 'waiting' : 'paused' }) })
  })
}

export async function automationStatus() {
  const now = Date.now()
  const saved = await prisma.setting.findUnique({ where: { key: controlKey }, select: { value: true } })
  const { enabled, autoPublish, dailyLimit, day, used, lastRun, result } = readControl(saved?.value, now)
  const [stats] = await prisma.$queryRaw<{ review: number; failed: number; published: number; skipped: number; direct: number }[]>`
    SELECT count(*) FILTER (WHERE d."sourceHash" LIKE 'auto:%')::int AS review,
      count(*) FILTER (WHERE j.value->>'state' = 'failed' OR (j.value->>'state' = 'working'
        AND (j.value->>'attempts')::int >= ${maxAttempts} AND (j.value->>'retryAt')::bigint <= ${now}))::int AS failed,
      count(*) FILTER (WHERE j.value->>'state' = 'skipped')::int AS skipped,
      count(*) FILTER (WHERE j.value->>'state' = 'autoPublished')::int AS direct,
      count(*) FILTER (WHERE j.value->>'state' IN ('published','autoPublished'))::int AS published
    FROM "Setting" j JOIN "Product" p ON j.key = 'catalog-automation:item:' || p.id
    LEFT JOIN "ProductContentDraft" d ON d."productId" = p.id WHERE p."deletedAt" IS NULL`
  return { enabled, autoPublish, dailyLimit, day, used, lastRun, result, ready: automationReady(), ...stats }
}

// Serialize only reservation and settlement. Never hold a database connection
// open during the external request. Reservation counts even when a call fails.
async function reserve(tx: Tx) {
  const now = Date.now()
  const state = await lockedControl(tx, now)
  if (!state.enabled) return { skipped: 'disabled' } as const
  if (!automationReady()) return { skipped: 'unconfigured' } as const
  if (state.used >= state.dailyLimit) return { skipped: 'limit' } as const
  const slot = Math.floor(now / slotMs)
  // Anchor the schedule and the request budget to the same Dhaka midnight.
  const period = (s: number) => Math.floor((s + dhakaOffsetSlots) * state.dailyLimit / slotsPerDay)
  if (period(slot) <= period(state.lastSlot)) return { skipped: 'scheduled' } as const
  const item = await nextCandidate(tx, now, state.autoPublish)
  if (!item) {
    // An empty catalog is normal. Leave completed products alone until they change.
    if (state.result !== 'idle') await writeControl(tx, { ...state, result: 'idle', lastRun: now })
    return { skipped: 'idle' } as const
  }
  const product = await tx.product.findFirst({ where: { id: item.id, deletedAt: null }, select: draftSourceSelect })
  if (!product || await sourceVersion(tx, item.id) !== item.version) return { skipped: 'changed' } as const
  const existing = await loadProductAliases(item.id, product.slug, tx)
  if (state.autoPublish && !publicationChoices(product, existing)) {
    await writeJob(tx, item.id, { state: 'skipped', version: item.version })
    await writeControl(tx, { ...state, result: 'skipped', lastRun: now })
    return { skipped: 'skipped' } as const
  }
  const job = { token: randomUUID(), version: item.version, attempts: item.attempts + 1,
    state: 'working', retryAt: now + 2 * slotMs }
  await writeJob(tx, item.id, job)
  await writeControl(tx, { ...state, lastSlot: slot, lastRun: now, used: state.used + 1, result: 'working' })
  return { id: item.id, job, product, existing, generation: state.generation, direct: state.autoPublish } as const
}

type Claim = Extract<Awaited<ReturnType<typeof reserve>>, { id: string }>
export function providerFailure(error: unknown) {
  const { status, code } = (error ?? {}) as { status?: number; code?: string }
  if (status === 402 || code === 'insufficient_quota' || code === 'billing_hard_limit_reached') return 'quota'
  if (status === 401 || status === 403 || code === 'model_not_found' || status === 400) return 'config'
  if (error instanceof CatalogDraftOutputError) return 'invalid'
  return 'temporary'
}

async function settle(tx: Tx, claim: Claim, result: AutomatedCopy | null | ReturnType<typeof providerFailure>) {
  const now = Date.now()
  const state = await lockedControl(tx, now)
  const { id, existing, job } = claim
  const record = await tx.setting.findUnique({ where: { key: jobKey(id) }, select: { value: true } })
  if ((record?.value as { token?: string } | null)?.token !== job.token) return 'expired'
  if (!state.enabled || claim.generation !== state.generation || claim.direct !== state.autoPublish) {
    await tx.setting.delete({ where: { key: jobKey(id) } })
    return 'paused'
  }
  if (typeof result === 'string') {
    const failures = state.failures + 1
    const pause = result === 'quota' || result === 'config' || failures >= 3
    const attempts = result === 'quota' || result === 'config' ? job.attempts - 1 : job.attempts
    await writeJob(tx, id, { version: job.version, attempts, state: attempts >= maxAttempts ? 'failed' : 'retry',
      retryAt: now + slotMs * (attempts + 1) * 3, reason: result })
    await writeControl(tx, { ...state, enabled: !pause, failures, result, lastRun: now })
    return result
  }
  if (await sourceVersion(tx, id) !== job.version) {
    await tx.setting.delete({ where: { key: jobKey(id) } })
    await writeControl(tx, { ...state, result: 'changed', lastRun: now, failures: 0 })
    return 'changed'
  }
  if (state.autoPublish) {
    const outcome = await publishVerified(tx, id, job.version, result)
    await writeControl(tx, { ...state, result: outcome, lastRun: now, failures: 0 })
    return outcome
  }
  if (!result) throw new Error('Missing draft')
  const { searchAliases, ...copy } = result
  const taken = await tx.setting.findMany({ where: { key: { in: searchAliases.map(searchAliasKey) } }, select: { key: true } })
  const blocked = new Set(taken.map(row => row.key))
  const suggestions = searchAliases.filter(name => !blocked.has(searchAliasKey(name)))
  const created = await tx.productContentDraft.createMany({ skipDuplicates: true, data: {
    productId: id, sourceNotes: '', sourceHash: autoPrefix + job.version, revision: randomInt(10000, 1_000_000_000), ...copy,
  } })
  if (created.count) await writeJob(tx, id, { state: 'review', version: job.version, existing, suggestions })
  else await tx.setting.delete({ where: { key: jobKey(id) } })
  const outcome = created.count ? 'review' : 'changed'
  await writeControl(tx, { ...state, result: outcome, lastRun: now, failures: 0 })
  return outcome
}

export async function runCatalogAutomation(onPublished?: (slug: string) => void) {
  const claim = await prisma.$transaction(reserve, { timeout: 15000 })
  if ('skipped' in claim) return claim.skipped
  const generate = claim.direct ? generatePublication : generateAutomatedCopy
  let result: AutomatedCopy | null | ReturnType<typeof providerFailure> =
    await generate(claim.product, claim.existing).catch(providerFailure)
  // A serialization conflict should retry the transaction, never the paid call.
  for (let i = 0; ; i++) {
    let outcome
    try {
      outcome = await prisma.$transaction(tx => settle(tx, claim, result), { isolationLevel: 'Serializable', timeout: 15000 })
    } catch (error) {
      if (claim.direct && error instanceof ProductAliasConflict && result) result = null
      else if (i > 0 || !(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034')) throw error
      continue
    }
    if (outcome === 'autoPublished') onPublished?.(claim.product.slug)
    return outcome
  }
}
