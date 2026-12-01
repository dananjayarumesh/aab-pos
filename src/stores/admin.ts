import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { adminTenantsApi } from '@/api/endpoints'
import { safeStorage } from '@/lib/storage'

const STORAGE_KEY = 'aab_pos.admin_session'

interface StoredAdminSession {
  token: string
  expiresAt: string
  email: string
}

/** The signed-in super admin. Kept separate from the back-office session. */
export const useAdminStore = defineStore('admin', () => {
  const stored = safeStorage.get<StoredAdminSession>(STORAGE_KEY)

  const token = ref<string | null>(stored?.token ?? null)
  const expiresAt = ref<string | null>(stored?.expiresAt ?? null)
  const email = ref<string | null>(stored?.email ?? null)

  const isAuthenticated = computed(
    () => !!token.value && (!expiresAt.value || new Date(expiresAt.value).getTime() > Date.now()),
  )

  async function login(loginEmail: string, password: string): Promise<void> {
    const session = await adminTenantsApi.login({ email: loginEmail, password })
    token.value = session.token
    expiresAt.value = session.expires_at
    email.value = session.admin.email
    safeStorage.set(STORAGE_KEY, {
      token: session.token,
      expiresAt: session.expires_at,
      email: session.admin.email,
    })
  }

  function clear(): void {
    token.value = null
    expiresAt.value = null
    email.value = null
    safeStorage.remove(STORAGE_KEY)
  }

  async function logout(): Promise<void> {
    try {
      await adminTenantsApi.logout()
    } catch {
      // Already invalid: end locally anyway.
    } finally {
      clear()
    }
  }

  return { token, expiresAt, email, isAuthenticated, login, clear, logout }
})
