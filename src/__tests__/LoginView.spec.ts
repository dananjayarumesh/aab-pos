import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { configureSession } from '@/api'
import { useAuthStore } from '@/stores/auth'
import LoginView from '@/views/auth/LoginView.vue'
import { jsonResponse, mockApi, tenant, user } from './helpers'

function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const auth = useAuthStore()
  configureSession('bo', { getToken: () => auth.token, onUnauthorized: () => auth.clear() })

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/login', name: 'login', component: LoginView },
      { path: '/', name: 'dashboard', component: { template: '<div>dashboard</div>' } },
      { path: '/items', name: 'items', component: { template: '<div>items</div>' } },
      { path: '/signup', name: 'signup', component: { template: '<div />' } },
      { path: '/forgot-password', name: 'forgot-password', component: { template: '<div />' } },
    ],
  })

  return { pinia, router }
}

async function fill(wrapper: ReturnType<typeof mount>, email: string, password: string) {
  const inputs = wrapper.findAll('input')
  await inputs[0]!.setValue(email)
  await inputs[1]!.setValue(password)
  await wrapper.find('form').trigger('submit')
  await flushPromises()
}

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

describe('LoginView', () => {
  it('lets the user pick a business when the email is in several, then redirects', async () => {
    const { pinia, router } = setup()
    const { calls } = mockApi({
      'POST /login': (init) =>
        JSON.parse(String(init.body)).tenant_id
          ? jsonResponse(200, {
              data: {
                token: 't',
                token_type: 'Bearer',
                expires_at: new Date(Date.now() + 3e6).toISOString(),
                user: user(),
                tenant: tenant({ id: 'b' }),
              },
            })
          : jsonResponse(200, {
              data: {
                tenant_selection_required: true,
                tenants: [
                  { id: 'a', name: 'Alpha Stores' },
                  { id: 'b', name: 'Beta Stores' },
                ],
              },
            }),
      'GET /me': () =>
        jsonResponse(200, { data: { user: user(), tenant: tenant({ id: 'b' }), stores: [] } }),
    })

    await router.push('/login?redirect=/items')
    const wrapper = mount(LoginView, { global: { plugins: [pinia, router] } })

    await fill(wrapper, 'owner@lankamart.lk', 'secret-pass')

    expect(wrapper.text()).toContain('Alpha Stores')
    expect(wrapper.text()).toContain('Beta Stores')

    const radios = wrapper.findAll('input[type="radio"]')
    await radios[1]!.setValue(true)
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(
      JSON.parse(String(calls.filter((c) => c.path === '/login')[1]?.init.body)),
    ).toMatchObject({ tenant_id: 'b' })
    expect(router.currentRoute.value.fullPath).toBe('/items')
  })

  it('offers to resend the verification email when the account is unverified', async () => {
    const { pinia, router } = setup()
    const { calls } = mockApi({
      'POST /login': () =>
        jsonResponse(403, {
          error: {
            code: 'email_unverified',
            message: 'Verify your email address before logging in.',
            fields: {},
          },
        }),
      'POST /verify-email/resend': () => jsonResponse(202, { data: {} }),
    })
    await router.push('/login')
    const wrapper = mount(LoginView, { global: { plugins: [pinia, router] } })

    await fill(wrapper, 'new@shop.lk', 'secret-pass')

    expect(wrapper.text()).toContain('Verify your email address before logging in.')
    const resend = wrapper
      .findAll('button')
      .find((b) => b.text().includes('Resend verification email'))
    await resend!.trigger('click')
    await flushPromises()

    expect(calls.some((c) => c.path === '/verify-email/resend')).toBe(true)
  })

  it('ignores external redirect targets', async () => {
    const { pinia, router } = setup()
    mockApi({
      'POST /login': () =>
        jsonResponse(200, {
          data: {
            token: 't',
            token_type: 'Bearer',
            expires_at: new Date(Date.now() + 3e6).toISOString(),
            user: user(),
            tenant: tenant(),
          },
        }),
      'GET /me': () => jsonResponse(200, { data: { user: user(), tenant: tenant(), stores: [] } }),
    })
    await router.push('/login?redirect=https://evil.example')
    const wrapper = mount(LoginView, { global: { plugins: [pinia, router] } })

    await fill(wrapper, 'owner@lankamart.lk', 'secret-pass')

    expect(router.currentRoute.value.fullPath).toBe('/')
  })
})
