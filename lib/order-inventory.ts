export type InventoryLine = {
  medicineId?: string | null
  productId?: string | null
  variantId?: string | null
  quantity: number
}

type StockDelegate = {
  updateMany(args: {
    where: Record<string, unknown>
    data: Record<string, unknown>
  }): Promise<{ count: number }>
}

export type InventoryTransaction = {
  medicine: StockDelegate
  product: StockDelegate
  productVariant?: StockDelegate
}

export class InventoryUnavailableError extends Error {
  constructor() {
    super('INVENTORY_UNAVAILABLE')
    this.name = 'InventoryUnavailableError'
  }
}

function inventoryTarget(tx: InventoryTransaction, line: InventoryLine) {
  if (line.variantId) {
    if (!line.productId || !tx.productVariant) throw new InventoryUnavailableError()
    return { delegate: tx.productVariant, where: { id: line.variantId, productId: line.productId } }
  }
  if (line.medicineId) return { delegate: tx.medicine, where: { id: line.medicineId } }
  if (line.productId) return { delegate: tx.product, where: { id: line.productId } }
  return null
}

/**
 * Atomically claims stock inside the caller's database transaction.
 * Every line uses UPDATE ... WHERE stockQuantity >= quantity, so concurrent
 * checkouts cannot both consume the same final unit.
 */
export async function reserveOrderInventory(
  tx: InventoryTransaction,
  lines: InventoryLine[],
): Promise<void> {
  for (const line of lines) {
    const target = inventoryTarget(tx, line)
    if (!target) continue
    const claimed = await target.delegate.updateMany({
      where: {
        ...target.where,
        isActive: true,
        inStock: true,
        stockQuantity: { gte: line.quantity },
      },
      data: {
        stockQuantity: { decrement: line.quantity },
      },
    })

    if (claimed.count !== 1) {
      throw new InventoryUnavailableError()
    }

    await target.delegate.updateMany({
      where: { ...target.where, stockQuantity: 0 },
      data: { inStock: false },
    })
  }
}

/** Restores a previously claimed order exactly once when the status transition wins. */
export async function restoreOrderInventory(
  tx: InventoryTransaction,
  lines: InventoryLine[],
): Promise<void> {
  for (const line of lines) {
    const target = inventoryTarget(tx, line)
    if (!target) continue
    await target.delegate.updateMany({
      where: target.where,
      data: {
        stockQuantity: { increment: line.quantity },
        inStock: true,
      },
    })
  }
}
