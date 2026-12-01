import { adminApi, api } from './index'
import type { Query } from './client'
import type {
  AdminTenant,
  Barcode,
  BarcodeType,
  Category,
  Customer,
  Discount,
  ImportResult,
  Item,
  LoginResponse,
  LowStockRow,
  Me,
  Paginated,
  Report,
  Resource,
  SalesSummaryRow,
  TaxRate,
  Tenant,
  TenantStatus,
  Variant,
} from './types'

const data = <T>(promise: Promise<Resource<T>>): Promise<T> => promise.then((r) => r.data)

// ---- Auth (public) ----
export const authApi = {
  signup: (body: {
    business_name: string
    owner_name: string
    email: string
    password: string
    turnstile_token?: string
  }) =>
    data(
      api.post<Resource<{ tenant_id: string; trial_ends_at: string; message: string }>>(
        '/signup',
        body,
      ),
    ),
  verifyEmail: (token: string) =>
    data(api.post<Resource<{ verified: boolean }>>('/verify-email', { token })),
  resendVerification: (email: string) => api.post('/verify-email/resend', { email }),
  login: (body: { email: string; password: string; tenant_id?: string }) =>
    data(api.post<Resource<LoginResponse>>('/login', body)),
  logout: () => api.post<void>('/logout'),
  forgotPassword: (email: string) => api.post('/password/forgot', { email }),
  resetPassword: (body: { email: string; token: string; password: string }) =>
    api.post('/password/reset', body),
  me: () => data(api.get<Resource<Me>>('/me')),
  tenant: () => data(api.get<Resource<Tenant>>('/tenant')),
}

// ---- Catalog ----
export type CategoryInput = { name: string; color?: string | null; parent_id?: string | null }

export const categoriesApi = {
  list: (query: Query) => api.get<Paginated<Category>>('/categories', { query }),
  create: (body: CategoryInput) => data(api.post<Resource<Category>>('/categories', body)),
  update: (id: string, body: Partial<CategoryInput>) =>
    data(api.patch<Resource<Category>>(`/categories/${id}`, body)),
  remove: (id: string) => api.delete(`/categories/${id}`),
}

export interface VariantInput {
  name: string
  option_values?: Record<string, string> | null
  sku?: string | null
  price_cents: number
  cost_cents?: number | null
  is_active?: boolean
  barcodes?: string[]
}

export interface ItemOption {
  name: string
  values: string[]
}

export interface ItemInput {
  name: string
  category_id?: string | null
  unit_type?: 'each' | 'weight'
  track_stock?: boolean
  description?: string | null
  is_active?: boolean
  tax_rate_ids?: string[]
  // Create only: explicit variants, generated options, or a single default variant.
  variants?: VariantInput[]
  options?: ItemOption[]
  price_cents?: number
  cost_cents?: number | null
  sku?: string | null
  barcodes?: string[]
}

export const itemsApi = {
  list: (query: Query) => api.get<Paginated<Item>>('/items', { query }),
  get: (id: string) => data(api.get<Resource<Item>>(`/items/${id}`)),
  create: (body: ItemInput) => data(api.post<Resource<Item>>('/items', body)),
  update: (id: string, body: Partial<ItemInput>) =>
    data(api.patch<Resource<Item>>(`/items/${id}`, body)),
  remove: (id: string) => api.delete(`/items/${id}`),
  uploadImage: (id: string, file: File) => {
    const form = new FormData()
    form.append('image', file)
    return data(api.post<Resource<Item>>(`/items/${id}/image`, form))
  },
  removeImage: (id: string) => data(api.delete<Resource<Item>>(`/items/${id}/image`)),
  addVariant: (itemId: string, body: VariantInput) =>
    data(api.post<Resource<Variant>>(`/items/${itemId}/variants`, body)),
  generateVariants: (
    itemId: string,
    body: { options: ItemOption[]; price_cents: number; cost_cents?: number | null },
  ) => data(api.post<Resource<Variant[]>>(`/items/${itemId}/variants`, body)),
  updateVariant: (itemId: string, variantId: string, body: Partial<VariantInput>) =>
    data(api.patch<Resource<Variant>>(`/items/${itemId}/variants/${variantId}`, body)),
  removeVariant: (itemId: string, variantId: string) =>
    api.delete(`/items/${itemId}/variants/${variantId}`),
  addBarcode: (variantId: string, body: { barcode?: string | null; type?: BarcodeType | null }) =>
    data(api.post<Resource<Barcode>>(`/variants/${variantId}/barcodes`, body)),
  removeBarcode: (variantId: string, barcodeId: string) =>
    api.delete(`/variants/${variantId}/barcodes/${barcodeId}`),
  importCsv: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return data(api.post<Resource<ImportResult>>('/items/import', form))
  },
  exportCsv: () => api.download('/items/export'),
  importTemplate: () => api.download('/items/import/template'),
}

// ---- Pricing and customers ----
export type TaxRateInput = {
  name: string
  rate_bps: number
  is_inclusive?: boolean
  is_default?: boolean
}
export type DiscountInput = Omit<Discount, 'id'>
export type CustomerInput = {
  name: string
  phone?: string | null
  email?: string | null
  notes?: string | null
}

export const taxRatesApi = {
  list: (query: Query = {}) => api.get<Paginated<TaxRate>>('/tax-rates', { query }),
  create: (body: TaxRateInput) => data(api.post<Resource<TaxRate>>('/tax-rates', body)),
  update: (id: string, body: Partial<TaxRateInput>) =>
    data(api.patch<Resource<TaxRate>>(`/tax-rates/${id}`, body)),
  remove: (id: string) => api.delete(`/tax-rates/${id}`),
}

export const discountsApi = {
  list: (query: Query = {}) => api.get<Paginated<Discount>>('/discounts', { query }),
  create: (body: DiscountInput) => data(api.post<Resource<Discount>>('/discounts', body)),
  update: (id: string, body: Partial<DiscountInput>) =>
    data(api.patch<Resource<Discount>>(`/discounts/${id}`, body)),
  remove: (id: string) => api.delete(`/discounts/${id}`),
}

export const customersApi = {
  list: (query: Query) => api.get<Paginated<Customer>>('/customers', { query }),
  create: (body: CustomerInput) => data(api.post<Resource<Customer>>('/customers', body)),
  update: (id: string, body: Partial<CustomerInput>) =>
    data(api.patch<Resource<Customer>>(`/customers/${id}`, body)),
  remove: (id: string) => api.delete(`/customers/${id}`),
}

// ---- Reports ----
export const reportsApi = {
  salesSummary: (from: string, to: string) =>
    data(
      api.get<Resource<Report<SalesSummaryRow>>>('/reports/sales-summary', { query: { from, to } }),
    ),
  lowStock: () => data(api.get<Resource<Report<LowStockRow>>>('/reports/low-stock')),
}

// ---- Super admin ----
export interface AdminTenantUpdate {
  status?: TenantStatus
  paid_until?: string | null
  max_stores?: number
  max_devices?: number
}

export const adminTenantsApi = {
  login: (body: { email: string; password: string }) =>
    data(
      adminApi.post<
        Resource<{ token: string; expires_at: string; admin: { id: string; email: string } }>
      >('/admin/login', body),
    ),
  logout: () => adminApi.post<void>('/admin/logout'),
  list: (query: Query) => adminApi.get<Paginated<AdminTenant>>('/admin/tenants', { query }),
  update: (id: string, body: AdminTenantUpdate) =>
    data(adminApi.patch<Resource<AdminTenant>>(`/admin/tenants/${id}`, body)),
}
