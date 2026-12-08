import { NextRequest, NextResponse } from 'next/server'
import {
  isFacebookMarketingConfigured,
  runFacebookMarketingJob,
  type FacebookMarketingMode,
} from '@/lib/facebook-marketing'
import { checkBearerSecret } from '@/lib/security/bearer'
import { recordFacebookPostFailure } from '@/lib/facebook-post-alerts'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

function parseMode(searchParams: URLSearchParams): FacebookMarketingMode {
  const m = searchParams.get('mode')?.toLowerCase()
  return m === 'random' || m === 'newest' ? m : 'rotation'
}

/**
 * Vercel Cron: GET /api/cron/facebook-marketing
 * - Authorization: Bearer {CRON_SECRET} (same as other crons in this app)
 * - Query: ?mode=rotation|newest|random (default: rotation). dryRun=1 previews without claiming a slot.
 */
export async function GET(request: NextRequest) {
  const authCheck = checkBearerSecret(request.headers.get('authorization'), process.env.CRON_SECRET)
  if (authCheck !== 'ok') {
    return NextResponse.json(
      { error: authCheck === 'missing-secret' ? 'Cron authentication is not configured' : 'Unauthorized' },
      { status: authCheck === 'missing-secret' ? 503 : 401 }
    )
  }

  const mode = parseMode(request.nextUrl.searchParams)
  const dryRun =
    request.nextUrl.searchParams.get('dryRun') === '1' ||
    request.nextUrl.searchParams.get('dryRun') === 'true'

  const startedAt = new Date()
  try {
    if (!dryRun && !isFacebookMarketingConfigured()) {
      await recordFacebookPostFailure(startedAt, true)
      return NextResponse.json(
        {
          error: 'Not configured',
          hint: 'Set FACEBOOK_PAGE_ID, FACEBOOK_PAGE_ACCESS_TOKEN, and NEXT_PUBLIC_SITE_URL',
        },
        { status: 503 }
      )
    }

    const result = await runFacebookMarketingJob({ mode, dryRun })

    return NextResponse.json(result)
  } catch (error) {
    if (!dryRun) await recordFacebookPostFailure(startedAt)
    const msg = error instanceof Error ? error.message : 'Unknown error'
    console.error('[Cron] Facebook marketing error:', error)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
