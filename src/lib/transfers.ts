import type { StockTransfer } from '@/api/types'

export const TRANSFER_STATUS: Record<
  StockTransfer['status'],
  { label: string; type: 'info' | 'success' | 'error' }
> = {
  in_transit: { label: 'In transit', type: 'info' },
  received: { label: 'Received', type: 'success' },
  cancelled: { label: 'Cancelled', type: 'error' },
}

/** Serial numbers typed or scanned into a box: one per line or comma-separated, trimmed, unique. */
export function parseSerials(text: string): string[] {
  const seen = new Set<string>()
  return text
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter((s) => s && !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase()))
}
