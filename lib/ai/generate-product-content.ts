import { z } from 'zod'
import { defaultModel, getOpenAIClient } from '@/lib/openai'
import { sanitizeAiProductPayload } from '@/lib/ai/product-helper-seo'

export const productHelperInput = z.object({
  productName: z.string().min(1).max(500),
  brandName: z.string().max(200).optional(),
  category: z.string().max(200).optional(),
  language: z.enum(['en', 'bn']).default('en'),
  /** Pack / size line, e.g. 400 g, 100 ml */
  sizeLabel: z.string().max(120).optional(),
  unit: z.string().max(40).optional(),
  productType: z.enum(['GENERAL', 'MEDICINE']).optional(),
  /** Ground truth the model must respect when present */
  existingDescription: z.string().max(12000).optional(),
  contextKeyFeatures: z.string().max(8000).optional(),
  ingredients: z.string().max(8000).optional(),
  contextSpecSummary: z.string().max(8000).optional(),
})

const responseSchema = z.object({
  description: z.string(),
  keyFeatures: z.array(z.string()),
  specsSummary: z.string(),
  seoTitle: z.string(),
  seoDescription: z.string(),
  seoKeywords: z.array(z.string()),
})

function buildPrompts(input: z.infer<typeof productHelperInput>, verifiedNotes: string): { system: string; user: string } {
  const {
    productName,
    brandName,
    category,
    language,
    sizeLabel,
    unit,
    productType,
    existingDescription,
    contextKeyFeatures,
    ingredients,
    contextSpecSummary,
  } = input

  const languageInstruction =
    language === 'bn'
      ? `LANGUAGE: Primary output in natural **Bangla** (বাংলা), matching how Bangladeshi shoppers search — clear, conversational, not stiff translation.
Use **English** where standard in BD retail: brand names, SKUs, mg/ml/g, INCI/chemical names, RX wording, and internationally known product terms.
Do not romanize whole sentences unnecessarily; prefer readable Bangla prose with necessary English loanwords.`
      : `LANGUAGE: Natural **English** suitable for Bangladesh e-commerce (delivery in BD, BDT context where relevant). Still allow Bangla terms in seoKeywords if shoppers use them when searching from Bangladesh.`

  const factualBlock =
    [
      verifiedNotes && `Verified label / supplier facts (data only): ${verifiedNotes}`,
      ingredients && `Listed ingredients / উপাদান (must stay factually aligned; do not contradict): ${ingredients}`,
      contextKeyFeatures && `Existing feature notes (reuse and polish; do not invent conflicting claims): ${contextKeyFeatures}`,
      contextSpecSummary && `Specification notes: ${contextSpecSummary}`,
      existingDescription &&
        `Existing description (preserve facts and tone; rewrite for clarity/SEO — do NOT add unsubstantiated health claims beyond this): ${existingDescription}`,
    ]
      .filter(Boolean)
      .join('\n') || 'No extra factual fields supplied — derive only from Product Name / Brand / Category and general product commonsense.'

  const systemPrompt = `You write product copy and metadata for **Halalzi** (Bangladesh pharmacy, cosmetics & grocery ecommerce).

GOALS (Bangladesh / BD search behaviour):
• Help **Bangla-first and Banglish** shoppers: natural keyword coverage (spoken & typed queries), avoid robotic keyword stuffing.
• **SEO title**: include the exact product identity (brand + product type + variant/pack/size when supplied). Aim ~50–58 characters visually; NEVER exceed ~60 graphemes-equivalent characters; no ALL-CAPS shout, no misleading clickbait.
• **SEO description**: 148–160 characters (strict). One clear benefit + factual hook + subtle trust (authentic / fast delivery) without fake guarantees ("100% cure", "FDA approved" unless present in factual inputs — do NOT invent certifications).
• **SEO keywords**: 6–${language === 'bn' ? '12' : '10'} items — mix Bangladesh-relevant queries: Bangla phrases, informal Banglish/latin spellings shoppers type, plus English/category terms where useful. Prefer specific long-tail phrases over generic one-word stuffing. Dedupe synonyms.
• If **Category** is clearly mismatched versus **Product Name** (example: staples product under "Chocolate"), prioritise correctness from the **product name**: do NOT describe wrong category fiction; optionally add ONE short caveat in specsSummary if category seems wrong ("ক্যাটাগরি যাচাই করুন" / verify category tone) without being rude.

${languageInstruction}

MEDICAL / OTC GUARDRAILS:
• Product type MEDICINE: informational tone only — uses, dosage class suggestions as "যেমন চিকিৎসকের পরামর্শ" framing; NEVER fabricate prescribing text or replace professional advice.

OUTPUT: Reply with ONLY valid JSON:
{
  "description": "string (for product page — 2–4 short sentences)",
  "keyFeatures": ["3–6 bullet-ish lines"],
  "specsSummary": "string — compact factual paragraph (sizes, suitability, usage class)",
  "seoTitle": "string ≤60 chars incl. brand & pack when known",
  "seoDescription": "string 148–160 chars STRICT",
  "seoKeywords": ["keyword1","keyword2",...]
}`

  const userPrompt = `Generate product content.

Product Name: ${productName}
Brand: ${brandName || '(not specified)'}
Category label in admin: ${category || '(unspecified — infer carefully from name)'}
Product record type hint: ${productType || '(unspecified — infer from category & name)'}
${sizeLabel ? `Pack / Size: ${sizeLabel}` : ''}
${unit ? `Unit label: ${unit}` : ''}

FACTUAL CONTEXT (obey strictly when present — do NOT contradict):
${factualBlock}

Quality checks before you answer:
• Title/description match the real product suggested by its name (${productName}); include pack/size in title if provided.
• Description & features coherent with factual context; no hallucinated allergens or medical cure claims unless given.
• Keywords reflect how Bangladesh shoppers find this SKU (Bangla / Banglish / English mix as suitable).
• JSON only — no markdown, no preamble.`

  return { system: systemPrompt, user: userPrompt }
}

export class ProductContentOutputError extends Error {}

export async function generateProductContent(input: z.infer<typeof productHelperInput>, verifiedNotes = '') {
  const { system, user } = buildPrompts(input, verifiedNotes)
  const messages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
    { role: 'system', content: system }, { role: 'user', content: user },
  ]
  for (let attempt = 0; attempt < 2; attempt++) {
    const completion = await getOpenAIClient().chat.completions.create({
      model: defaultModel, messages, response_format: { type: 'json_object' },
      temperature: attempt === 0 ? 0.45 : 0.35,
      max_tokens: input.language === 'bn' ? 2200 : 1100,
    }, { timeout: 60_000, maxRetries: 0 })
    const choice = completion.choices[0]
    if (!choice?.message.content || choice.message.refusal || choice.finish_reason === 'content_filter') {
      throw new ProductContentOutputError('AI returned no usable product content')
    }
    let json: unknown
    try { json = JSON.parse(choice.message.content) } catch { json = null }
    const result = responseSchema.safeParse(json)
    if (result.success && choice.finish_reason !== 'length') {
      const copy = sanitizeAiProductPayload(result.data)
      if (input.language !== 'bn') return copy
      if (/[\u0980-\u09ff]/u.test(copy.description) && copy.keyFeatures.length && copy.specsSummary &&
        copy.seoTitle && copy.seoDescription && copy.seoKeywords.length) return copy
    }
    messages.push({ role: 'assistant', content: choice.message.content }, {
      role: 'user',
      content: 'Return a complete JSON object with all six requested fields in the requested language. Use only supplied or identifiable facts.',
    })
  }
  throw new ProductContentOutputError('AI returned incomplete product content')
}
