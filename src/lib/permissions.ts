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
  | 'tenant.manage'

const MATRIX: Record<Capability, Role[]> = {
  'catalog.view': ['owner', 'manager', 'cashier'],
  'catalog.manage': ['owner', 'manager'],
  'pricing.manage': ['owner', 'manager'],
  'customers.view': ['owner', 'manager', 'cashier'],
  'customers.manage': ['owner', 'manager', 'cashier'],
  'customers.delete': ['owner', 'manager'],
  'reports.view': ['owner', 'manager'],
  'tenant.manage': ['owner'],
}

/** Capabilities that only read data, so they still work when the tenant is read-only. */
const READ_ONLY_SAFE: Capability[] = ['catalog.view', 'customers.view', 'reports.view']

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
