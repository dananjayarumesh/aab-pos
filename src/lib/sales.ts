import type { FeatureKey, SaleOrderType, SalePaymentMethod } from '@/api/types'

export const PAYMENT_METHOD_LABELS: Record<SalePaymentMethod, string> = {
  cash: 'Cash',
  card: 'Card',
  other: 'Other',
  account: 'On account',
  advance: 'Repair advance',
  voucher: 'Voucher / store credit',
}

export const REFUND_METHOD_LABELS: Record<string, string> = {
  cash: 'Cash',
  card: 'Card',
  other: 'Other',
  account: 'To account',
  voucher: 'Store credit',
}

export const ORDER_TYPE_LABELS: Record<SaleOrderType, string> = {
  dine_in: 'Dine-in',
  takeaway: 'Takeaway',
  uber_eats: 'Uber Eats',
  pickme: 'PickMe Food',
}

/** Payment methods worth filtering by for this business (others can't occur). */
export function paymentMethodsFor(hasFeature: (key: FeatureKey) => boolean): SalePaymentMethod[] {
  return [
    'cash',
    'card',
    'other',
    ...(hasFeature('customer_accounts') ? (['account'] as const) : []),
    ...(hasFeature('repairs') ? (['advance'] as const) : []),
    ...(hasFeature('vouchers') || hasFeature('exchanges') ? (['voucher'] as const) : []),
  ]
}

/** "Cash Rs 500.00 + Card Rs 1,200.00"-style label parts: method names only, in order, once each. */
export function paymentSummary(payments: { method: SalePaymentMethod }[]): string {
  return [...new Set(payments.map((p) => PAYMENT_METHOD_LABELS[p.method] ?? p.method))].join(' + ')
}

/** A typed receipt number ("#00123", " 123 ") → 123, or null when it isn't one. */
export function parseReceiptNo(text: string): number | null {
  const digits = text.trim().replace(/^#/, '')
  if (!/^\d{1,12}$/.test(digits)) return null
  const n = Number(digits)
  return n > 0 ? n : null
}
