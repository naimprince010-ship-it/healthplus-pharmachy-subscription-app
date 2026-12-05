import { createHash } from 'node:crypto'
import { isIP } from 'node:net'
import { prisma } from '@/lib/prisma'
import { redis } from '@/lib/redis'

const WINDOW_SECONDS = 10 * 60
const MAX_REQUESTS_PER_WINDOW = 10
const KEY_PREFIX = 'security:otp-send:ip'

export type IpLimitResult =
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number; reason: 'rate_limited' | 'unavailable' }

interface RedisEvalStore {
  eval(script: string, keys: string[], args: Array<string | number>): Promise<unknown>
}

function validIp(value: string | undefined): string | null {
  if (!value) return null
  const candidate = value.trim()
  return isIP(candidate) ? candidate : null
}

/**
 * Best-effort client IP from trusted proxy headers.
 * Prefer Vercel's platform header. For generic XFF, use the right-most valid
 * address so a client-controlled value prepended on the left cannot choose the
 * rate-limit key.
 */
export function getClientIp(headers: Headers): string | null {
  const vercelForwarded = headers.get('x-vercel-forwarded-for')
    ?.split(',')
    .map((value) => validIp(value))
    .find((value): value is string => value !== null)
  if (vercelForwarded) return vercelForwarded

  const forwarded = headers.get('x-forwarded-for')
    ?.split(',')
    .map((value) => validIp(value))
    .filter((value): value is string => value !== null)
  if (forwarded?.length) return forwarded[forwarded.length - 1]

  return validIp(headers.get('x-real-ip') || undefined)
}

function ipKey(ip: string): string {
  const digest = createHash('sha256').update(ip).digest('hex')
  return `${KEY_PREFIX}:${digest}`
}

// The reserved Setting namespace provides a durable fallback without a schema migration.
async function takePostgresSlot(key: string): Promise<[number, number]> {
  const [row] = await prisma.$queryRaw<{ count: number; ttl: number }[]>`
    WITH cleanup AS (
      DELETE FROM "Setting"
      WHERE "key" IN (
        SELECT "key" FROM "Setting"
        WHERE "key" LIKE 'security:otp-send:ip:%' AND "key" <> ${key}
          AND "updatedAt" < CURRENT_TIMESTAMP - INTERVAL '1 day'
          AND (SELECT random()) < 0.01
        LIMIT 100
        FOR UPDATE SKIP LOCKED
      )
    )
    INSERT INTO "Setting" ("id", "key", "value", "updatedAt")
    VALUES (${key}, ${key}, '{"count":1}'::jsonb, CURRENT_TIMESTAMP)
    ON CONFLICT ("key") DO UPDATE
    SET "value" = jsonb_build_object('count',
          CASE WHEN "Setting"."updatedAt" <= CURRENT_TIMESTAMP - make_interval(secs => ${WINDOW_SECONDS}::int)
            THEN 1 ELSE LEAST(("Setting"."value"->>'count')::int + 1, ${MAX_REQUESTS_PER_WINDOW + 1}::int) END),
        "updatedAt" = CASE WHEN "Setting"."updatedAt" <= CURRENT_TIMESTAMP - make_interval(secs => ${WINDOW_SECONDS}::int)
          THEN CURRENT_TIMESTAMP ELSE "Setting"."updatedAt" END
    RETURNING ("value"->>'count')::int AS count,
      GREATEST(1, CEIL(EXTRACT(EPOCH FROM ("updatedAt" + make_interval(secs => ${WINDOW_SECONDS}::int) - CURRENT_TIMESTAMP))))::int AS ttl
  `
  if (!row || !Number.isInteger(row.count) || row.count < 1) throw new Error('Invalid OTP rate-limit state')
  return [row.count, row.ttl]
}

/**
 * Shared fixed-window rate limit. The Lua script makes increment + initial TTL atomic.
 * Production uses PostgreSQL when Redis is unconfigured and fails closed on storage errors.
 */
export async function checkOtpSendIpLimit(
  ip: string | null,
  store: RedisEvalStore | null = redis,
): Promise<IpLimitResult> {
  if (!ip) {
    return process.env.NODE_ENV === 'production'
      ? { allowed: false, retryAfterSeconds: 60, reason: 'unavailable' }
      : { allowed: true }
  }

  if (!store && process.env.NODE_ENV !== 'production') return { allowed: true }

  const script = `
    local count = redis.call('INCR', KEYS[1])
    if count == 1 then
      redis.call('EXPIRE', KEYS[1], ARGV[1])
    end
    local ttl = redis.call('TTL', KEYS[1])
    return { count, ttl }
  `

  try {
    const key = ipKey(ip)
    const result = store
      ? await store.eval(script, [key], [WINDOW_SECONDS]) as [number, number]
      : await takePostgresSlot(key)
    const count = Number(result[0])
    const ttl = Math.max(1, Number(result[1]) || WINDOW_SECONDS)

    return count > MAX_REQUESTS_PER_WINDOW
      ? { allowed: false, retryAfterSeconds: ttl, reason: 'rate_limited' }
      : { allowed: true }
  } catch (error) {
    console.error('OTP per-IP limiter unavailable:', error)
    return process.env.NODE_ENV === 'production'
      ? { allowed: false, retryAfterSeconds: 60, reason: 'unavailable' }
      : { allowed: true }
  }
}
