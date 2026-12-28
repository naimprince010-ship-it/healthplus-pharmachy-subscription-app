'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChevronRight, Gift, ShoppingBag } from 'lucide-react'
import { CATEGORY_ICONS } from '@/components/icons/CategoryIcons'
import { CategoryIcon } from '@/components/icons/CategoryPhotos'
import { resolveCategoryIconKey } from '@/lib/category-icon-key'
import { displayCategoryName } from '@/lib/display-category-name'

export function getCategoryIcon(name: string, slug?: string) {
  return CATEGORY_ICONS[resolveCategoryIconKey(slug, name)]
}

interface Category {
  id: string
  name: string
  slug: string
  sidebarLinkUrl: string | null
}

const groups = [
  { label: 'বিউটি', keys: new Set(['makeup', 'skincare', 'hair', 'fragrance', 'body', 'feminine', 'cosmetics']) },
  { label: 'বাজার', keys: new Set(['grocery', 'fresh']) },
]

function SidebarGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="flex min-h-8 items-center bg-store-canvas px-3 text-xs font-semibold leading-[18px] text-purchase-muted">
        {title}
      </h2>
      {children}
    </div>
  )
}

function SidebarLink({ href, label, icon, pathname }: {
  href: string
  label: string
  icon: ReactNode
  pathname: string
}) {
  const current = pathname === href ? 'page' : pathname.startsWith(`${href}/`) ? 'location' : undefined

  return (
    <Link
      prefetch
      href={href}
      aria-current={current}
      className={`relative flex min-h-12 items-center gap-2.5 px-3 py-2 text-sm leading-[22px] ${
        current
          ? 'bg-purchase-soft font-bold text-purchase'
          : 'bg-white font-medium text-store-ink'
      }`}
    >
      {current && <span aria-hidden="true" className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-e-full bg-purchase" />}
      <span className={`sidebar-icon flex size-8 shrink-0 items-center justify-center rounded-lg ${current ? 'bg-white' : 'bg-store-canvas'}`}>
        {icon}
      </span>
      <span className="min-w-0 flex-1 break-words">{label}</span>
      <ChevronRight aria-hidden="true" size={14} className={`sidebar-chevron shrink-0 ${current ? 'text-purchase' : 'text-purchase-muted'}`} />
    </Link>
  )
}

export default function CategorySidebarList({ categories }: { categories: Category[] }) {
  const pathname = usePathname()

  return (
    <nav aria-label="ক্যাটাগরি ও সেবা" className="category-sidebar overflow-hidden rounded-2xl border border-store-line bg-white">
      {groups.map((group) => {
        const items = categories.filter((category) => group.keys.has(resolveCategoryIconKey(category.slug, category.name)))
        if (!items.length) return null

        return (
          <SidebarGroup key={group.label} title={group.label}>
            {items.map((category) => (
              <SidebarLink
                key={category.id}
                pathname={pathname}
                href={category.sidebarLinkUrl || `/category/${category.slug}`}
                label={displayCategoryName(category.name)}
                icon={<CategoryIcon slug={category.slug} name={category.name} size={22} />}
              />
            ))}
          </SidebarGroup>
        )
      })}
      <SidebarGroup title="সেবা">
        <SidebarLink pathname={pathname} href="/flash-sale" label="অফার ও ডিল" icon={<Gift size={18} className="text-purchase" aria-hidden="true" />} />
        <SidebarLink pathname={pathname} href="/orders" label="আমার অর্ডার" icon={<ShoppingBag size={18} className="text-purchase" aria-hidden="true" />} />
      </SidebarGroup>
    </nav>
  )
}
