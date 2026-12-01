import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, type Router } from 'vue-router'
import { configureSession } from '@/api'
import { createAppRouter, routes } from '@/router'
import { useAuthStore } from '@/stores/auth'
import { useAdminStore } from '@/stores/admin'
import { jsonResponse, mockApi, tenant, user } from './helpers'

const future = () => new Date(Date.now() + 3_600_000).toISOString()

function signIn(role: string, status = 'active'): void {
  localStorage.setItem('aab_pos.bo_session', JSON.stringify({ token: 'tok', expiresAt: future() }))
  setActivePinia(createPinia())
  const auth = useAuthStore()
  configureSession('bo', { getToken: () => auth.token, onUnauthorized: () => auth.clear() })
  mockApi({
    'GET /me': () =>
      jsonResponse(200, {
        data: {
          user: user({ role }),
          tenant: tenant({ status, effective_status: status }),
          stores: [],
        },
      }),
  })
}

let router: Router

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  // A fresh router with the app's routes and guards for every test.
  router = createAppRouter(createMemoryHistory())
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
})
afterEach(() => vi.unstubAllGlobals())

describe('router guards', () => {
  it('sends signed-out users to login with a redirect back', async () => {
    await router.push('/items')
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe('/items')
  })

  it('keeps signed-in users away from the login page', async () => {
    signIn('owner')
    await router.push('/login')
    expect(router.currentRoute.value.name).toBe('dashboard')
  })

  it('blocks pages the role cannot use', async () => {
    signIn('cashier')
    await router.push('/items/new')
    expect(router.currentRoute.value.name).toBe('forbidden')

    await router.push('/items')
    expect(router.currentRoute.value.name).toBe('items')
  })

  it('blocks creating items while the account is read-only', async () => {
    signIn('owner', 'expired')
    await router.push('/items/new')
    expect(router.currentRoute.value.name).toBe('forbidden')

    await router.push('/items')
    expect(router.currentRoute.value.name).toBe('items')
  })

  it('shows the suspended page for suspended tenants', async () => {
    signIn('owner', 'suspended')
    await router.push('/items')
    expect(router.currentRoute.value.name).toBe('suspended')
  })

  it('keeps the admin area behind the admin session', async () => {
    await router.push('/admin')
    expect(router.currentRoute.value.name).toBe('admin-login')

    localStorage.setItem(
      'aab_pos.admin_session',
      JSON.stringify({ token: 'a', expiresAt: future(), email: 'ops@x.lk' }),
    )
    setActivePinia(createPinia())
    expect(useAdminStore().isAuthenticated).toBe(true)
    await router.push('/admin')
    expect(router.currentRoute.value.name).toBe('admin-tenants')
  })

  it('has unique route names', () => {
    const names: string[] = []
    const walk = (list: typeof routes) =>
      list.forEach((r) => {
        if (r.name) names.push(String(r.name))
        if (r.children) walk(r.children)
      })
    walk(routes)
    expect(new Set(names).size).toBe(names.length)
    expect(router.getRoutes().length).toBeGreaterThan(10)
  })
})
