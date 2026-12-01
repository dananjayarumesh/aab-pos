/** Shapes returned by the AAB POS API (v1). Money is integer cents; quantities are 3-decimal strings. */

export type Role = 'owner' | 'manager' | 'cashier'
export type TenantStatus = 'trial' | 'active' | 'expired' | 'suspended'

export interface Paginated<T> {
  data: T[]
  meta: { per_page: number; next_cursor: string | null; prev_cursor: string | null }
}

export interface Resource<T> {
  data: T
}

export interface User {
  id: string
  name: string
  email: string | null
  role: Role
  is_active: boolean
  has_pin: boolean
  store_ids?: string[]
  created_at: string
  updated_at: string
}

export interface WeightBarcodeLayout {
  enabled: boolean
  prefix: string
  item_code_digits: number
  weight_digits: number
  divisor: number
}

export interface Tenant {
  id: string
  name: string
  owner_email: string
  status: TenantStatus
  effective_status: TenantStatus
  trial_ends_at: string | null
  paid_until: string | null
  email_verified_at: string | null
  max_stores: number
  max_devices: number
  settings: {
    default_allow_negative_stock: boolean
    receipt_footer: string | null
    prices_include_tax: boolean
    weight_barcode: WeightBarcodeLayout
  }
  usage?: { stores: number; devices: number }
}

export interface Store {
  id: string
  name: string
  address: string | null
  phone: string | null
  receipt_header: string | null
  receipt_footer: string | null
  day_cutoff_hour: number
  allow_negative_stock: boolean
}

export interface LoginSuccess {
  token: string
  token_type: 'Bearer'
  expires_at: string
  user: User
  tenant: Tenant
}

export interface TenantChoice {
  id: string
  name: string
}

export type LoginResponse =
  LoginSuccess | { tenant_selection_required: true; tenants: TenantChoice[] }

export interface Me {
  user: User
  tenant: Tenant
  stores: Store[]
}

export interface Category {
  id: string
  name: string
  color: string | null
  parent_id: string | null
  created_at: string
  updated_at: string
}

export type BarcodeType = 'ean13' | 'upca' | 'code128' | 'custom'

export interface Barcode {
  id: string
  variant_id: string
  barcode: string
  type: BarcodeType
}

export interface Variant {
  id: string
  item_id: string
  name: string
  option_values: Record<string, string> | null
  sku: string
  price_cents: number
  cost_cents: number | null
  is_active: boolean
  barcodes?: Barcode[]
}

export type UnitType = 'each' | 'weight'

export interface Item {
  id: string
  name: string
  category_id: string | null
  category?: Category | null
  unit_type: UnitType
  track_stock: boolean
  image_path: string | null
  image_url: string | null
  description: string | null
  is_active: boolean
  tax_rate_ids?: string[]
  variants?: Variant[]
  created_at: string
  updated_at: string
}

export interface TaxRate {
  id: string
  name: string
  rate_bps: number
  is_inclusive: boolean
  is_default: boolean
}

export type DiscountType = 'percent' | 'fixed'

export interface Discount {
  id: string
  name: string
  type: DiscountType
  /** Basis points for percent (1000 = 10%), cents for fixed. */
  value: number
  requires_manager: boolean
  is_active: boolean
}

export interface Customer {
  id: string
  name: string
  phone: string | null
  email: string | null
  notes: string | null
  created_at: string
}

export interface ImportResult {
  items_created: number
  variants_created: number
  categories_created: number
}

export interface Report<Row> {
  report: string
  filters: {
    from: string | null
    to: string | null
    store_id: string | null
    user_id: string | null
  }
  columns: string[]
  rows: Row[]
  totals: Record<string, number>
}

export interface SalesSummaryRow {
  date: string
  sales_count: number
  subtotal_cents: number
  discount_cents: number
  tax_cents: number
  rounding_cents: number
  total_cents: number
  refunds_cents: number
  net_cents: number
}

export interface LowStockRow {
  store: string
  item: string
  variant: string
  sku: string
  quantity: string
  threshold: string
}

export interface AdminTenant {
  id: string
  name: string
  owner_email: string
  status: TenantStatus
  effective_status: TenantStatus
  trial_ends_at: string | null
  paid_until: string | null
  email_verified_at: string | null
  max_stores: number
  max_devices: number
  usage: { stores: number; devices: number; last_sale_at: string | null }
  created_at: string
}
