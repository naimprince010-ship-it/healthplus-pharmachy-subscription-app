import { MessageCircle } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import CategorySidebarList from './CategorySidebarList'
import { GROCERY_CATEGORY_SLUG, isGroceryShopEnabled, isHomeCategoryVisible, isMedicineShopEnabled } from '@/lib/site-features'

export default async function LeftCategorySidebar() {
  const categories = await prisma.category.findMany({
    where: { showInSidebar: true, isActive: true },
    orderBy: { sidebarOrder: 'asc' },
    select: { id: true, name: true, slug: true, sidebarLinkUrl: true, isMedicineCategory: true },
  })
  const navCategories = categories.filter((category) => {
    if (!isHomeCategoryVisible(category.slug)) return false
    if (!isMedicineShopEnabled() && category.isMedicineCategory) return false
    if (!isGroceryShopEnabled() && category.slug === GROCERY_CATEGORY_SLUG) return false
    return true
  })
  const whatsapp = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? '').replace(/\D/g, '')
  return <div className="w-full space-y-4">
    <CategorySidebarList categories={navCategories} />
    {whatsapp && <a href={`https://api.whatsapp.com/send?phone=${whatsapp}`} target="_blank" rel="noreferrer" className="block rounded-2xl bg-purchase p-4 text-white shadow-sm">
      <MessageCircle className="mb-2 h-6 w-6" /><p className="font-bold">স্কিন টাইপ জানেন না?</p><p className="mt-1 text-sm text-white">WhatsApp-এ ছবি পাঠান</p>
    </a>}
  </div>
}
