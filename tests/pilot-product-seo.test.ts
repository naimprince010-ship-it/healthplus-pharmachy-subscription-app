import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getPilotProductSeo } from '@/lib/pilot-product-seo'

describe('product SEO pilot', () => {
  it('covers the twenty storefront pilot SKUs and checks the published GTINs', () => {
    const aliases = readFileSync(new URL('../lib/search/product-aliases.ts', import.meta.url), 'utf8')
    const skus = [...aliases.matchAll(/^  \['([0-9]+)'/gm)].map(match => match[1])
    expect(new Set(skus).size).toBe(20)
    for (const sku of skus) {
      const product = getPilotProductSeo('product-' + sku, sku)
      expect(product?.description).toBeTruthy()
      expect(product?.size).toMatch(/^[0-9]+ ml$/)
      if (product?.gtin13) {
        expect(product.gtin13).toBe(sku)
        const checksum = [...product.gtin13].reduce((sum, digit, i) => sum + Number(digit) * (i % 2 ? 3 : 1), 0)
        expect(checksum % 10).toBe(0)
      }
    }
  })

  it('rejects a mismatched supplier SKU and does not assume every SKU is a GTIN', () => {
    expect(getPilotProductSeo('vaseline-8901030913013', '8901030912955')).toBeUndefined()
    expect(getPilotProductSeo('vaseline-8901030913013', '8901030913013')?.gtin13).toBeUndefined()
  })
})
