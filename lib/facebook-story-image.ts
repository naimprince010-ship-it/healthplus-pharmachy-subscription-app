import path from 'node:path'
import sharp, { type OverlayOptions } from 'sharp'
import { getStorefrontImageUrl } from './image-url'

const width = 1080
const height = 1920
const white = '#ffffff'
const teal = '#08756d'

async function label(text: string, size: number, top: number, maxHeight: number, color: string, script: 'latin' | 'bengali') {
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const rendered = await sharp({
    text: {
      text: '<span foreground="' + color + '">' + escaped + '</span>',
      font: 'Hind Siliguri Semi-Bold ' + size,
      fontfile: path.join(process.cwd(), 'app/fonts/hind-siliguri-600-' + script + '.woff2'),
      width: 920, align: 'centre', wrap: 'word-char', rgba: true,
    },
  }).resize({ width: 920, height: maxHeight, fit: 'inside', withoutEnlargement: true }).png().toBuffer({ resolveWithObject: true })
  return { input: rendered.data, left: Math.round((width - rendered.info.width) / 2), top }
}

export async function renderStoryImage(photo: Buffer, name: string, price: number) {
  const product = await sharp(photo, { limitInputPixels: 40_000_000 })
    .rotate().flatten({ background: white }).resize(900, 900, { fit: 'contain', background: white }).jpeg().toBuffer()
  // Load both storefront font subsets before laying out mixed-script product names.
  const brand = await label('Halalzi.com', 56, 240, 92, teal, 'latin')
  const hint = await label('কিনতে পেজের পোস্টে দেওয়া লিংক দেখুন', 44, 1610, 110, teal, 'bengali')
  const title = await label(name.slice(0, 180), 56, 1270, 180, '#142b2c', 'latin')
  const amount = await label('৳ ' + price.toLocaleString('bn-BD', { maximumFractionDigits: 2 }), 64, 1480, 105, teal, 'bengali')
  const layers: OverlayOptions[] = [brand, { input: product, left: 90, top: 340 }, title, amount, hint]
  return sharp({ create: { width, height, channels: 3, background: white } }).composite(layers).jpeg({ quality: 87 }).toBuffer()
}

export async function fetchFacebookProductPhoto(site: string, imageUrl: string) {
  const source = getStorefrontImageUrl(imageUrl)
  if (!source) throw new Error('Missing catalog image')
  // Use the same public image service and allowed sources as the product page.
  const url = new URL('/_next/image', site)
  url.search = new URLSearchParams({ url: source, w: '1080', q: '75' }).toString()
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(12_000) })
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) throw new Error('Catalog image unavailable')
  return Buffer.from(await response.arrayBuffer())
}

export async function productStoryPhoto(site: string, imageUrl: string, name: string, price: number) {
  return renderStoryImage(await fetchFacebookProductPhoto(site, imageUrl), name, price)
}
