import type { BusinessType, FeatureKey } from '@/api/types'

/** Labels for display. The API's GET /business-types is the source; these are the fallback. */
export const BUSINESS_TYPE_LABELS: Record<BusinessType, string> = {
  supermarket: 'Supermarket / grocery',
  clothing: 'Clothing / fashion',
  electronics: 'Computer / electronics',
  general: 'General retail',
  restaurant: 'Restaurant / café',
}

export const BUSINESS_TYPE_HINTS: Record<BusinessType, string> = {
  supermarket: 'Groceries, weighed goods, many tills',
  clothing: 'Sizes and colours, exchanges',
  electronics: 'Computer parts, phones, accessories',
  general: 'Any other shop',
  restaurant: 'Dine-in, takeaway, Uber Eats / PickMe',
}

export const FEATURE_LABELS: Record<FeatureKey, string> = {
  modifiers: 'Add-ons and options on menu items',
  promotions: 'Promotions (% off, multi-buy, buy X get Y)',
  batches: 'Expiry dates and batches',
  exchanges: 'Exchanges at the till',
  vouchers: 'Gift vouchers and store credit',
  size_grid: 'Size × colour grid',
  dine_in: 'Order types, tables and service charge',
  weighed_goods: 'Weighed goods and scale barcodes',
  serial_numbers: 'Serial numbers and warranty',
  customer_accounts: 'Credit sales and customer accounts',
  quotations: 'Quotations',
  repairs: 'Repairs and service jobs',
}

export const businessTypeLabel = (type: BusinessType | string | null | undefined): string =>
  (type && BUSINESS_TYPE_LABELS[type as BusinessType]) || (type ?? '—')
