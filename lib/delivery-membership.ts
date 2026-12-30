export const DELIVERY_MEMBERSHIP = {
  name: 'Halalzi Monthly Delivery',
  price: 99,
  durationDays: 30,
} as const

export function getMembershipBkashNumber() {
  const number = process.env.MEMBERSHIP_BKASH_NUMBER?.trim()
  return number && /^01[3-9]\d{8}$/.test(number) ? number : null
}
