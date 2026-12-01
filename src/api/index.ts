import { config } from '@/lib/config'
import { createApiClient, type ApiClient, type Query } from './client'
import type { Paginated } from './types'

interface Session {
  getToken: () => string | null
  onUnauthorized: () => void
}

const sessions: Record<'bo' | 'admin', Session> = {
  bo: { getToken: () => null, onUnauthorized: () => {} },
  admin: { getToken: () => null, onUnauthorized: () => {} },
}

/** Wires a client to its session store (done once in main.ts, avoiding import cycles). */
export function configureSession(kind: 'bo' | 'admin', session: Session): void {
  sessions[kind] = session
}

/** Back-office client: tenant user tokens. */
export const api: ApiClient = createApiClient({
  baseUrl: config.apiBaseUrl,
  getToken: () => sessions.bo.getToken(),
  onUnauthorized: () => sessions.bo.onUnauthorized(),
})

/** Super-admin client: platform operator tokens. */
export const adminApi: ApiClient = createApiClient({
  baseUrl: config.apiBaseUrl,
  getToken: () => sessions.admin.getToken(),
  onUnauthorized: () => sessions.admin.onUnauthorized(),
})

/**
 * Loads every page of a cursor-paginated list (for small lists that feed selects, such as
 * categories and tax rates). Stops after `maxPages` as a safety net.
 */
export async function listAll<T>(
  client: ApiClient,
  path: string,
  query: Query = {},
  maxPages = 20,
): Promise<T[]> {
  const rows: T[] = []
  let cursor: string | null = null

  for (let page = 0; page < maxPages; page++) {
    const response: Paginated<T> = await client.get<Paginated<T>>(path, {
      query: { ...query, limit: 100, cursor },
    })
    rows.push(...response.data)
    cursor = response.meta.next_cursor

    if (!cursor) {
      break
    }
  }

  return rows
}

export { ApiError } from './client'
export type { FieldErrors, Query } from './client'
