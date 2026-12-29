import { requireAdmin } from '@/lib/requireAdmin'
import { automationOptions, automationReady, automationStatus, configureAutomation } from '@/lib/catalog-automation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const access = await requireAdmin()
  if (!access.authorized) return access.response
  return Response.json(await automationStatus(), { headers: { 'Cache-Control': 'no-store' } })
}

export async function PATCH(request: Request) {
  const access = await requireAdmin()
  if (!access.authorized) return access.response
  const options = automationOptions.safeParse(await request.json().catch(() => null))
  if (!options.success) return Response.json({ error: 'দৈনিক সীমা ১ থেকে ২৮৮ দিন।' }, { status: 400 })
  if (options.data.enabled && !automationReady()) {
    return Response.json({ error: 'সার্ভারে OpenAI ও শিডিউলারের সেটিং যাচাই করুন।' }, { status: 503 })
  }
  await configureAutomation(options.data)
  return Response.json(await automationStatus())
}
