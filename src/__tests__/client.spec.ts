import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, buildUrl, createApiClient } from '@/api/client'
import { jsonResponse } from './helpers'

afterEach(() => vi.unstubAllGlobals())

type FetchArgs = [input: RequestInfo | URL, init: RequestInit]

/** A fetch mock whose recorded calls are typed. */
function fetchReturning(response: () => Response) {
  return vi.fn<(...args: FetchArgs) => Promise<Response>>(async () => response())
}

/** Headers sent with the nth fetch call. */
function headersOf(mock: ReturnType<typeof fetchReturning>, n = 0): Record<string, string> {
  return (mock.mock.calls[n]?.[1].headers ?? {}) as Record<string, string>
}

function client(token: string | null = 'tok', onUnauthorized = vi.fn()) {
  return {
    api: createApiClient({ baseUrl: 'http://api.test/v1/', getToken: () => token, onUnauthorized }),
    onUnauthorized,
  }
}

describe('buildUrl', () => {
  it('joins paths and drops empty query values', () => {
    expect(
      buildUrl('http://api.test/v1/', '/items', {
        q: 'rice',
        cursor: null,
        category_id: '',
        limit: 25,
        is_active: true,
      }),
    ).toBe('http://api.test/v1/items?q=rice&limit=25&is_active=1')
  })
})

describe('createApiClient', () => {
  it('sends the bearer token and parses JSON', async () => {
    const fetchMock = fetchReturning(() => jsonResponse(200, { data: { id: 1 } }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(client().api.get('/me')).resolves.toEqual({ data: { id: 1 } })

    expect(headersOf(fetchMock).Authorization).toBe('Bearer tok')
    expect(headersOf(fetchMock)['Idempotency-Key']).toBeUndefined()
  })

  it('adds a fresh Idempotency-Key to writes and JSON-encodes the body', async () => {
    const fetchMock = fetchReturning(() => jsonResponse(201, { data: {} }))
    vi.stubGlobal('fetch', fetchMock)
    const { api } = client()

    await api.post('/categories', { name: 'Drinks' })
    await api.post('/categories', { name: 'Snacks' })

    const key1 = headersOf(fetchMock, 0)['Idempotency-Key']
    expect(key1).toBeTruthy()
    expect(key1).not.toBe(headersOf(fetchMock, 1)['Idempotency-Key'])
    expect(fetchMock.mock.calls[0]?.[1].body).toBe('{"name":"Drinks"}')
    expect(headersOf(fetchMock)['Content-Type']).toBe('application/json')
  })

  it('sends FormData without a JSON content type', async () => {
    const fetchMock = fetchReturning(() => jsonResponse(201, { data: {} }))
    vi.stubGlobal('fetch', fetchMock)
    const form = new FormData()
    form.append('file', new Blob(['a,b']), 'items.csv')

    await client().api.post('/items/import', form)

    expect(fetchMock.mock.calls[0]?.[1].body).toBe(form)
    expect(headersOf(fetchMock)['Content-Type']).toBeUndefined()
  })

  it('returns undefined for 204', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(204, null)),
    )
    await expect(client().api.delete('/items/1')).resolves.toBeUndefined()
  })

  it('throws ApiError with the code, message and field errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(
          422,
          {
            error: {
              code: 'validation_failed',
              message: 'The given data was invalid.',
              fields: { name: ['Required.'] },
            },
          },
          { 'X-Request-Id': 'req-1' },
        ),
      ),
    )

    const error = await client()
      .api.post('/items', {})
      .catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      status: 422,
      code: 'validation_failed',
      fields: { name: ['Required.'] },
      requestId: 'req-1',
    })
    expect((error as ApiError).isValidation).toBe(true)
  })

  it('calls onUnauthorized for a 401 on an authenticated request only', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(401, {
          error: { code: 'unauthenticated', message: 'Unauthenticated.', fields: {} },
        }),
      ),
    )

    const signedIn = client('tok')
    await signedIn.api.get('/me').catch(() => null)
    expect(signedIn.onUnauthorized).toHaveBeenCalledOnce()

    const anonymous = client(null)
    await anonymous.api.post('/login', {}).catch(() => null)
    expect(anonymous.onUnauthorized).not.toHaveBeenCalled()
  })

  it('turns network failures into a readable error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    )

    await expect(client().api.get('/me')).rejects.toMatchObject({
      status: 0,
      code: 'network_error',
    })
  })

  it('downloads files with the server filename', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response('a,b\n', {
            status: 200,
            headers: { 'Content-Disposition': 'attachment; filename=items-2026-12-01.csv' },
          }),
      ),
    )

    const { blob, filename } = await client().api.download('/items/export')
    expect(filename).toBe('items-2026-12-01.csv')
    expect(await blob.text()).toBe('a,b\n')
  })
})
