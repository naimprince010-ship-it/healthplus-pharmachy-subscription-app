import { checkBearerSecret } from '@/lib/security/bearer'
import { runCatalogAutomation } from '@/lib/catalog-automation'
import { revalidatePath } from 'next/cache'
import { invalidateSearchIndex } from '@/lib/search-index'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 90

export async function GET(request: Request) {
  const auth = checkBearerSecret(request.headers.get('authorization'), process.env.CRON_SECRET)
  if (auth !== 'ok') return Response.json({ error: 'Unauthorized' }, { status: auth === 'missing-secret' ? 503 : 401 })
  try {
    const outcome = await runCatalogAutomation(slug => {
      revalidatePath('/products/' + slug)
      invalidateSearchIndex()
    })
    return Response.json({ outcome }, { status: outcome === 'unconfigured' ? 503 : 200 })
  } catch {
    console.error('Catalog automation could not complete its database transaction')
    return Response.json({ error: 'Catalog automation unavailable' }, { status: 503 })
  }
}
