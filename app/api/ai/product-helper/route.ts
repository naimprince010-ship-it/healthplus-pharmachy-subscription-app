import { NextRequest, NextResponse } from 'next/server'
import { isOpenAIConfigured } from '@/lib/openai'
import { requireAdmin } from '@/lib/requireAdmin'
import { generateProductContent, productHelperInput, ProductContentOutputError } from '@/lib/ai/generate-product-content'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response
  if (!isOpenAIConfigured()) {
    return NextResponse.json({ error: 'AI is not configured. Please set OPENAI_API_KEY in environment variables.' }, { status: 500 })
  }
  const input = productHelperInput.safeParse(await request.json().catch(() => null))
  if (!input.success) {
    return NextResponse.json({ error: 'Invalid request', details: input.error.flatten().fieldErrors }, { status: 400 })
  }
  try {
    return NextResponse.json(await generateProductContent(input.data))
  } catch (error) {
    const message = error instanceof ProductContentOutputError ? error.message : 'AI generation failed. Please try again.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
