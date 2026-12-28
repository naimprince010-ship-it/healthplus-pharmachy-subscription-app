import { prisma } from '@/lib/prisma'
import { facebookHourlySlot } from './facebook-rotation'

export const facebookAlertPrefix = 'facebook-post-alert:'

export async function recordFacebookPostFailure(startedAt: Date, configurationMissing = false) {
  const key = facebookAlertPrefix + facebookHourlySlot(startedAt).key
  const value = configurationMissing ? 'configuration' : 'publication'
  try {
    await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
  } catch {
    console.error('[Facebook] Could not record the admin alert')
  }
}
