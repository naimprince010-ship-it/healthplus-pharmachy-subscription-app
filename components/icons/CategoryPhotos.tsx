import Image from 'next/image'
import { resolveCategoryIconKey, type CategoryIconKey } from '@/lib/category-icon-key'

export function CategoryIconByKey({ iconKey, size }: { iconKey: CategoryIconKey | 'serum' | 'oral'; size: number }) {
  return (
    <Image
      src={`/category-photos/${iconKey}.webp`}
      alt=""
      width={size}
      height={size}
      unoptimized
      className="shrink-0 rounded-full object-cover"
    />
  )
}

export function CategoryIcon({ slug, name, size }: { slug?: string | null; name?: string | null; size: number }) {
  const category = `${slug ?? ''} ${name ?? ''}`.toLowerCase()
  const iconKey = /serum/.test(category) ? 'serum'
    : /oral|dental|tooth/.test(category) ? 'oral'
      : resolveCategoryIconKey(slug, name)

  return <CategoryIconByKey iconKey={iconKey} size={size} />
}
