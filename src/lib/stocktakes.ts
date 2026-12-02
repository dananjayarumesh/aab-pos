import type { Stocktake, StocktakeLine } from '@/api/types'

export const STOCKTAKE_STATUS: Record<
  Stocktake['status'],
  { label: string; type: 'default' | 'info' | 'success' | 'error' }
> = {
  counting: { label: 'Counting', type: 'info' },
  completed: { label: 'Completed', type: 'success' },
  cancelled: { label: 'Cancelled', type: 'error' },
}

/** The line a scanned code belongs to: barcode first, then SKU (case-insensitive). */
export function findLineByCode(lines: StocktakeLine[], code: string): StocktakeLine | null {
  const c = code.trim().toLowerCase()
  if (!c) return null
  return (
    lines.find((l) => l.barcodes.some((b) => b.toLowerCase() === c)) ??
    lines.find((l) => (l.sku ?? '').toLowerCase() === c) ??
    null
  )
}
