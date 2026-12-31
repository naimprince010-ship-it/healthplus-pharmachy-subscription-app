import { isFacebookShortLinkClick, readFacebookShortLinks, recordFacebookShortLinkClick } from '@/lib/facebook-short-links'

const responseHeaders = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const link = (await readFacebookShortLinks([code])).get(code)
  if (!link) return new Response(null, { status: 404, headers: responseHeaders })

  if (isFacebookShortLinkClick(request)) {
    try {
      await recordFacebookShortLinkClick(code)
    } catch (error) {
      console.error('Facebook short link click count failed', error)
    }
  }
  return new Response(null, { status: 302, headers: { ...responseHeaders, Location: link.destination } })
}

export const HEAD = GET
