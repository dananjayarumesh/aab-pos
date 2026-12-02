import type { Role, TenantStatus } from '@/api/types'

/**
 * What each role may do in the back office. Mirrors the roles table in the API spec; the API
 * enforces it, this only decides what the UI shows.
 */
export type Capability =
  | 'catalog.view'
  | 'catalog.manage'
  | 'pricing.manage'
  | 'customers.view'
  | 'customers.manage'
  | 'customers.delete'
  | 'reports.view'
  | 'settings.view'
  | 'tenant.manage'
  | 'staff.view'
  | 'staff.manage'
  | 'stores.view'
  | 'stores.manage'
  | 'devices.view'
  | 'devices.manage'
  | 'stock.view'
  | 'stock.manage'
  | 'printers.view'
  | 'printers.manage'
  | 'labels.manage'
  | 'quotations.view'
  | 'quotations.manage'
  | 'repairs.view'
  | 'repairs.manage'
  | 'purchasing.view'
  | 'purchasing.manage'

const MATRIX: Record<Capability, Role[]> = {
  'catalog.view': ['owner', 'manager', 'cashier'],
  'catalog.manage': ['owner', 'manager'],
  'pricing.manage': ['owner', 'manager'],
  'customers.view': ['owner', 'manager', 'cashier'],
  'customers.manage': ['owner', 'manager', 'cashier'],
  'customers.delete': ['owner', 'manager'],
  'reports.view': ['owner', 'manager'],
  'settings.view': ['owner'],
  'tenant.manage': ['owner'],
  'staff.view': ['owner'],
  'staff.manage': ['owner'],
  'stores.view': ['owner', 'manager', 'cashier'],
  'stores.manage': ['owner'],
  'devices.view': ['owner'],
  'devices.manage': ['owner'],
  'stock.view': ['owner', 'manager', 'cashier'],
  'stock.manage': ['owner', 'manager'],
  'printers.view': ['owner', 'manager', 'cashier'],
  'printers.manage': ['owner'],
  'labels.manage': ['owner', 'manager'],
  'quotations.view': ['owner', 'manager', 'cashier'],
  'quotations.manage': ['owner', 'manager'],
  // Technicians are often cashiers: every role books in and updates jobs.
  'repairs.view': ['owner', 'manager', 'cashier'],
  'repairs.manage': ['owner', 'manager', 'cashier'],
  'purchasing.view': ['owner', 'manager', 'cashier'],
  'purchasing.manage': ['owner', 'manager'],
}

/** Capabilities that only read data, so they still work when the tenant is read-only. */
const READ_ONLY_SAFE: Capability[] = [
  'catalog.view',
  'customers.view',
  'reports.view',
  'settings.view',
  'staff.view',
  'stores.view',
  'devices.view',
  'stock.view',
  'printers.view',
  'quotations.view',
  'repairs.view',
  'purchasing.view',
]

export function can(
  role: Role | null | undefined,
  capability: Capability,
  status?: TenantStatus,
): boolean {
  if (!role || !MATRIX[capability].includes(role)) {
    return false
  }

  if (status === 'expired' || status === 'suspended') {
    return READ_ONLY_SAFE.includes(capability)
  }

  return true
}
