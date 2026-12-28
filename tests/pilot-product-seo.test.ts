import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getPilotProductSeo } from '@/lib/pilot-product-seo'
import { catalogBatchSeo } from '@/lib/product-seo-catalog-batches'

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

  it('keeps the sizes of the new Pond’s listings distinct and records the exact MARS shade', () => {
    expect(getPilotProductSeo('ponds-8909106027879', null)?.size).toBe('25 ml')
    expect(getPilotProductSeo('ponds-8909106027886', null)?.size).toBe('50 ml')
    expect(getPilotProductSeo('ponds-8909106027893', null)?.size).toBe('100 ml')
    expect(getPilotProductSeo('mars-8904386106641', null)?.description).toContain('০৭ Majestic Mambo')
  })

  it('resolves all sixty category candidates without treating their SKUs as GTINs', () => {
    expect(Object.keys(catalogBatchSeo)).toHaveLength(60)
    for (const [sku, entry] of Object.entries(catalogBatchSeo)) {
      expect(getPilotProductSeo('product-' + sku, sku)).toEqual(entry)
      expect(entry.description).toMatch(/[\u0980-\u09FF]/)
      expect(entry).not.toHaveProperty('gtin13')
    }
    expect(getPilotProductSeo('neutrogena-086800287926', '086800287926')?.description).toContain('SPF45')
    expect(getPilotProductSeo('minimalist-8906128100184', '8906128100184')?.description).toContain('0.3%')
  })
})
