'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Upload, X, Sparkles, Plus, Trash2 } from 'lucide-react'
import { resolveMediaUrl } from '@/lib/media-url'

interface Category {
  id: string
  name: string
  isMedicineCategory?: boolean
}

interface Manufacturer {
  id: string
  name: string
  slug: string
}

interface Product {
  id: string
  type: 'MEDICINE' | 'GENERAL'
  name: string
  slug: string
  brandName: string | null
  genericName?: string | null
  description: string | null
  categoryId: string
  manufacturerId: string | null
  mrp: number | null
  sellingPrice: number
  purchasePrice: number | null
  discountPercentage: number | null
  stockQuantity: number
  minStockAlert: number | null
  unit: string
  imageUrl: string | null
  imagePath: string | null
  seoTitle: string | null
  seoDescription: string | null
  seoKeywords: string | null
  searchAliases?: string[]
  canonicalUrl: string | null
  isFeatured: boolean
  isActive: boolean
  excludeFromMembershipDiscount: boolean
  sizeLabel: string | null
  keyFeatures: string | null
  specSummary: string | null
  ingredients: string | null
  isFlashSale: boolean
  flashSalePrice: number | null
  flashSaleStart: Date | null
  flashSaleEnd: Date | null
  variants?: ProductVariant[]
  medicine?: { genericName: string | null }
}

interface ProductVariant {
  id: string
  variantName: string
  unitLabel: string | null
  sizeLabel: string | null
  mrp: number | null
  sellingPrice: number
  discountPercentage: number | null
  stockQuantity: number
  isDefault: boolean
  isActive: boolean
  sortOrder: number
}

export default function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter()
  const [productId, setProductId] = useState<string>('')
  const [categories, setCategories] = useState<Category[]>([])
  const [manufacturers, setManufacturers] = useState<Manufacturer[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [searchAliasesEdited, setSearchAliasesEdited] = useState(false)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState('')
  const [aiLanguage, setAiLanguage] = useState<'en' | 'bn'>('en')
  const [variants, setVariants] = useState<ProductVariant[]>([])
  const [variantSaving, setVariantSaving] = useState(false)
  /** MEDICINE vs GENERAL — sent to AI for OTC/compliance-aware tone */
  const productTypeRef = useRef<'MEDICINE' | 'GENERAL' | null>(null)

  const [formData, setFormData] = useState({
    name: '',
    slug: '',
    brandName: '',
    genericName: '',
    description: '',
    categoryId: '',
    manufacturerId: '',
    mrp: '',
    sellingPrice: '',
    purchasePrice: '',
    discountPercentage: '',
    stockQuantity: '0',
    minStockAlert: '',
    unit: 'pcs',
    imageUrl: '',
    imagePath: '',
    seoTitle: '',
    seoDescription: '',
    seoKeywords: '',
    searchAliases: '',
    canonicalUrl: '',
    isFeatured: false,
    isActive: true,
    excludeFromMembershipDiscount: false,
    sizeLabel: '',
    keyFeatures: '',
    specSummary: '',
    ingredients: '',
    isFlashSale: false,
    flashSalePrice: '',
    flashSaleStart: '',
    flashSaleEnd: '',
  })

  useEffect(() => {
    const loadData = async () => {
      const resolvedParams = await params
      setProductId(resolvedParams.id)
      await Promise.all([fetchProduct(resolvedParams.id), fetchCategories(), fetchManufacturers(), fetchVariants(resolvedParams.id)])
    }
    loadData()
  }, [])

  const fetchVariants = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/products/${id}/variants`)
      const data = await res.json()
      if (res.ok) {
        setVariants(data.variants || [])
      }
    } catch (error) {
      console.error('Failed to fetch variants:', error)
    }
  }

  const handleAddVariant = async () => {
    if (!productId) return
    setVariantSaving(true)
    try {
      const res = await fetch(`/api/admin/products/${productId}/variants`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          variantName: 'New Variant',
          sellingPrice: formData.sellingPrice || '0',
          mrp: formData.mrp || null,
          stockQuantity: '0',
          sortOrder: variants.length,
        }),
      })
      if (res.ok) {
        await fetchVariants(productId)
      }
    } catch (error) {
      console.error('Failed to add variant:', error)
    } finally {
      setVariantSaving(false)
    }
  }

  const handleUpdateVariant = async (variant: ProductVariant) => {
    setVariantSaving(true)
    try {
      const res = await fetch(`/api/admin/products/${productId}/variants`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          variantId: variant.id,
          variantName: variant.variantName,
          unitLabel: variant.unitLabel,
          sizeLabel: variant.sizeLabel,
          mrp: variant.mrp,
          sellingPrice: variant.sellingPrice,
          discountPercentage: variant.discountPercentage,
          stockQuantity: variant.stockQuantity,
          isDefault: variant.isDefault,
          isActive: variant.isActive,
          sortOrder: variant.sortOrder,
        }),
      })
      if (res.ok) {
        await fetchVariants(productId)
      }
    } catch (error) {
      console.error('Failed to update variant:', error)
    } finally {
      setVariantSaving(false)
    }
  }

  const handleDeleteVariant = async (variantId: string) => {
    if (!confirm('Are you sure you want to delete this variant?')) return
    setVariantSaving(true)
    try {
      const res = await fetch(`/api/admin/products/${productId}/variants?variantId=${variantId}`, {
        method: 'DELETE',
      })
      if (res.ok) {
        await fetchVariants(productId)
      }
    } catch (error) {
      console.error('Failed to delete variant:', error)
    } finally {
      setVariantSaving(false)
    }
  }

  const updateVariantField = (variantId: string, field: keyof ProductVariant, value: any) => {
    setVariants(prev => prev.map(v =>
      v.id === variantId ? { ...v, [field]: value } : v
    ))
  }

  const fetchProduct = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/products/${id}`)
      const data = await res.json()

      if (res.ok) {
        const product: Product = data.product
        productTypeRef.current = product.type
        setFormData({
          name: product.name,
          slug: product.slug,
          brandName: product.brandName || '',
          genericName: product.medicine?.genericName || '',
          description: product.description || '',
          categoryId: product.categoryId,
          manufacturerId: product.manufacturerId || '',
          mrp: product.mrp?.toString() || '',
          sellingPrice: product.sellingPrice.toString(),
          purchasePrice: product.purchasePrice?.toString() || '',
          discountPercentage: product.discountPercentage?.toString() || '',
          stockQuantity: product.stockQuantity.toString(),
          minStockAlert: product.minStockAlert?.toString() || '',
          unit: product.unit,
          imageUrl: product.imageUrl || '',
          imagePath: product.imagePath || '',
          seoTitle: product.seoTitle || '',
          seoDescription: product.seoDescription || '',
          seoKeywords: product.seoKeywords || '',
          searchAliases: product.searchAliases?.join('\n') || '',
          canonicalUrl: product.canonicalUrl || '',
          isFeatured: product.isFeatured,
          isActive: product.isActive,
          excludeFromMembershipDiscount: product.excludeFromMembershipDiscount,
          sizeLabel: product.sizeLabel || '',
          keyFeatures: product.keyFeatures || '',
          specSummary: product.specSummary || '',
          ingredients: product.ingredients || '',
          isFlashSale: product.isFlashSale,
          flashSalePrice: product.flashSalePrice?.toString() || '',
          flashSaleStart: product.flashSaleStart ? new Date(product.flashSaleStart).toISOString().slice(0, 16) : '',
          flashSaleEnd: product.flashSaleEnd ? new Date(product.flashSaleEnd).toISOString().slice(0, 16) : '',
        })
      } else {
        setError('Product not found')
      }
    } catch (error) {
      setError('Failed to load product')
    } finally {
      setLoading(false)
    }
  }

  const fetchCategories = async () => {
    try {
      const res = await fetch('/api/admin/categories')
      const data = await res.json()
      if (res.ok) {
        setCategories(data.categories || [])
      }
    } catch (error) {
      console.error('Failed to fetch categories:', error)
    }
  }

  const fetchManufacturers = async () => {
    try {
      // Fetch all manufacturers (limit=1000) to ensure all are available for search
      const res = await fetch('/api/admin/manufacturers?limit=1000')
      const data = await res.json()
      if (res.ok) {
        setManufacturers(data.manufacturers || [])
      }
    } catch (error) {
      console.error('Failed to fetch manufacturers:', error)
    }
  }

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setUploading(true)
    setError('')

    try {
      const formData = new FormData()
      formData.append('file', file)

      const res = await fetch('/api/admin/uploads/product-image', {
        method: 'POST',
        body: formData,
      })

      const data = await res.json()

      if (res.ok) {
        setFormData((prev) => ({
          ...prev,
          imageUrl: data.imageUrl,
          imagePath: data.imagePath,
        }))
      } else {
        setError(data.error || 'Failed to upload image')
      }
    } catch (error) {
      setError('Failed to upload image')
    } finally {
      setUploading(false)
    }
  }

  const handleRemoveImage = () => {
    setFormData((prev) => ({
      ...prev,
      imageUrl: '',
      imagePath: '',
    }))
  }

  const handleAIGenerate = async () => {
    if (!formData.name) {
      setAiError('Please enter a product name first')
      return
    }

    setAiLoading(true)
    setAiError('')

    try {
      const res = await fetch('/api/ai/product-helper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productName: formData.name,
          brandName: formData.brandName || undefined,
          category: categories.find((c) => c.id === formData.categoryId)?.name || undefined,
          language: aiLanguage,
          sizeLabel: formData.sizeLabel.trim() || undefined,
          unit: formData.unit || undefined,
          productType: productTypeRef.current ?? undefined,
          existingDescription: formData.description.trim() || undefined,
          contextKeyFeatures: formData.keyFeatures.trim() || undefined,
          ingredients: formData.ingredients.trim() || undefined,
          contextSpecSummary: formData.specSummary.trim() || undefined,
        }),
      })

      const data = await res.json()

      if (res.ok) {
        setFormData(prev => ({
          ...prev,
          description: data.description || prev.description,
          keyFeatures: data.keyFeatures?.join('\n') || prev.keyFeatures,
          specSummary: data.specsSummary || prev.specSummary,
          seoTitle: data.seoTitle || prev.seoTitle,
          seoDescription: data.seoDescription || prev.seoDescription,
          seoKeywords: data.seoKeywords?.join(', ') || prev.seoKeywords,
        }))
        setAiError('')
      } else {
        setAiError(data.error || 'AI generation failed')
      }
    } catch (error) {
      setAiError('AI generation failed. Please try again.')
    } finally {
      setAiLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')

    try {
      const payload = {
        name: formData.name,
        slug: formData.slug,
        brandName: formData.brandName || undefined,
        genericName: formData.genericName || undefined,
        description: formData.description || undefined,
        categoryId: formData.categoryId,
        manufacturerId: formData.manufacturerId || null,
        mrp: formData.mrp ? parseFloat(formData.mrp) : undefined,
        sellingPrice: parseFloat(formData.sellingPrice),
        purchasePrice: formData.purchasePrice ? parseFloat(formData.purchasePrice) : undefined,
        discountPercentage: formData.discountPercentage ? parseFloat(formData.discountPercentage) : undefined,
        stockQuantity: parseInt(formData.stockQuantity),
        minStockAlert: formData.minStockAlert ? parseInt(formData.minStockAlert) : undefined,
        unit: formData.unit,
        imageUrl: formData.imageUrl || undefined,
        imagePath: formData.imagePath || undefined,
        seoTitle: formData.seoTitle || undefined,
        seoDescription: formData.seoDescription || undefined,
        seoKeywords: formData.seoKeywords || undefined,
        searchAliases: searchAliasesEdited
          ? formData.searchAliases.split(/\r?\n/).map(alias => alias.trim()).filter(Boolean)
          : undefined,
        isFeatured: formData.isFeatured,
        isActive: formData.isActive,
        excludeFromMembershipDiscount: formData.excludeFromMembershipDiscount,
        sizeLabel: formData.sizeLabel || undefined,
        keyFeatures: formData.keyFeatures || undefined,
        specSummary: formData.specSummary || undefined,
        ingredients: formData.ingredients || undefined,
        isFlashSale: formData.isFlashSale,
        flashSalePrice: formData.flashSalePrice ? parseFloat(formData.flashSalePrice) : undefined,
        flashSaleStart: formData.flashSaleStart ? new Date(formData.flashSaleStart).toISOString() : undefined,
        flashSaleEnd: formData.flashSaleEnd ? new Date(formData.flashSaleEnd).toISOString() : undefined,
      }

      const res = await fetch(`/api/admin/products/${productId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = await res.json()

      if (res.ok) {
        router.push('/admin/products')
      } else {
        setError(data.details?.searchAliases?.[0] || data.error || 'Failed to update product')
      }
    } catch (error) {
      setError('Failed to update product')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-gray-500">Loading...</div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link
          href="/admin/products"
          className="rounded-lg border border-gray-300 p-2 transition-colors hover:bg-gray-50"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Edit Product</h1>
          <p className="mt-2 text-sm text-gray-600">
            Update product information
          </p>
          <p className="mt-1 text-sm text-amber-600">
            💊 For medicines, please use <Link href="/admin/medicines" className="font-semibold underline">Admin → Medicines</Link>
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 p-4 text-sm text-red-600">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold text-gray-900">Basic Information</h2>
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-gray-700">
                Category <span className="text-red-500">*</span>
              </label>
              <select
                value={formData.categoryId}
                onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                required
              >
                <option value="">Select a category</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
              {formData.categoryId && (
                <div className="mt-2">
                  <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${categories.find(c => c.id === formData.categoryId)?.isMedicineCategory
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-green-100 text-green-800'
                    }`}>
                    Type: {categories.find(c => c.id === formData.categoryId)?.isMedicineCategory ? 'Medicine' : 'General Product'}
                  </span>
                  <p className="mt-1 text-xs text-gray-500">
                    Product type is automatically set based on category
                  </p>
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">
                Product Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">
                Slug <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData.slug}
                onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">
                Brand Name
              </label>
              <input
                type="text"
                value={formData.brandName}
                onChange={(e) => setFormData({ ...formData, brandName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">
                Generic Name
              </label>
              <input
                type="text"
                value={formData.genericName}
                onChange={(e) => setFormData({ ...formData, genericName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                placeholder="e.g. Paracetamol"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">
                Manufacturer
              </label>
              <select
                value={formData.manufacturerId}
                onChange={(e) => setFormData({ ...formData, manufacturerId: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                <option value="">Select a manufacturer</option>
                {manufacturers.map((mfr) => (
                  <option key={mfr.id} value={mfr.id}>
                    {mfr.name}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-gray-500">
                Link to a manufacturer for clickable manufacturer links on product page
              </p>
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700">
                Description
              </label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                rows={4}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>
        </div>

        {/* AI Assistant Section */}
        <div className="rounded-lg border-2 border-purple-200 bg-gradient-to-r from-purple-50 to-pink-50 p-6">
          <div className="mb-4 flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-purple-600" />
            <h2 className="text-lg font-semibold text-gray-900">AI Assistant</h2>
            <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-700">
              Beta
            </span>
          </div>

          <p className="mb-4 text-sm text-gray-600">
            Let AI regenerate product descriptions, features, specifications, and SEO content.
          </p>

          {aiError && (
            <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">
              {aiError}
            </div>
          )}

          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Language
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setAiLanguage('en')}
                    className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${aiLanguage === 'en'
                        ? 'bg-purple-600 text-white'
                        : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
                      }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiLanguage('bn')}
                    className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${aiLanguage === 'bn'
                        ? 'bg-purple-600 text-white'
                        : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
                      }`}
                  >
                    বাংলা (Bangla)
                  </button>
                </div>
              </div>

              <div className="flex-1">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Regenerate Content
                </label>
                <button
                  type="button"
                  onClick={handleAIGenerate}
                  disabled={aiLoading || !formData.name}
                  className="flex items-center gap-2 rounded-lg bg-purple-600 px-6 py-2 text-sm font-semibold text-white transition-colors hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Sparkles className="h-4 w-4" />
                  {aiLoading ? 'Generating...' : 'Regenerate with AI'}
                </button>
              </div>
            </div>

            <Link href="/admin/products/content" target="_blank" rel="noopener" className="inline-block text-sm font-medium text-purple-800 underline underline-offset-2">
              একসঙ্গে ৫০টি পর্যন্ত পণ্যের বাংলা খসড়া তৈরি করুন ↗
            </Link>

            <div className="rounded-lg bg-purple-100 p-3">
              <p className="text-xs text-purple-800">
                <strong>Tip:</strong> AI uses name, category, brand, size/unit, and any text you already filled (description, features, ingredients, specs) for Bangladesh-focused SEO—fix wrong category before regenerating.
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold text-gray-900">Pricing & Stock</h2>
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-gray-700">
                MRP (Maximum Retail Price)
              </label>
              <input
                type="number"
                step="0.01"
                value={formData.mrp}
                onChange={(e) => setFormData({ ...formData, mrp: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">
                Selling Price <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                step="0.01"
                value={formData.sellingPrice}
                onChange={(e) => setFormData({ ...formData, sellingPrice: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">
                Purchase Price (Cost)
              </label>
              <input
                type="number"
                step="0.01"
                value={formData.purchasePrice}
                onChange={(e) => setFormData({ ...formData, purchasePrice: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                placeholder="Cost price (not shown to customers)"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">
                Discount (%)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={formData.discountPercentage}
                onChange={(e) => setFormData({ ...formData, discountPercentage: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                placeholder="0-100"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">
                Stock Quantity <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                value={formData.stockQuantity}
                onChange={(e) => setFormData({ ...formData, stockQuantity: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">
                Low Stock Alert Threshold
              </label>
              <input
                type="number"
                value={formData.minStockAlert}
                onChange={(e) => setFormData({ ...formData, minStockAlert: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">
                Unit
              </label>
              <input
                type="text"
                value={formData.unit}
                onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">
                Size Label (e.g., 100ml, 50g)
              </label>
              <input
                type="text"
                value={formData.sizeLabel}
                onChange={(e) => setFormData({ ...formData, sizeLabel: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold text-gray-900">Product Image</h2>
          <div className="space-y-4">
            {formData.imageUrl ? (
              <div className="relative inline-block">
                <img
                  src={resolveMediaUrl(formData.imageUrl) || formData.imageUrl}
                  alt="Product"
                  className="h-48 w-48 rounded-lg object-cover"
                />
                <button
                  type="button"
                  onClick={handleRemoveImage}
                  className="absolute -right-2 -top-2 rounded-full bg-red-500 p-1 text-white hover:bg-red-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-4">
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50">
                  <Upload className="h-4 w-4" />
                  {uploading ? 'Uploading...' : 'Upload Image'}
                  <input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    onChange={handleImageUpload}
                    className="hidden"
                    disabled={uploading}
                  />
                </label>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold text-gray-900">Additional Details</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">
                Key Features
              </label>
              <textarea
                value={formData.keyFeatures}
                onChange={(e) => setFormData({ ...formData, keyFeatures: e.target.value })}
                rows={3}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                placeholder="প্রতিটি লাইনে একটি বৈশিষ্ট্য। শিরোনাম ও বিবরণের জন্য: শিরোনাম — বিবরণ বা শিরোনাম | বিবরণ"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">
                Ingredients (উপাদান) — এক লাইনে একটি, বা কমা দিয়ে
              </label>
              <textarea
                value={formData.ingredients}
                onChange={(e) => setFormData({ ...formData, ingredients: e.target.value })}
                rows={3}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                placeholder={'যেমন: নিম পাতা\nটুলসি\nঅ্যালোভেরা'}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">
                Specifications Summary
              </label>
              <textarea
                value={formData.specSummary}
                onChange={(e) => setFormData({ ...formData, specSummary: e.target.value })}
                rows={3}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                placeholder="Enter specifications"
              />
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold text-gray-900">SEO Settings</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">
                SEO Title
              </label>
              <input
                type="text"
                value={formData.seoTitle}
                onChange={(e) => setFormData({ ...formData, seoTitle: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">
                SEO Description
              </label>
              <textarea
                value={formData.seoDescription}
                onChange={(e) => setFormData({ ...formData, seoDescription: e.target.value })}
                rows={3}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">
                SEO Keywords (comma separated)
              </label>
              <input
                type="text"
                value={formData.seoKeywords}
                onChange={(e) => setFormData({ ...formData, seoKeywords: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label htmlFor="product-search-aliases" className="block text-sm font-medium text-gray-700">
                বিকল্প সার্চ নাম
              </label>
              <textarea
                id="product-search-aliases"
                aria-describedby="product-search-aliases-help"
                rows={4}
                value={formData.searchAliases}
                onChange={(e) => {
                  setSearchAliasesEdited(true)
                  setFormData({ ...formData, searchAliases: e.target.value })
                }}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <p id="product-search-aliases-help" className="mt-1 text-xs text-gray-500">
                প্রতি লাইনে একটি নাম লিখুন। সর্বোচ্চ ২০টি নাম। একই পণ্যের অন্য সাইজ বা শেড থাকলে নামের সঙ্গে সাইজ বা শেড দিন।
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">
                Canonical URL
              </label>
              <input
                type="text"
                value={formData.canonicalUrl}
                onChange={(e) => setFormData({ ...formData, canonicalUrl: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                placeholder="Leave empty to use /products/[slug]"
              />
              <p className="mt-1 text-xs text-gray-500">
                Optional. If empty, will default to /products/[slug]
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold text-gray-900">Settings</h2>
          <div className="space-y-4">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={formData.isFeatured}
                onChange={(e) => setFormData({ ...formData, isFeatured: e.target.checked })}
                className="h-4 w-4 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span className="text-sm text-gray-700">Featured Product</span>
            </label>

            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={formData.isActive}
                onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                className="h-4 w-4 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span className="text-sm text-gray-700">Active (Published)</span>
            </label>

            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={formData.excludeFromMembershipDiscount}
                onChange={(e) => setFormData({ ...formData, excludeFromMembershipDiscount: e.target.checked })}
                className="h-4 w-4 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span className="text-sm text-gray-700">Exclude from Membership Discount</span>
            </label>
          </div>
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold text-gray-900">⚡ Flash Sale Settings</h2>
          <div className="space-y-4">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={formData.isFlashSale}
                onChange={(e) => setFormData({ ...formData, isFlashSale: e.target.checked })}
                className="h-4 w-4 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              />
              <span className="text-sm font-medium text-gray-700">Enable Flash Sale</span>
            </label>

            {formData.isFlashSale && (
              <div className="grid gap-4 md:grid-cols-3 pl-6 border-l-2 border-teal-200">
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Flash Sale Price <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={formData.flashSalePrice}
                    onChange={(e) => setFormData({ ...formData, flashSalePrice: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    required={formData.isFlashSale}
                  />
                  <p className="mt-1 text-xs text-gray-500">
                    Must be less than selling price (৳{formData.sellingPrice || '0'})
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Start Date & Time <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    value={formData.flashSaleStart}
                    onChange={(e) => setFormData({ ...formData, flashSaleStart: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    required={formData.isFlashSale}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    End Date & Time <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    value={formData.flashSaleEnd}
                    onChange={(e) => setFormData({ ...formData, flashSaleEnd: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    required={formData.isFlashSale}
                  />
                </div>

                <div className="md:col-span-3 bg-teal-50 border border-teal-200 rounded-lg p-3">
                  <p className="text-sm text-teal-800">
                    💡 <strong>Tip:</strong> Flash sale products will appear on the <a href="/flash-sale" target="_blank" className="underline font-semibold">/flash-sale</a> page with countdown timer and discount badges.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">📦 Product Variants</h2>
            <button
              type="button"
              onClick={handleAddVariant}
              disabled={!productId || variantSaving}
              className="flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-teal-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Add Variant
            </button>
          </div>

          <p className="text-sm text-gray-600 mb-4">
            Add variants like different pack sizes (10&apos;s Strip, 250&apos;s pack) or sizes (50ml, 100ml). Each variant can have its own price and stock.
          </p>

          {variants.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              No variants added yet. Click &quot;Add Variant&quot; to create one.
            </div>
          ) : (
            <div className="space-y-4">
              {variants.map((variant, index) => (
                <div key={variant.id} className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <div className="grid gap-4 md:grid-cols-6">
                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Variant Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={variant.variantName}
                        onChange={(e) => updateVariantField(variant.id, 'variantName', e.target.value)}
                        onBlur={() => handleUpdateVariant(variant)}
                        placeholder="e.g., 10's Strip, 50ml"
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        MRP
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={variant.mrp || ''}
                        onChange={(e) => updateVariantField(variant.id, 'mrp', e.target.value ? parseFloat(e.target.value) : null)}
                        onBlur={() => handleUpdateVariant(variant)}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Selling Price <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={variant.sellingPrice}
                        onChange={(e) => updateVariantField(variant.id, 'sellingPrice', parseFloat(e.target.value) || 0)}
                        onBlur={() => handleUpdateVariant(variant)}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Stock
                      </label>
                      <input
                        type="number"
                        value={variant.stockQuantity}
                        onChange={(e) => updateVariantField(variant.id, 'stockQuantity', parseInt(e.target.value) || 0)}
                        onBlur={() => handleUpdateVariant(variant)}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                    </div>

                    <div className="flex items-end gap-2">
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={variant.isDefault}
                          onChange={(e) => {
                            updateVariantField(variant.id, 'isDefault', e.target.checked)
                            handleUpdateVariant({ ...variant, isDefault: e.target.checked })
                          }}
                          className="h-4 w-4 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                        />
                        <span className="text-xs text-gray-700">Default</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => handleDeleteVariant(variant.id)}
                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="Delete variant"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-3 mt-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Unit Label (shown after price)
                      </label>
                      <input
                        type="text"
                        value={variant.unitLabel || ''}
                        onChange={(e) => updateVariantField(variant.id, 'unitLabel', e.target.value)}
                        onBlur={() => handleUpdateVariant(variant)}
                        placeholder="e.g., /10's Strip, /50ml"
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Discount %
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={variant.discountPercentage || ''}
                        onChange={(e) => updateVariantField(variant.id, 'discountPercentage', e.target.value ? parseFloat(e.target.value) : null)}
                        onBlur={() => handleUpdateVariant(variant)}
                        placeholder="0-100"
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                    </div>

                    <div className="flex items-end">
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={variant.isActive}
                          onChange={(e) => {
                            updateVariantField(variant.id, 'isActive', e.target.checked)
                            handleUpdateVariant({ ...variant, isActive: e.target.checked })
                          }}
                          className="h-4 w-4 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                        />
                        <span className="text-xs text-gray-700">Active</span>
                      </label>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="mt-4 bg-blue-50 border border-blue-200 rounded-lg p-3">
            <p className="text-xs text-blue-800">
              💡 <strong>Tip:</strong> Variants will appear as a dropdown on the product detail page. The &quot;Default&quot; variant will be pre-selected. Each variant can have its own price and stock level.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-4">
          <Link
            href="/admin/products"
            className="rounded-lg border border-gray-300 px-6 py-2 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-teal-600 px-6 py-2 text-sm font-semibold text-white transition-colors hover:bg-teal-700 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  )
}
