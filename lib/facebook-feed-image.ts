import sharp from 'sharp'
import { fetchFacebookProductPhoto } from './facebook-story-image'

const width = 1080
const height = 1350
const white = '#ffffff'
const bootsThumbnail = 'a09735a9-605b-4d54-aa65-267604714eca.png'
const bootsGallery = 'https://cdn.azanwholesale.com/live/public/products/3340/gallery/95f80154-55a0-47e6-9f5c-23bbdee678f4.png'

export async function renderFacebookFeedPhoto(photo: Buffer) {
  const panel = await sharp(photo, { limitInputPixels: 40_000_000 })
    .rotate()
    .flatten({ background: white })
    .resize(960, 1170, { fit: 'contain', background: white })
    .png()
    .toBuffer()

  return sharp({ create: { width, height, channels: 3, background: '#eaf4f1' } })
    .composite([{ input: panel, left: 60, top: 90 }])
    .jpeg({ quality: 93, chromaSubsampling: '4:4:4' })
    .toBuffer()
}

export async function productFeedPhoto(site: string, imageUrl: string, slug: string) {
  if (slug === 'boots-vitamin-c-brightening-body-serum-180ml-5000167332766' && imageUrl.includes(bootsThumbnail)) {
    try {
      const source = new URL('/api/image-proxy', site)
      source.searchParams.set('url', bootsGallery)
      const response = await fetch(source, { redirect: 'error', signal: AbortSignal.timeout(5000) })
      if (response.ok && response.headers.get('content-type')?.startsWith('image/')) {
        return await renderFacebookFeedPhoto(Buffer.from(await response.arrayBuffer()))
      }
    } catch {
      // Use the catalog thumbnail if the supplier gallery is temporarily unavailable.
    }
  }
  return renderFacebookFeedPhoto(await fetchFacebookProductPhoto(site, imageUrl))
}
