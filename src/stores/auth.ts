import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { authApi } from '@/api/endpoints'
import type { FeatureKey, LoginSuccess, Store, Tenant, TenantChoice, User } from '@/api/types'
import { can as canDo, type Capability } from '@/lib/permissions'
import { safeStorage } from '@/lib/storage'

const STORAGE_KEY = 'aab_pos.bo_session'

interface StoredSession {
  token: string
  expiresAt: string
}

export type LoginResult = { status: 'ok' } | { status: 'select_tenant'; tenants: TenantChoice[] }

/** The signed-in back-office user (owner, manager or cashier) and their tenant. */
export const useAuthStore = defineStore('auth', () => {
  const stored = safeStorage.get<StoredSession>(STORAGE_KEY)

  const token = ref<string | null>(stored?.token ?? null)
  const expiresAt = ref<string | null>(stored?.expiresAt ?? null)
  const user = ref<User | null>(null)
  const tenant = ref<Tenant | null>(null)
  const stores = ref<Store[]>([])
  /** True once /me has been loaded for the current token. */
  const loaded = ref(false)

  const isAuthenticated = computed(
    () => !!token.value && (!expiresAt.value || new Date(expiresAt.value).getTime() > Date.now()),
  )
  const role = computed(() => user.value?.role ?? null)
  const status = computed(() => tenant.value?.effective_status ?? null)
  const isReadOnly = computed(() => status.value === 'expired' || status.value === 'suspended')

  function can(capability: Capability): boolean {
    return canDo(role.value, capability, status.value ?? undefined)
  }

  /** Whether the tenant's business type (or a super-admin override) enables a feature. */
  /** True when the business has the feature, or (given several) any one of them. */
  function hasFeature(feature: FeatureKey | readonly FeatureKey[]): boolean {
    const enabled = tenant.value?.features ?? []
    return (typeof feature === 'string' ? [feature] : feature).some((f) => enabled.includes(f))
  }

  function startSession(session: LoginSuccess): void {
    token.value = session.token
    expiresAt.value = session.expires_at
    user.value = session.user
    tenant.value = session.tenant
    safeStorage.set(STORAGE_KEY, { token: session.token, expiresAt: session.expires_at })
  }

  async function login(email: string, password: string, tenantId?: string): Promise<LoginResult> {
    const response = await authApi.login({ email, password, tenant_id: tenantId })

    if ('tenant_selection_required' in response) {
      return { status: 'select_tenant', tenants: response.tenants }
    }

    startSession(response)
    await fetchMe()

    return { status: 'ok' }
  }

  async function fetchMe(): Promise<void> {
    const me = await authApi.me()
    user.value = me.user
    tenant.value = me.tenant
    stores.value = me.stores
    loaded.value = true
  }

  /** Forgets the session locally (token expired or revoked). */
  function clear(): void {
    token.value = null
    expiresAt.value = null
    user.value = null
    tenant.value = null
    stores.value = []
    loaded.value = false
    safeStorage.remove(STORAGE_KEY)
  }

  async function logout(): Promise<void> {
    try {
      await authApi.logout()
    } catch {
      // The token may already be invalid; the local session ends either way.
    } finally {
      clear()
    }
  }

  return {
    token,
    expiresAt,
    user,
    tenant,
    stores,
    loaded,
    isAuthenticated,
    role,
    status,
    isReadOnly,
    can,
    hasFeature,
    login,
    fetchMe,
    clear,
    logout,
  }
})
