import type { PurchaseOrderStatus } from '@/api/types'

/** Labels and colours for purchase order statuses. */
export const PO_STATUS: Record<
  PurchaseOrderStatus,
  { label: string; type: 'default' | 'info' | 'warning' | 'success' | 'error' }
> = {
  draft: { label: 'Draft', type: 'default' },
  ordered: { label: 'Ordered', type: 'info' },
  partial: { label: 'Part received', type: 'warning' },
  received: { label: 'Received', type: 'success' },
  closed: { label: 'Closed', type: 'default' },
  cancelled: { label: 'Cancelled', type: 'error' },
}
