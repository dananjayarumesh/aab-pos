import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { configureSession } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { jsonResponse, mockApi, tenant, user } from './helpers'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  const auth = useAuthStore()
  configureSession('bo', { getToken: () => auth.token, onUnauthorized: () => auth.clear() })
})
afterEach(() => vi.unstubAllGlobals())

const expiresAt = () => new Date(Date.now() + 3_600_000).toISOString()

describe('auth store', () => {
  it('signs in, loads the profile and remembers the token', async () => {
    const { calls } = mockApi({
      'POST /login': () =>
        jsonResponse(200, {
          data: {
            token: 'tok-1',
            token_type: 'Bearer',
            expires_at: expiresAt(),
            user: user(),
            tenant: tenant(),
          },
        }),
      'GET /me': () =>
        jsonResponse(200, {
          data: { user: user(), tenant: tenant(), stores: [{ id: 's1', name: 'Main store' }] },
        }),
    })
    const auth = useAuthStore()

    await expect(auth.login('owner@lankamart.lk', 'secret')).resolves.toEqual({ status: 'ok' })

    expect(auth.isAuthenticated).toBe(true)
    expect(auth.loaded).toBe(true)
    expect(auth.stores).toHaveLength(1)
    expect(auth.can('tenant.manage')).toBe(true)
    expect(JSON.parse(localStorage.getItem('aab_pos.bo_session') ?? '{}').token).toBe('tok-1')
    expect((calls[1]?.init.headers ?? {}) as Record<string, string>).toMatchObject({
      Authorization: 'Bearer tok-1',
    })
  })

  it('asks which business to open when the email matches several', async () => {
    const { calls } = mockApi({
      'POST /login': (init) => {
        const body = JSON.parse(String(init.body))
        return body.tenant_id
          ? jsonResponse(200, {
              data: {
                token: 'tok-b',
                token_type: 'Bearer',
                expires_at: expiresAt(),
                user: user({ role: 'manager' }),
                tenant: tenant({ id: 'b' }),
              },
            })
          : jsonResponse(200, {
              data: {
                tenant_selection_required: true,
                tenants: [
                  { id: 'a', name: 'Alpha' },
                  { id: 'b', name: 'Beta' },
                ],
              },
            })
      },
      'GET /me': () =>
        jsonResponse(200, {
          data: { user: user({ role: 'manager' }), tenant: tenant({ id: 'b' }), stores: [] },
        }),
    })
    const auth = useAuthStore()

    const first = await auth.login('x@y.lk', 'pw')
    expect(first).toEqual({
      status: 'select_tenant',
      tenants: [
        { id: 'a', name: 'Alpha' },
        { id: 'b', name: 'Beta' },
      ],
    })
    expect(auth.isAuthenticated).toBe(false)

    await auth.login('x@y.lk', 'pw', 'b')
    expect(auth.tenant?.id).toBe('b')
    expect(JSON.parse(String(calls[1]?.init.body)).tenant_id).toBe('b')
  })

  it('treats an expired token as signed out', () => {
    localStorage.setItem(
      'aab_pos.bo_session',
      JSON.stringify({ token: 'old', expiresAt: '2020-01-01T00:00:00Z' }),
    )
    setActivePinia(createPinia())

    expect(useAuthStore().isAuthenticated).toBe(false)
  })

  it('signs out locally even if the server call fails', async () => {
    mockApi({
      'POST /login': () =>
        jsonResponse(200, {
          data: {
            token: 't',
            token_type: 'Bearer',
            expires_at: expiresAt(),
            user: user(),
            tenant: tenant(),
          },
        }),
      'GET /me': () => jsonResponse(200, { data: { user: user(), tenant: tenant(), stores: [] } }),
      'POST /logout': () => jsonResponse(500, {}),
    })
    const auth = useAuthStore()
    await auth.login('a@b.lk', 'pw')

    await auth.logout()

    expect(auth.isAuthenticated).toBe(false)
    expect(localStorage.getItem('aab_pos.bo_session')).toBeNull()
  })

  it('reports read-only status for expired tenants', async () => {
    mockApi({
      'POST /login': () =>
        jsonResponse(200, {
          data: {
            token: 't',
            token_type: 'Bearer',
            expires_at: expiresAt(),
            user: user(),
            tenant: tenant(),
          },
        }),
      'GET /me': () =>
        jsonResponse(200, {
          data: {
            user: user(),
            tenant: tenant({ status: 'expired', effective_status: 'expired' }),
            stores: [],
          },
        }),
    })
    const auth = useAuthStore()
    await auth.login('a@b.lk', 'pw')

    expect(auth.isReadOnly).toBe(true)
    expect(auth.can('catalog.manage')).toBe(false)
    expect(auth.can('catalog.view')).toBe(true)
  })

  it('knows which optional features the tenant has', async () => {
    mockApi({
      'POST /login': () =>
        jsonResponse(200, {
          data: {
            token: 't',
            token_type: 'Bearer',
            expires_at: expiresAt(),
            user: user(),
            tenant: tenant(),
          },
        }),
      'GET /me': () =>
        jsonResponse(200, {
          data: {
            user: user(),
            tenant: tenant({ business_type: 'clothing', features: [] }),
            stores: [],
          },
        }),
    })
    const auth = useAuthStore()
    expect(auth.hasFeature('weighed_goods')).toBe(false)

    await auth.login('a@b.lk', 'pw')
    expect(auth.tenant?.business_type).toBe('clothing')
    expect(auth.hasFeature('weighed_goods')).toBe(false)

    auth.tenant = { ...auth.tenant!, features: ['weighed_goods'] }
    expect(auth.hasFeature('weighed_goods')).toBe(true)
  })
})
