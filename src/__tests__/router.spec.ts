import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, type Router } from 'vue-router'
import { configureSession } from '@/api'
import { createAppRouter, routes } from '@/router'
import { useAuthStore } from '@/stores/auth'
import { useAdminStore } from '@/stores/admin'
import { jsonResponse, mockApi, tenant, user } from './helpers'

const future = () => new Date(Date.now() + 3_600_000).toISOString()

function signIn(role: string, status = 'active', features: string[] = ['weighed_goods']): void {
  localStorage.setItem('aab_pos.bo_session', JSON.stringify({ token: 'tok', expiresAt: future() }))
  setActivePinia(createPinia())
  const auth = useAuthStore()
  configureSession('bo', { getToken: () => auth.token, onUnauthorized: () => auth.clear() })
  mockApi({
    'GET /me': () =>
      jsonResponse(200, {
        data: {
          user: user({ role }),
          tenant: tenant({ status, effective_status: status, features }),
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

  it('sends signed-out users from the root to login, and shows the dashboard when signed in', async () => {
    await router.push('/')
    expect(router.currentRoute.value.name).toBe('login')

    signIn('owner')
    await router.push('/')
    expect(router.currentRoute.value.name).toBe('dashboard')
    expect(router.currentRoute.value.matched.map((r) => r.name)).toContain('dashboard')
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

  it('keeps owner-only business pages from managers', async () => {
    signIn('manager')
    for (const path of ['/staff', '/devices', '/settings']) {
      await router.push(path)
      expect([path, router.currentRoute.value.name]).toEqual([path, 'forbidden'])
    }
    for (const [path, name] of [
      ['/stores', 'stores'],
      ['/stock/receive', 'stock-receive'],
      ['/reports/taxes', 'reports'],
      ['/labels/print', 'print-labels'],
    ]) {
      await router.push(path!)
      expect([path, router.currentRoute.value.name]).toEqual([path, name])
    }
  })

  it('lets cashiers see stock but not change it or see reports', async () => {
    signIn('cashier')
    await router.push('/stock')
    expect(router.currentRoute.value.name).toBe('stock')
    await router.push('/stock/adjust')
    expect(router.currentRoute.value.name).toBe('forbidden')
    await router.push('/reports')
    expect(router.currentRoute.value.name).toBe('forbidden')
    await router.push('/sales')
    expect(router.currentRoute.value.name).toBe('forbidden')
    await router.push('/sales/s1/print')
    expect(router.currentRoute.value.name).toBe('forbidden')
  })

  it('opens store credit for businesses with exchanges but no gift vouchers', async () => {
    signIn('owner', 'active', ['exchanges'])
    await router.push('/vouchers')
    expect(router.currentRoute.value.name).toBe('vouchers')
  })

  it('keeps vouchers from businesses with neither vouchers nor exchanges', async () => {
    signIn('owner', 'active', ['weighed_goods'])
    await router.push('/vouchers')
    expect(router.currentRoute.value.name).toBe('forbidden')
  })

  it('opens the sales list for managers', async () => {
    signIn('manager')
    await router.push('/sales')
    expect(router.currentRoute.value.name).toBe('sales')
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

  it('only opens feature pages for businesses that have the feature', async () => {
    signIn('owner', 'active', ['weighed_goods'])
    await router.push('/stock/serials')
    expect(router.currentRoute.value.name).toBe('forbidden')

    signIn('owner', 'active', ['serial_numbers'])
    await router.push('/stock/serials')
    expect(router.currentRoute.value.name).toBe('serials')
  })

  it('lets cashiers view quotations but only managers create them', async () => {
    signIn('cashier', 'active', ['quotations'])
    await router.push('/quotations')
    expect(router.currentRoute.value.name).toBe('quotations')
    await router.push('/quotations/new')
    expect(router.currentRoute.value.name).toBe('forbidden')
    await router.push('/quotations/01abc/print')
    expect(router.currentRoute.value.name).toBe('quotation-print')

    signIn('manager', 'active', [])
    await router.push('/quotations/new')
    expect(router.currentRoute.value.name).toBe('forbidden')
  })

  it('opens the kitchen screen for restaurants only', async () => {
    signIn('owner', 'active', [])
    await router.push('/kitchen')
    expect(router.currentRoute.value.name).toBe('forbidden')
    signIn('cashier', 'active', ['dine_in'])
    await router.push('/kitchen')
    expect(router.currentRoute.value.name).toBe('kitchen')
  })

  it('lets every role book in repairs when the business has them', async () => {
    signIn('cashier', 'active', ['repairs'])
    await router.push('/repairs/new')
    expect(router.currentRoute.value.name).toBe('repair-create')

    signIn('owner', 'active', ['quotations'])
    await router.push('/repairs')
    expect(router.currentRoute.value.name).toBe('forbidden')
  })
})
