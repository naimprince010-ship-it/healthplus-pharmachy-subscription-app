import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCurrency(amount: number): string {
  return `৳${amount.toFixed(2)}`
}

export function formatDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toLocaleDateString('en-BD', { 
    year: 'numeric', 
    month: 'long', 
    day: 'numeric' 
  })
}

export function generateOrderNumber(): string {
  const timestamp = Date.now().toString(36)
  const bytes = crypto.getRandomValues(new Uint8Array(4))
  const random = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `ORD-${timestamp}-${random}`.toUpperCase()
}

export function calculateDiscount(price: number, discountPercent: number): number {
  return price * (discountPercent / 100)
}

export function applyMembershipDiscount(total: number, hasMembership: boolean): number {
  if (!hasMembership) return total
  return total - calculateDiscount(total, 10)
}

export function isValidPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s-]/g, '').trim()
  const phoneRegex = /^(?:\+?8801|01|1)[3-9]\d{8}$/
  return phoneRegex.test(cleaned)
}

export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(email)
}

/**
 * Normalize Bangladeshi phone number to international format (+8801XXXXXXXXX)
 * Accepts: 01712345678, 8801712345678, +8801712345678
 * Returns: +8801712345678 or throws error if invalid
 */
export function normalizeBDPhone(phone: string): string {
  const cleaned = phone.replace(/[\s-]/g, '').trim()
  
  if (!isValidPhone(cleaned)) {
    throw new Error('Invalid phone number format. Use 01XXXXXXXXX, 8801XXXXXXXXX, or +8801XXXXXXXXX')
  }
  
  if (cleaned.startsWith('+880')) {
    return cleaned
  } else if (cleaned.startsWith('880')) {
    return `+${cleaned}`
  } else if (cleaned.startsWith('01')) {
    return `+88${cleaned}`
  } else if (cleaned.startsWith('1')) {
    return `+880${cleaned}`
  }
  
  throw new Error('Invalid phone number format')
}
