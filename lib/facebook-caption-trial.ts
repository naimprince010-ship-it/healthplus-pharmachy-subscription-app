export const captionPatterns = ['product_price', 'skin_need'] as const
export type CaptionPattern = (typeof captionPatterns)[number]
export const captionPatternLabels: Record<CaptionPattern, string> = {
  product_price: 'নাম ও দাম আগে',
  skin_need: 'ক্রেতার প্রয়োজন আগে',
}

// The Bangladesh slot date, not the machine's local calendar. Each arm gets
// seven mornings and seven evenings if all 28 scheduled posts qualify.
const firstDay = Date.UTC(2026, 11, 11)
const dayMs = 86_400_000
export const trialSlots = Array.from({ length: 14 }, (_, day) => {
  const date = new Date(firstDay + day * dayMs).toISOString().slice(0, 10)
  return [date + ':am', date + ':pm']
}).flat()

export function patternForSlot(slot: string): CaptionPattern | undefined {
  const index = trialSlots.indexOf(slot)
  if (index < 0) return undefined
  return captionPatterns[(Math.floor(index / 2) + index % 2) % 2]
}

// Match explicit product words. A question about an unverified benefit or
// skin type can mislead just as easily as a direct claim.
export function buyerNeed(name: string): string | undefined {
  if (/\b(?:remover|brush(?:es)?|applicator|sponge|organizer|holder|empty bottle)\b/i.test(name)) return undefined
  if (/\b(?:dry(?: to)? (?:very )?dry skin|very dry skin|for dry skin)\b/i.test(name) && /cream|moisturi[sz]/i.test(name))
    return 'শুষ্ক ত্বকের জন্য ময়েশ্চারাইজার খুঁজছেন?'
  const needs: [RegExp, string][] = [
    [/\blipstick|\blip (?:colour|color|liner|gloss|tint)/i, 'ঠোঁটের জন্য নতুন শেড খুঁজছেন?'],
    [/\bfoundation\b|\bconcealer\b/i, 'আপনার স্কিন টোনের সঙ্গে মানানসই শেড খুঁজছেন?'],
    [/\bnail (?:polish|colour|color|enamel)\b/i, 'নখের জন্য নতুন রং খুঁজছেন?'],
    [/\bsunscreen|\bsun ?(?:block|stick|cream)\b/i, 'প্রতিদিন ব্যবহারের জন্য সানস্ক্রিন খুঁজছেন?'],
    [/\b(?:face ?wash|facial cleanser|cleanser)\b/i, 'মুখ পরিষ্কার করার জন্য ক্লেনজার খুঁজছেন?'],
    [/\bmoisturi[sz](?:er|ing)|\bface cream\b/i, 'ত্বকের জন্য ময়েশ্চারাইজার খুঁজছেন?'],
    [/\bshampoo\b/i, 'চুল ধোয়ার জন্য শ্যাম্পু খুঁজছেন?'],
    [/\bconditioner\b|\bhair (?:oil|mask|serum)\b/i, 'চুলের যত্নে কী ব্যবহার করবেন ভাবছেন?'],
    [/\bbody lotion\b/i, 'শরীরের যত্নে বডি লোশন খুঁজছেন?'],
    [/\bbody mist\b|\bperfume\b|\beau de (?:parfum|toilette)\b/i, 'নিজের জন্য নতুন সুগন্ধ খুঁজছেন?'],
  ]
  return needs.find(([match]) => match.test(name))?.[1]
}

export function comparablePrice(price: number, anchor: number) {
  return price > 0 && anchor > 0 && Math.abs(price - anchor) <= anchor * 0.2
}

