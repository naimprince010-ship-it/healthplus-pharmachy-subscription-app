'use client'

import { useRouter, usePathname, useSearchParams } from 'next/navigation'
const bengaliNumber = new Intl.NumberFormat('bn-BD')

export function CategorySortBar({ totalItems, label = 'items' }: { totalItems: number, label?: string }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const currentSort = searchParams.get('sort') || 'default'

  const handleSortChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const params = new URLSearchParams(searchParams.toString())
    if (e.target.value === 'default') {
      params.delete('sort')
    } else {
      params.set('sort', e.target.value)
    }
    const query = params.toString()
    router.push(query ? `${pathname}?${query}` : pathname)
  }

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-b border-store-line pb-3">
      <div className="text-sm font-semibold text-purchase-hover">
        {bengaliNumber.format(totalItems)}{label.startsWith('টি') ? '' : ' '}{label}
      </div>
      <div className="flex items-center gap-2">
        <label htmlFor="category-sort" className="text-sm font-medium text-purchase-muted">
          সাজান
        </label>
        <select
          id="category-sort"
          value={currentSort}
          onChange={handleSortChange}
          className="min-h-11 cursor-pointer rounded-lg border border-store-line bg-white px-3 text-sm text-purchase-hover"
        >
          <option value="default">ডিফল্ট</option>
          <option value="price_asc">দাম কম থেকে বেশি</option>
          <option value="price_desc">দাম বেশি থেকে কম</option>
          <option value="newest">নতুন পণ্য আগে</option>
        </select>
      </div>
    </div>
  )
}
