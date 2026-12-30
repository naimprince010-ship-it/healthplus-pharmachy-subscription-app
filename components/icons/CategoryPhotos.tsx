import Image from 'next/image'
import { resolveCategoryIconKey, type CategoryIconKey } from '@/lib/category-icon-key'

export function CategoryIconByKey({ iconKey, size }: { iconKey: CategoryIconKey | 'serum' | 'oral' | 'health-beauty' | 'eye-care' | 'sexual-wellness' | 'items-for-mom' | 'mom-and-kids'; size: number }) {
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

export function resolveCategoryPhotoKey(slug?: string | null, name?: string | null) {
  const category = `${slug ?? ''} ${name ?? ''}`.toLowerCase()
  const normalized = category.replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ')
  return /health (?:and )?beauty/.test(normalized) ? 'health-beauty'
    : /eye care/.test(normalized) ? 'eye-care'
      : /sexual wellness/.test(normalized) ? 'sexual-wellness'
        : /items? for mom/.test(normalized) ? 'items-for-mom'
          : /mom (?:and )?kids/.test(normalized) ? 'mom-and-kids'
            : /serum/.test(category) ? 'serum'
    : /oral|dental|tooth/.test(category) ? 'oral'
      : resolveCategoryIconKey(slug, name)

}

export function CategoryIcon({ slug, name, size }: { slug?: string | null; name?: string | null; size: number }) {
  return <CategoryIconByKey iconKey={resolveCategoryPhotoKey(slug, name)} size={size} />
}
