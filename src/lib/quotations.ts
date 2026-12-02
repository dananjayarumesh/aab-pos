import type { QuotationStatus } from '@/api/types'

/** How each quotation status is labelled and coloured (tag and alert types). */
const STATUS: Record<
  QuotationStatus,
  {
    label: string
    type: 'success' | 'default' | 'warning' | 'info' | 'error'
    alert: 'success' | 'default' | 'warning' | 'info' | 'error'
  }
> = {
  open: { label: 'Open', type: 'info', alert: 'info' },
  expired: { label: 'Expired', type: 'warning', alert: 'warning' },
  converted: { label: 'Sold', type: 'success', alert: 'success' },
  cancelled: { label: 'Cancelled', type: 'default', alert: 'default' },
}

export const quotationStatus = (status: QuotationStatus) => STATUS[status]

export const QUOTATION_STATUS_OPTIONS = (Object.keys(STATUS) as QuotationStatus[]).map((s) => ({
  label: STATUS[s].label,
  value: s,
}))

/** A browser-local date picker timestamp as YYYY-MM-DD. */
export function localYmd(ts: number): string {
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
