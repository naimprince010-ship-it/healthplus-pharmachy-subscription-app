'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from 'react'
import { useCartTapSound } from '@/hooks/useCartTapSound'

// Cart version - increment this when cart structure changes or pricing updates require clearing old carts
// Version 4: Add unitLabelBn for dynamic unit labels (strip/pack/bottle/piece)
const CART_VERSION = 4

export type SellingUnitType = 'PIECE' | 'STRIP' | 'PACK' | 'BOX' | 'BOTTLE'

export interface CartItem {
  id: string
  medicineId?: string
  productId?: string
  membershipPlanId?: string
  variantId?: string
  variantLabel?: string
  name: string
  price: number
  quantity: number
  image?: string
  type: 'MEDICINE' | 'PRODUCT' | 'MEMBERSHIP'
  category?: string
  genericName?: string
  mrp?: number
  slug?: string
  // Unit label fields for dynamic display (e.g., "/ ১ পাতা (১০ পিস)")
  unitLabelBn?: string
  sellingUnitType?: SellingUnitType
  unitQuantity?: number
  baseUnitLabelBn?: string
  stockQuantity?: number
  // Membership-specific fields
  durationDays?: number
}

export function getCartItemKey(item: CartItem): string {
  if (item.membershipPlanId) return `membership:${item.membershipPlanId}`
  if (item.variantId) return `variant:${item.variantId}`
  if (item.medicineId) return `medicine:${item.medicineId}`
  if (item.productId) return `product:${item.productId}`
  return `item:${item.id}`
}

// Helper function to build unit label in Bangla
export function buildUnitLabelBn(opts: {
  sellingUnitType?: SellingUnitType
  unitQuantity?: number
  baseUnitLabelBn?: string
  dosageForm?: string
  tabletsPerStrip?: number
}): string {
  // Try to infer from existing medicine fields if no explicit type
  let type = opts.sellingUnitType
  let qty = opts.unitQuantity
  let base = opts.baseUnitLabelBn

  // Infer from dosageForm if not explicitly set
  if (!type && opts.dosageForm) {
    const form = opts.dosageForm.toLowerCase()
    if (form.includes('syrup') || form.includes('suspension') || form.includes('lotion') || form.includes('solution') || form.includes('drop')) {
      type = 'BOTTLE'
    } else if (form.includes('tablet') || form.includes('capsule')) {
      if (opts.tabletsPerStrip && opts.tabletsPerStrip > 1) {
        type = 'STRIP'
        qty = opts.tabletsPerStrip
        base = form.includes('capsule') ? 'ক্যাপসুল' : 'ট্যাবলেট'
      } else {
        type = 'PIECE'
      }
    }
  }

  // Default to PIECE if still not set
  type = type ?? 'PIECE'
  qty = qty ?? 1
  base = base ?? 'পিস'

  switch (type) {
    case 'PIECE':
      return '/ ১ পিস'
    case 'STRIP':
      return `/ ১ পাতা (${qty} ${base})`
    case 'PACK':
    case 'BOX':
      return `/ ${qty} ${base}`
    case 'BOTTLE':
      return '/ ১ বোতল'
    default:
      return '/ ১ পিস'
  }
}

interface CartContextType {
  items: CartItem[]
  addItem: (item: Omit<CartItem, 'quantity'> & { quantity?: number }, options?: { silent?: boolean }) => void
  tapSoundEnabled: boolean
  setTapSoundEnabled: (enabled: boolean) => void
  removeItem: (itemId: string) => void
  updateQuantity: (itemId: string, quantity: number) => void
  clearCart: () => void
  total: number
  itemCount: number
  isDrawerOpen: boolean
  openDrawer: () => void
  closeDrawer: () => void
  isInitialized: boolean
  refreshStock: () => Promise<void>
}

const CartContext = createContext<CartContextType | undefined>(undefined)

export function CartProvider({ children }: { children: ReactNode }) {
  // Initialize with empty array to avoid hydration mismatch (server and client both start with [])
  const [items, renderItems] = useState<CartItem[]>([])
  const currentItems = useRef(items)
  const { tapSoundEnabled, setTapSoundEnabled, playTap } = useCartTapSound()
  // Apply each cart action once, including multiple additions in the same click.
  // The accepted quantity is known while Safari still has the user's tap.
  const setItems = useCallback((update: CartItem[] | ((previous: CartItem[]) => CartItem[])) => {
    const next = typeof update === 'function' ? update(currentItems.current) : update
    currentItems.current = next
    renderItems(next)
  }, [])
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const [isInitialized, setIsInitialized] = useState(false)
  const inventoryRequestRef = useRef<Promise<void> | null>(null)
  
  const openDrawer = useCallback(() => setIsDrawerOpen(true), [])
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), [])

  const refreshStock = useCallback(async () => {
    if (typeof window === 'undefined' || inventoryRequestRef.current) return
    const run = (async () => {
    try {
      const productIds = [...new Set(currentItems.current.flatMap((item) =>
        item.productId ? [item.productId] : []
      ))]
      if (productIds.length === 0) return
      const response = await fetch(`/api/cart/inventory?productIds=${encodeURIComponent(productIds.join(','))}`, {
        cache: 'no-store',
      })
      if (!response.ok) return
      const data = await response.json() as {
        products?: Record<string, { stockQuantity: number }>
        variants?: Record<string, { stockQuantity: number }>
      }
      setItems((prevItems) => prevItems.map((item) => {
        const stock = item.variantId
          ? data.variants?.[item.variantId]?.stockQuantity
          : item.productId
            ? data.products?.[item.productId]?.stockQuantity
            : undefined
        if (stock === undefined) return item
        const normalizedStock = Math.max(0, Math.floor(stock))
        return {
          ...item,
          stockQuantity: normalizedStock,
          quantity: normalizedStock > 0 ? Math.min(item.quantity, normalizedStock) : 0,
        }
      }).filter((item) => item.quantity > 0))
    } catch {
      // Keep the in-memory/cartStorage state if inventory cannot be reached.
    }
    })()
    inventoryRequestRef.current = run
    await run
    inventoryRequestRef.current = null
  }, [setItems])

  // Load cart from localStorage after mount to avoid hydration mismatch
  useEffect(() => {
    if (typeof window === 'undefined') return

    const currentVersion = String(CART_VERSION)
    try {
      if (localStorage.getItem('healthplus_cart_version') !== currentVersion) {
        localStorage.removeItem('healthplus_cart')
        localStorage.setItem('healthplus_cart_version', currentVersion)
      } else {
        const savedCart = localStorage.getItem('healthplus_cart')
        if (savedCart) {
          const restored = JSON.parse(savedCart)
          if (Array.isArray(restored)) setItems(restored)
        }
      }
    } catch {
      // The current tab can still keep a cart when storage is unavailable.
    } finally {
      setIsInitialized(true)
    }
  }, [setItems])

  // Save cart to localStorage whenever items change (but only after initialization)
  useEffect(() => {
    if (!isInitialized) return
    try {
      localStorage.setItem('healthplus_cart', JSON.stringify(items))
    } catch {
      // Keep the in-memory cart if the browser denies or runs out of storage.
    }
  }, [items, isInitialized])

  useEffect(() => {
    if (!isInitialized) return
    void refreshStock()
  }, [isInitialized, refreshStock])

  const addItem: CartContextType['addItem'] = (item, options) => {
    let quantityAdded = 0
    setItems((prevItems) => {
      // For membership items, only allow one membership at a time (replace existing)
      if (item.type === 'MEMBERSHIP' && item.membershipPlanId) {
        const existingMembershipIndex = prevItems.findIndex((i) => i.type === 'MEMBERSHIP')
        if (existingMembershipIndex !== -1) {
          const newItems = [...prevItems]
          newItems[existingMembershipIndex] = { ...item, quantity: 1 }
          return newItems
        }
        return [...prevItems, { ...item, quantity: 1 }]
      }

      const existingItem = prevItems.find((i) => {
        if (i.medicineId && i.medicineId === item.medicineId) return true
        if (i.productId && i.productId === item.productId) {
          if (item.variantId || i.variantId) {
            return i.variantId === item.variantId
          }
          return true
        }
        return false
      })
      if (existingItem) {
        return prevItems.map((i) => {
          const isMedicineMatch = i.medicineId && i.medicineId === item.medicineId
          const isProductMatch = i.productId && i.productId === item.productId
          const isVariantMatch = item.variantId || i.variantId 
            ? i.variantId === item.variantId 
            : true
          if (isMedicineMatch || (isProductMatch && isVariantMatch)) {
            const stock = item.stockQuantity ?? i.stockQuantity
            const requested = i.quantity + (item.quantity || 1)
            const quantity = stock === undefined ? requested : Math.min(requested, Math.max(0, stock))
            quantityAdded += quantity - i.quantity
            return {
              ...i,
              stockQuantity: stock,
              quantity,
            }
          }
          return i
        })
      }
      const stock = item.stockQuantity
      quantityAdded = stock === undefined ? (item.quantity || 1) : Math.min(item.quantity || 1, Math.max(0, stock))
      return [...prevItems, {
        ...item,
        quantity: quantityAdded,
      }]
    })
    if (quantityAdded > 0 && !options?.silent && item.type !== 'MEMBERSHIP') playTap()
  }

  const removeItem = (itemId: string) => {
    setItems((prevItems) => prevItems.filter((i) => getCartItemKey(i) !== itemId))
  }

  const updateQuantity = (itemId: string, quantity: number) => {
    if (quantity <= 0) {
      removeItem(itemId)
      return
    }
    setItems((prevItems) =>
      prevItems.map((i) => {
        if (getCartItemKey(i) === itemId) {
          if (i.membershipPlanId) return { ...i, quantity: 1 }
          const normalized = i.stockQuantity === undefined
            ? quantity
            : Math.min(Math.max(1, quantity), Math.max(0, i.stockQuantity))
          return { ...i, quantity: normalized }
        }
        return i
      })
    )
  }

  const clearCart = () => {
    setItems([])
  }

  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0)

  return (
    <CartContext.Provider
      value={{
        items,
        addItem,
        tapSoundEnabled,
        setTapSoundEnabled,
        removeItem,
        updateQuantity,
        clearCart,
        total,
        itemCount,
        isDrawerOpen,
        openDrawer,
        closeDrawer,
        isInitialized,
        refreshStock,
      }}
    >
      {children}
    </CartContext.Provider>
  )
}

export function useCart() {
  const context = useContext(CartContext)
  if (context === undefined) {
    throw new Error('useCart must be used within a CartProvider')
  }
  return context
}
